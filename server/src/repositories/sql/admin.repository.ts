import { getRow, getRows } from '../../config/database';
import type { AuthEventType } from '../../types/domain';
import type { AdminAuthEventRow, AdminStats, AdminWishlistRow } from '../admin.types';

interface StatsRow {
  users: number;
  wishlists: number;
  items: number;
  comments: number;
  invites: number;
  events: number;
  auth_events: number;
}

export async function adminStats(): Promise<AdminStats> {
  const row = await getRow<StatsRow>(
    `SELECT
       (SELECT COUNT(*) FROM users)       AS users,
       (SELECT COUNT(*) FROM wishlists)   AS wishlists,
       (SELECT COUNT(*) FROM items)       AS items,
       (SELECT COUNT(*) FROM comments)    AS comments,
       (SELECT COUNT(*) FROM invites)     AS invites,
       (SELECT COUNT(*) FROM events)      AS events,
       (SELECT COUNT(*) FROM auth_events) AS auth_events`,
  );
  return {
    users: Number(row?.users ?? 0),
    wishlists: Number(row?.wishlists ?? 0),
    items: Number(row?.items ?? 0),
    comments: Number(row?.comments ?? 0),
    invites: Number(row?.invites ?? 0),
    events: Number(row?.events ?? 0),
    authEvents: Number(row?.auth_events ?? 0),
  };
}

interface WishlistAdminRow {
  id: string;
  owner_id: string;
  owner_username: string;
  name: string;
  description: string;
  is_shared: number;
  share_slug: string | null;
  created_at: string;
  item_count: number;
  member_count: number;
}

export async function listAdminWishlists(input: {
  search?: string;
  limit: number;
  offset: number;
}): Promise<{ items: AdminWishlistRow[]; total: number }> {
  const where: string[] = [];
  const params: Array<string | number> = [];
  if (input.search && input.search.trim()) {
    where.push('(LOWER(w.name) LIKE ? OR LOWER(u.username) LIKE ?)');
    const like = `%${input.search.trim().toLowerCase()}%`;
    params.push(like, like);
  }
  const clause = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
  const totalRow = await getRow<{ total: number }>(
    `SELECT COUNT(*) AS total
     FROM wishlists w JOIN users u ON u.id = w.owner_id ${clause}`,
    params,
  );
  const rows = await getRows<WishlistAdminRow>(
    `SELECT w.id, w.owner_id, u.username AS owner_username, w.name, w.description,
            w.is_shared, w.share_slug, w.created_at,
            (SELECT COUNT(*) FROM items i WHERE i.wishlist_id = w.id) AS item_count,
            (SELECT COUNT(*) FROM wishlist_members m WHERE m.wishlist_id = w.id) AS member_count
     FROM wishlists w JOIN users u ON u.id = w.owner_id
     ${clause}
     ORDER BY w.created_at DESC LIMIT ? OFFSET ?`,
    [...params, input.limit, input.offset],
  );
  return {
    total: totalRow?.total ?? 0,
    items: rows.map((row) => ({
      id: row.id,
      ownerId: row.owner_id,
      ownerUsername: row.owner_username,
      name: row.name,
      description: row.description,
      isShared: row.is_shared === 1,
      shareSlug: row.share_slug,
      createdAt: row.created_at,
      itemCount: Number(row.item_count),
      memberCount: Number(row.member_count),
    })),
  };
}

interface AuthEventAdminRow {
  id: string;
  user_id: string | null;
  username: string | null;
  event: string;
  ip: string | null;
  user_agent: string | null;
  created_at: string;
}

export async function listAdminAuthEvents(input: {
  limit: number;
  offset: number;
}): Promise<{ items: AdminAuthEventRow[]; total: number }> {
  const totalRow = await getRow<{ total: number }>('SELECT COUNT(*) AS total FROM auth_events');
  const rows = await getRows<AuthEventAdminRow>(
    `SELECT a.id, a.user_id, u.username AS username, a.event, a.ip, a.user_agent, a.created_at
     FROM auth_events a LEFT JOIN users u ON u.id = a.user_id
     ORDER BY a.created_at DESC LIMIT ? OFFSET ?`,
    [input.limit, input.offset],
  );
  return {
    total: totalRow?.total ?? 0,
    items: rows.map((row) => ({
      id: row.id,
      userId: row.user_id,
      username: row.username,
      event: row.event as AuthEventType,
      ip: row.ip,
      userAgent: row.user_agent,
      createdAt: row.created_at,
    })),
  };
}
