import { firestore, COLLECTIONS } from '../../config/firebase';
import { getUsersByIds } from './helpers';
import type { AuthEventType } from '../../types/domain';
import type { AdminAuthEventRow, AdminStats, AdminWishlistRow } from '../admin.types';

export async function adminStats(): Promise<AdminStats> {
  const db = firestore();
  const [users, wishlists, items, comments, invites, events, authEvents] = await Promise.all([
    db.collection(COLLECTIONS.users).count().get(),
    db.collection(COLLECTIONS.wishlists).count().get(),
    db.collection(COLLECTIONS.items).count().get(),
    db.collection(COLLECTIONS.comments).count().get(),
    db.collection(COLLECTIONS.invites).count().get(),
    db.collection(COLLECTIONS.events).count().get(),
    db.collection(COLLECTIONS.authEvents).count().get(),
  ]);
  return {
    users: users.data().count,
    wishlists: wishlists.data().count,
    items: items.data().count,
    comments: comments.data().count,
    invites: invites.data().count,
    events: events.data().count,
    authEvents: authEvents.data().count,
  };
}

interface RawWishlist {
  id: string;
  ownerId: string;
  name: string;
  description: string;
  isShared: boolean;
  shareSlug: string | null;
  createdAt: string;
}

export async function listAdminWishlists(input: {
  search?: string;
  limit: number;
  offset: number;
}): Promise<{ items: AdminWishlistRow[]; total: number }> {
  const snapshot = await firestore()
    .collection(COLLECTIONS.wishlists)
    .orderBy('createdAt', 'desc')
    .limit(1000)
    .get();

  const all: RawWishlist[] = snapshot.docs.map((doc) => {
    const data = doc.data();
    return {
      id: doc.id,
      ownerId: data.ownerId as string,
      name: data.name as string,
      description: (data.description as string) ?? '',
      isShared: data.isShared === true,
      shareSlug: (data.shareSlug as string | null) ?? null,
      createdAt: data.createdAt as string,
    };
  });

  const owners = await getUsersByIds([...new Set(all.map((wishlist) => wishlist.ownerId))]);
  const search = input.search?.trim().toLowerCase();
  const filtered = search
    ? all.filter((wishlist) => {
        const owner = owners.get(wishlist.ownerId)?.username ?? '';
        return (
          wishlist.name.toLowerCase().includes(search) || owner.toLowerCase().includes(search)
        );
      })
    : all;

  const page = filtered.slice(input.offset, input.offset + input.limit);
  const db = firestore();
  const items = await Promise.all(
    page.map(async (wishlist) => {
      const [itemsCount, membersCount] = await Promise.all([
        db.collection(COLLECTIONS.items).where('wishlistId', '==', wishlist.id).count().get(),
        db.collection(COLLECTIONS.members).where('wishlistId', '==', wishlist.id).count().get(),
      ]);
      return {
        ...wishlist,
        ownerUsername: owners.get(wishlist.ownerId)?.username ?? '—',
        itemCount: itemsCount.data().count,
        memberCount: membersCount.data().count,
      };
    }),
  );

  return { items, total: filtered.length };
}

export async function listAdminAuthEvents(input: {
  limit: number;
  offset: number;
}): Promise<{ items: AdminAuthEventRow[]; total: number }> {
  const db = firestore();
  const [totalSnapshot, snapshot] = await Promise.all([
    db.collection(COLLECTIONS.authEvents).count().get(),
    db
      .collection(COLLECTIONS.authEvents)
      .orderBy('createdAt', 'desc')
      .offset(input.offset)
      .limit(input.limit)
      .get(),
  ]);

  const userIds = [
    ...new Set(
      snapshot.docs
        .map((doc) => doc.data().userId)
        .filter((value): value is string => typeof value === 'string'),
    ),
  ];
  const users = await getUsersByIds(userIds);

  return {
    total: totalSnapshot.data().count,
    items: snapshot.docs.map((doc) => {
      const data = doc.data();
      const userId = typeof data.userId === 'string' ? data.userId : null;
      return {
        id: doc.id,
        userId,
        username: userId ? users.get(userId)?.username ?? null : null,
        event: data.event as AuthEventType,
        ip: (data.ip as string | null) ?? null,
        userAgent: (data.userAgent as string | null) ?? null,
        createdAt: data.createdAt as string,
      };
    }),
  };
}
