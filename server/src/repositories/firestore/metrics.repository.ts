import { firestore, COLLECTIONS } from '../../config/firebase';
import { createId } from '../../utils/ids';
import { chunk, getUsersByIds } from './helpers';
import type {
  DailyMetricsRow,
  ItemStatus,
  MetricCounter,
  MetricEventInput,
  MetricsOverview,
  Priority,
  TopWishlist,
  UserMetrics,
  WishKind,
} from '../../types/domain';

export type { MetricEventInput } from '../../types/domain';

interface ItemDoc {
  authorId: string;
  wishlistId: string;
  status: string;
  kind: string;
  priority: string;
  price: number | null;
  reservedBy: string | null;
  deletedAt?: string | null;
}

interface MetricEventDoc {
  userId?: string | null;
  targetUserId?: string | null;
  kind?: string;
}

function emptyBreakdown<K extends string>(keys: readonly K[]): Record<K, number> {
  return keys.reduce((acc, key) => {
    acc[key] = 0;
    return acc;
  }, {} as Record<K, number>);
}

function roundMoney(value: number): number {
  return Math.round(value * 100) / 100;
}

export async function insertMetricEvent(input: MetricEventInput): Promise<void> {
  const id = createId();
  await firestore()
    .collection(COLLECTIONS.metricsEvents)
    .doc(id)
    .set({
      userId: input.userId ?? null,
      targetUserId: input.targetUserId ?? null,
      kind: input.kind,
      wishlistId: input.wishlistId ?? null,
      itemId: input.itemId ?? null,
      value: input.value ?? null,
      createdAt: new Date().toISOString(),
    });
}

export async function aggregateUserMetrics(userId: string): Promise<UserMetrics> {
  const db = firestore();

  const [
    itemsSnap,
    commentsWrittenSnap,
    invitesSentSnap,
    invitesReceivedSnap,
    membershipsSnap,
    wishlistsSnap,
    authSnap,
    reservationsMadeSnap,
    reservationsReceivedSnap,
  ] = await Promise.all([
    db.collection(COLLECTIONS.items).where('authorId', '==', userId).limit(1000).get(),
    db.collection(COLLECTIONS.comments).where('authorId', '==', userId).count().get(),
    db.collection(COLLECTIONS.invites).where('fromUserId', '==', userId).count().get(),
    db.collection(COLLECTIONS.invites).where('toUserId', '==', userId).count().get(),
    db.collection(COLLECTIONS.members).where('userId', '==', userId).count().get(),
    db.collection(COLLECTIONS.wishlists).where('ownerId', '==', userId).count().get(),
    db.collection(COLLECTIONS.authEvents).where('userId', '==', userId).limit(1000).get(),
    db.collection(COLLECTIONS.metricsEvents).where('userId', '==', userId).limit(1000).get(),
    db.collection(COLLECTIONS.metricsEvents).where('targetUserId', '==', userId).limit(1000).get(),
  ]);

  const items = itemsSnap.docs
    .map((doc) => doc.data() as ItemDoc)
    .filter((item) => !item.deletedAt);
  const itemIds = itemsSnap.docs.map((doc) => doc.id);

  let commentsReceived = 0;
  for (const group of chunk(itemIds, 10)) {
    const snap = await db
      .collection(COLLECTIONS.comments)
      .where('itemId', 'in', group)
      .count()
      .get();
    commentsReceived += snap.data().count;
  }

  const byStatus = emptyBreakdown<ItemStatus>(['wanted', 'reserved', 'purchased']);
  const byKind = emptyBreakdown<WishKind>(['game', 'skin', 'book', 'app', 'tech', 'other']);
  const byPriority = emptyBreakdown<Priority>(['low', 'medium', 'high']);

  let itemsPurchased = 0;
  let itemsReservedByOthers = 0;
  let totalWishValue = 0;
  let purchasedValue = 0;

  items.forEach((item) => {
    if (item.status in byStatus) byStatus[item.status as ItemStatus] += 1;
    if (item.kind in byKind) byKind[item.kind as WishKind] += 1;
    if (item.priority in byPriority) byPriority[item.priority as Priority] += 1;
    if (item.status === 'purchased') itemsPurchased += 1;
    if (item.status === 'reserved' && item.reservedBy) itemsReservedByOthers += 1;
    if (typeof item.price === 'number') {
      totalWishValue += item.price;
      if (item.status === 'purchased') purchasedValue += item.price;
    }
  });

  const loginEvents = authSnap.docs
    .map((doc) => doc.data() as { event?: string; createdAt?: string })
    .filter((event) => event.event === 'login' || event.event === 'oauth_login');
  const lastLoginAt = loginEvents.reduce<string | null>((max, event) => {
    const value = event.createdAt ?? null;
    if (!value) return max;
    return !max || value > max ? value : max;
  }, null);

  const reservationsMade = reservationsMadeSnap.docs.filter(
    (doc) => (doc.data() as MetricEventDoc).kind === 'item_reserved',
  ).length;

  const received = reservationsReceivedSnap.docs
    .map((doc) => doc.data() as MetricEventDoc)
    .filter((event) => event.kind === 'item_reserved');
  const counterMap = new Map<string, number>();
  received.forEach((event) => {
    if (event.userId) counterMap.set(event.userId, (counterMap.get(event.userId) ?? 0) + 1);
  });
  const reserverIds = [...counterMap.keys()];
  const reserverUsers = await getUsersByIds(reserverIds);
  const topReservers: MetricCounter[] = reserverIds
    .map((id) => ({
      userId: id,
      username: reserverUsers.get(id)?.username ?? '—',
      count: counterMap.get(id) ?? 0,
    }))
    .sort((left, right) => right.count - left.count)
    .slice(0, 5);

  return {
    userId,
    wishlistsOwned: wishlistsSnap.data().count,
    itemsCreated: items.length,
    itemsPurchased,
    itemsReservedByOthers,
    reservationsMade,
    reservationsReceived: received.length,
    commentsWritten: commentsWrittenSnap.data().count,
    commentsReceived,
    invitesSent: invitesSentSnap.data().count,
    invitesReceived: invitesReceivedSnap.data().count,
    memberships: membershipsSnap.data().count,
    loginCount: loginEvents.length,
    lastLoginAt,
    totalWishValue: roundMoney(totalWishValue),
    purchasedValue: roundMoney(purchasedValue),
    byStatus,
    byKind,
    byPriority,
    topReservers,
    computedAt: new Date().toISOString(),
  };
}

export async function listUserIds(): Promise<string[]> {
  const snapshot = await firestore().collection(COLLECTIONS.users).get();
  return snapshot.docs.map((doc) => doc.id);
}

export async function upsertDailyMetrics(
  userId: string,
  day: string,
  payload: UserMetrics,
): Promise<void> {
  await firestore()
    .collection(COLLECTIONS.userMetricsDaily)
    .doc(`${userId}__${day}`)
    .set({ userId, day, payload, createdAt: new Date().toISOString() });
}

export async function findDailyMetrics(
  userId: string,
  fromDay: string,
  toDay: string,
): Promise<DailyMetricsRow[]> {
  const snapshot = await firestore()
    .collection(COLLECTIONS.userMetricsDaily)
    .where('userId', '==', userId)
    .limit(2000)
    .get();
  return snapshot.docs
    .map((doc) => doc.data() as { day: string; payload: UserMetrics })
    .filter((row) => row.day >= fromDay && row.day <= toDay)
    .sort((left, right) => left.day.localeCompare(right.day))
    .map((row) => ({ day: row.day, payload: row.payload }));
}

async function deleteWhereBefore(
  collection: string,
  field: string,
  cutoff: string,
): Promise<void> {
  const snapshot = await firestore()
    .collection(collection)
    .where(field, '<', cutoff)
    .limit(500)
    .get();
  if (snapshot.empty) return;
  const batch = firestore().batch();
  snapshot.docs.forEach((doc) => batch.delete(doc.ref));
  await batch.commit();
}

export async function deleteMetricsBefore(cutoffDay: string, cutoffIso: string): Promise<void> {
  await deleteWhereBefore(COLLECTIONS.userMetricsDaily, 'day', cutoffDay);
  await deleteWhereBefore(COLLECTIONS.metricsEvents, 'createdAt', cutoffIso);
}

export async function aggregateOverview(): Promise<MetricsOverview> {
  const db = firestore();
  const since30d = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();

  const [
    totalUsers,
    totalWishlists,
    totalComments,
    totalInvites,
    totalLogins,
    authRecentSnap,
    itemsSnap,
    reservedEventsSnap,
    wishlistsSnap,
  ] = await Promise.all([
    db.collection(COLLECTIONS.users).count().get(),
    db.collection(COLLECTIONS.wishlists).count().get(),
    db.collection(COLLECTIONS.comments).count().get(),
    db.collection(COLLECTIONS.invites).count().get(),
    db.collection(COLLECTIONS.authEvents).where('event', 'in', ['login', 'oauth_login']).count().get(),
    db.collection(COLLECTIONS.authEvents).where('createdAt', '>=', since30d).limit(1000).get(),
    db.collection(COLLECTIONS.items).limit(1000).get(),
    db.collection(COLLECTIONS.metricsEvents).where('kind', '==', 'item_reserved').limit(1000).get(),
    db.collection(COLLECTIONS.wishlists).limit(1000).get(),
  ]);

  const activeUserIds = new Set(
    authRecentSnap.docs
      .map((doc) => doc.data().userId)
      .filter((value): value is string => typeof value === 'string'),
  );

  const items = itemsSnap.docs
    .map((doc) => ({ id: doc.id, ...(doc.data() as ItemDoc) }))
    .filter((item) => !item.deletedAt);

  let totalPurchased = 0;
  let totalReserved = 0;
  let totalWishValue = 0;
  const byAuthor = new Map<string, { items: number; purchased: number }>();
  const byWishlist = new Map<string, { items: number; purchased: number }>();

  items.forEach((item) => {
    if (item.status === 'purchased') totalPurchased += 1;
    if (item.status === 'reserved') totalReserved += 1;
    if (typeof item.price === 'number') totalWishValue += item.price;

    const author = byAuthor.get(item.authorId) ?? { items: 0, purchased: 0 };
    author.items += 1;
    if (item.status === 'purchased') author.purchased += 1;
    byAuthor.set(item.authorId, author);

    const list = byWishlist.get(item.wishlistId) ?? { items: 0, purchased: 0 };
    list.items += 1;
    if (item.status === 'purchased') list.purchased += 1;
    byWishlist.set(item.wishlistId, list);
  });

  const reserverCounts = new Map<string, number>();
  reservedEventsSnap.docs.forEach((doc) => {
    const userId = (doc.data() as MetricEventDoc).userId;
    if (userId) reserverCounts.set(userId, (reserverCounts.get(userId) ?? 0) + 1);
  });

  const wishlistOwnerById = new Map<string, string>();
  wishlistsSnap.docs.forEach((doc) => {
    const ownerId = doc.data().ownerId as string | undefined;
    if (ownerId) wishlistOwnerById.set(doc.id, ownerId);
  });

  const userIds = new Set<string>([
    ...byAuthor.keys(),
    ...reserverCounts.keys(),
    ...wishlistOwnerById.values(),
  ]);
  const users = await getUsersByIds([...userIds]);
  const usernameOf = (id: string): string => users.get(id)?.username ?? '—';

  const toCounters = (map: Map<string, number>, limit: number): MetricCounter[] =>
    [...map.entries()]
      .map(([id, count]) => ({ userId: id, username: usernameOf(id), count }))
      .sort((left, right) => right.count - left.count)
      .slice(0, limit);

  const topWishlists: TopWishlist[] = wishlistsSnap.docs
    .map((doc) => {
      const stats = byWishlist.get(doc.id) ?? { items: 0, purchased: 0 };
      return {
        wishlistId: doc.id,
        name: (doc.data().name as string) ?? '',
        ownerUsername: usernameOf((doc.data().ownerId as string) ?? ''),
        itemCount: stats.items,
        purchasedCount: stats.purchased,
      };
    })
    .sort((left, right) => right.itemCount - left.itemCount)
    .slice(0, 10);

  return {
    totalUsers: totalUsers.data().count,
    activeUsers30d: activeUserIds.size,
    totalWishlists: totalWishlists.data().count,
    totalItems: items.length,
    totalPurchased,
    totalReserved,
    totalComments: totalComments.data().count,
    totalInvites: totalInvites.data().count,
    totalLogins: totalLogins.data().count,
    totalWishValue: roundMoney(totalWishValue),
    topByItems: toCounters(
      new Map([...byAuthor.entries()].map(([id, value]) => [id, value.items])),
      10,
    ),
    topByPurchased: toCounters(
      new Map([...byAuthor.entries()].map(([id, value]) => [id, value.purchased])),
      10,
    ),
    topReservers: toCounters(reserverCounts, 10),
    topWishlists,
  };
}
