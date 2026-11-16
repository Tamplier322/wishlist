import { execRun, getRow, getRows } from '../../config/database';
import { createId } from '../../utils/ids';
import type {
  DailyMetricsRow,
  MetricCounter,
  MetricEventInput,
  MetricsOverview,
  Priority,
  ItemStatus,
  TopWishlist,
  UserMetrics,
  WishKind,
} from '../../types/domain';

export type { MetricEventInput } from '../../types/domain';

async function scalar(sql: string, params: readonly unknown[] = []): Promise<number> {
  const row = await getRow<{ total: number | null }>(sql, params);
  return Number(row?.total ?? 0);
}

function roundMoney(value: number): number {
  return Math.round(value * 100) / 100;
}

export async function insertMetricEvent(input: MetricEventInput): Promise<void> {
  await execRun(
    `INSERT INTO metrics_events
       (id, user_id, target_user_id, kind, wishlist_id, item_id, value, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      createId(),
      input.userId,
      input.targetUserId ?? null,
      input.kind,
      input.wishlistId ?? null,
      input.itemId ?? null,
      input.value ?? null,
      new Date().toISOString(),
    ],
  );
}

function emptyBreakdown<K extends string>(keys: readonly K[]): Record<K, number> {
  return keys.reduce((acc, key) => {
    acc[key] = 0;
    return acc;
  }, {} as Record<K, number>);
}

export async function aggregateUserMetrics(userId: string): Promise<UserMetrics> {
  const [
    wishlistsOwned,
    itemsCreated,
    itemsPurchased,
    itemsReservedByOthers,
    commentsWritten,
    commentsReceived,
    invitesSent,
    invitesReceived,
    memberships,
    loginCount,
    lastLogin,
    totalWishValue,
    purchasedValue,
    reservationsMade,
    reservationsReceived,
    statusRows,
    kindRows,
    priorityRows,
    topReservers,
  ] = await Promise.all([
    scalar('SELECT COUNT(*) AS total FROM wishlists WHERE owner_id = ?', [userId]),
    scalar('SELECT COUNT(*) AS total FROM items WHERE author_id = ? AND deleted_at IS NULL', [
      userId,
    ]),
    scalar(
      "SELECT COUNT(*) AS total FROM items WHERE author_id = ? AND deleted_at IS NULL AND status = 'purchased'",
      [userId],
    ),
    scalar(
      "SELECT COUNT(*) AS total FROM items WHERE author_id = ? AND deleted_at IS NULL AND status = 'reserved'",
      [userId],
    ),
    scalar('SELECT COUNT(*) AS total FROM comments WHERE author_id = ?', [userId]),
    scalar(
      'SELECT COUNT(*) AS total FROM comments c JOIN items i ON i.id = c.item_id WHERE i.author_id = ?',
      [userId],
    ),
    scalar('SELECT COUNT(*) AS total FROM invites WHERE from_user_id = ?', [userId]),
    scalar('SELECT COUNT(*) AS total FROM invites WHERE to_user_id = ?', [userId]),
    scalar('SELECT COUNT(*) AS total FROM wishlist_members WHERE user_id = ?', [userId]),
    scalar(
      "SELECT COUNT(*) AS total FROM auth_events WHERE user_id = ? AND event IN ('login', 'oauth_login')",
      [userId],
    ),
    getRow<{ at: string | null }>(
      "SELECT MAX(created_at) AS at FROM auth_events WHERE user_id = ? AND event IN ('login', 'oauth_login')",
      [userId],
    ),
    scalar(
      'SELECT COALESCE(SUM(price), 0) AS total FROM items WHERE author_id = ? AND deleted_at IS NULL AND price IS NOT NULL',
      [userId],
    ),
    scalar(
      "SELECT COALESCE(SUM(price), 0) AS total FROM items WHERE author_id = ? AND deleted_at IS NULL AND status = 'purchased' AND price IS NOT NULL",
      [userId],
    ),
    scalar(
      "SELECT COUNT(*) AS total FROM metrics_events WHERE user_id = ? AND kind = 'item_reserved'",
      [userId],
    ),
    scalar(
      "SELECT COUNT(*) AS total FROM metrics_events WHERE target_user_id = ? AND kind = 'item_reserved'",
      [userId],
    ),
    getRows<{ status: string; total: number }>(
      'SELECT status, COUNT(*) AS total FROM items WHERE author_id = ? AND deleted_at IS NULL GROUP BY status',
      [userId],
    ),
    getRows<{ kind: string; total: number }>(
      'SELECT kind, COUNT(*) AS total FROM items WHERE author_id = ? AND deleted_at IS NULL GROUP BY kind',
      [userId],
    ),
    getRows<{ priority: string; total: number }>(
      'SELECT priority, COUNT(*) AS total FROM items WHERE author_id = ? AND deleted_at IS NULL GROUP BY priority',
      [userId],
    ),
    getRows<{ user_id: string; username: string; total: number }>(
      `SELECT me.user_id AS user_id, u.username AS username, COUNT(*) AS total
       FROM metrics_events me
       JOIN users u ON u.id = me.user_id
       WHERE me.target_user_id = ? AND me.kind = 'item_reserved'
       GROUP BY me.user_id
       ORDER BY total DESC
       LIMIT 5`,
      [userId],
    ),
  ]);

  const byStatus = emptyBreakdown<ItemStatus>(['wanted', 'reserved', 'purchased']);
  statusRows.forEach((row) => {
    if (row.status in byStatus) byStatus[row.status as ItemStatus] = Number(row.total);
  });
  const byKind = emptyBreakdown<WishKind>(['game', 'skin', 'book', 'app', 'tech', 'other']);
  kindRows.forEach((row) => {
    if (row.kind in byKind) byKind[row.kind as WishKind] = Number(row.total);
  });
  const byPriority = emptyBreakdown<Priority>(['low', 'medium', 'high']);
  priorityRows.forEach((row) => {
    if (row.priority in byPriority) byPriority[row.priority as Priority] = Number(row.total);
  });

  return {
    userId,
    wishlistsOwned,
    itemsCreated,
    itemsPurchased,
    itemsReservedByOthers,
    reservationsMade,
    reservationsReceived,
    commentsWritten,
    commentsReceived,
    invitesSent,
    invitesReceived,
    memberships,
    loginCount,
    lastLoginAt: lastLogin?.at ?? null,
    totalWishValue: roundMoney(Number(totalWishValue)),
    purchasedValue: roundMoney(Number(purchasedValue)),
    byStatus,
    byKind,
    byPriority,
    topReservers: topReservers.map((row) => ({
      userId: row.user_id,
      username: row.username,
      count: Number(row.total),
    })),
    computedAt: new Date().toISOString(),
  };
}

export async function listUserIds(): Promise<string[]> {
  const rows = await getRows<{ id: string }>('SELECT id FROM users');
  return rows.map((row) => row.id);
}

export async function upsertDailyMetrics(
  userId: string,
  day: string,
  payload: UserMetrics,
): Promise<void> {
  await execRun(
    `INSERT INTO user_metrics_daily (id, user_id, day, payload, created_at)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(user_id, day) DO UPDATE SET payload = excluded.payload, created_at = excluded.created_at`,
    [createId(), userId, day, JSON.stringify(payload), new Date().toISOString()],
  );
}

export async function findDailyMetrics(
  userId: string,
  fromDay: string,
  toDay: string,
): Promise<DailyMetricsRow[]> {
  const rows = await getRows<{ day: string; payload: string }>(
    `SELECT day, payload FROM user_metrics_daily
     WHERE user_id = ? AND day >= ? AND day <= ?
     ORDER BY day ASC`,
    [userId, fromDay, toDay],
  );
  return rows.map((row) => ({ day: row.day, payload: JSON.parse(row.payload) as UserMetrics }));
}

export async function deleteMetricsBefore(cutoffDay: string, cutoffIso: string): Promise<void> {
  await execRun('DELETE FROM user_metrics_daily WHERE day < ?', [cutoffDay]);
  await execRun('DELETE FROM metrics_events WHERE created_at < ?', [cutoffIso]);
}

function toCounters(rows: Array<{ user_id: string; username: string; total: number }>): MetricCounter[] {
  return rows.map((row) => ({
    userId: row.user_id,
    username: row.username,
    count: Number(row.total),
  }));
}

export async function aggregateOverview(): Promise<MetricsOverview> {
  const since30d = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();

  const [
    totalUsers,
    activeUsers30d,
    totalWishlists,
    totalItems,
    totalPurchased,
    totalReserved,
    totalComments,
    totalInvites,
    totalLogins,
    totalWishValue,
    topByItems,
    topByPurchased,
    topReservers,
    topWishlists,
  ] = await Promise.all([
    scalar('SELECT COUNT(*) AS total FROM users'),
    scalar('SELECT COUNT(DISTINCT user_id) AS total FROM auth_events WHERE created_at >= ?', [
      since30d,
    ]),
    scalar('SELECT COUNT(*) AS total FROM wishlists'),
    scalar('SELECT COUNT(*) AS total FROM items WHERE deleted_at IS NULL'),
    scalar("SELECT COUNT(*) AS total FROM items WHERE deleted_at IS NULL AND status = 'purchased'"),
    scalar("SELECT COUNT(*) AS total FROM items WHERE deleted_at IS NULL AND status = 'reserved'"),
    scalar('SELECT COUNT(*) AS total FROM comments'),
    scalar('SELECT COUNT(*) AS total FROM invites'),
    scalar("SELECT COUNT(*) AS total FROM auth_events WHERE event IN ('login', 'oauth_login')"),
    scalar(
      'SELECT COALESCE(SUM(price), 0) AS total FROM items WHERE deleted_at IS NULL AND price IS NOT NULL',
    ),
    getRows<{ user_id: string; username: string; total: number }>(
      `SELECT i.author_id AS user_id, u.username AS username, COUNT(*) AS total
       FROM items i JOIN users u ON u.id = i.author_id
       WHERE i.deleted_at IS NULL
       GROUP BY i.author_id
       ORDER BY total DESC
       LIMIT 10`,
    ),
    getRows<{ user_id: string; username: string; total: number }>(
      `SELECT i.author_id AS user_id, u.username AS username, COUNT(*) AS total
       FROM items i JOIN users u ON u.id = i.author_id
       WHERE i.deleted_at IS NULL AND i.status = 'purchased'
       GROUP BY i.author_id
       ORDER BY total DESC
       LIMIT 10`,
    ),
    getRows<{ user_id: string; username: string; total: number }>(
      `SELECT me.user_id AS user_id, u.username AS username, COUNT(*) AS total
       FROM metrics_events me JOIN users u ON u.id = me.user_id
       WHERE me.kind = 'item_reserved'
       GROUP BY me.user_id
       ORDER BY total DESC
       LIMIT 10`,
    ),
    getRows<{
      wishlist_id: string;
      name: string;
      owner_username: string;
      item_count: number;
      purchased_count: number;
    }>(
      `SELECT w.id AS wishlist_id, w.name AS name, u.username AS owner_username,
              (SELECT COUNT(*) FROM items i WHERE i.wishlist_id = w.id AND i.deleted_at IS NULL) AS item_count,
              (SELECT COUNT(*) FROM items i WHERE i.wishlist_id = w.id AND i.deleted_at IS NULL AND i.status = 'purchased') AS purchased_count
       FROM wishlists w JOIN users u ON u.id = w.owner_id
       ORDER BY item_count DESC
       LIMIT 10`,
    ),
  ]);

  const topWishlistsMapped: TopWishlist[] = topWishlists.map((row) => ({
    wishlistId: row.wishlist_id,
    name: row.name,
    ownerUsername: row.owner_username,
    itemCount: Number(row.item_count),
    purchasedCount: Number(row.purchased_count),
  }));

  return {
    totalUsers,
    activeUsers30d,
    totalWishlists,
    totalItems,
    totalPurchased,
    totalReserved,
    totalComments,
    totalInvites,
    totalLogins,
    totalWishValue: roundMoney(Number(totalWishValue)),
    topByItems: toCounters(topByItems),
    topByPurchased: toCounters(topByPurchased),
    topReservers: toCounters(topReservers),
    topWishlists: topWishlistsMapped,
  };
}
