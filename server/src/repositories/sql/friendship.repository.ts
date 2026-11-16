import { execRun, getRow, getRows } from '../../config/database';
import { createId } from '../../utils/ids';
import type { Friendship, FriendshipStatus } from '../../types/domain';

interface FriendshipRow {
  id: string;
  requester_id: string;
  addressee_id: string;
  status: string;
  created_at: string;
  updated_at: string;
}

function toFriendship(row: FriendshipRow): Friendship {
  return {
    id: row.id,
    requesterId: row.requester_id,
    addresseeId: row.addressee_id,
    status: row.status as FriendshipStatus,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

const COLUMNS = 'id, requester_id, addressee_id, status, created_at, updated_at';

export async function createFriendship(
  requesterId: string,
  addresseeId: string,
): Promise<Friendship> {
  const id = createId();
  const now = new Date().toISOString();
  await execRun(
    `INSERT INTO friendships (id, requester_id, addressee_id, status, created_at, updated_at)
     VALUES (?, ?, ?, 'pending', ?, ?)`,
    [id, requesterId, addresseeId, now, now],
  );
  const created = await findFriendship(id);
  if (!created) throw new Error('Failed to create friendship');
  return created;
}

export async function findFriendship(id: string): Promise<Friendship | null> {
  const row = await getRow<FriendshipRow>(`SELECT ${COLUMNS} FROM friendships WHERE id = ?`, [id]);
  return row ? toFriendship(row) : null;
}

export async function findFriendshipBetween(
  a: string,
  b: string,
): Promise<Friendship | null> {
  const row = await getRow<FriendshipRow>(
    `SELECT ${COLUMNS} FROM friendships
     WHERE (requester_id = ? AND addressee_id = ?)
        OR (requester_id = ? AND addressee_id = ?)
     LIMIT 1`,
    [a, b, b, a],
  );
  return row ? toFriendship(row) : null;
}

export async function findAcceptedFriendshipBetween(
  a: string,
  b: string,
): Promise<Friendship | null> {
  const row = await getRow<FriendshipRow>(
    `SELECT ${COLUMNS} FROM friendships
     WHERE status = 'accepted'
       AND ((requester_id = ? AND addressee_id = ?) OR (requester_id = ? AND addressee_id = ?))
     LIMIT 1`,
    [a, b, b, a],
  );
  return row ? toFriendship(row) : null;
}

export async function updateFriendshipStatus(
  id: string,
  status: FriendshipStatus,
): Promise<void> {
  await execRun(`UPDATE friendships SET status = ?, updated_at = ? WHERE id = ?`, [
    status,
    new Date().toISOString(),
    id,
  ]);
}

export async function deleteFriendship(id: string): Promise<void> {
  await execRun(`DELETE FROM friendships WHERE id = ?`, [id]);
}

export async function deleteFriendshipBetween(a: string, b: string): Promise<void> {
  await execRun(
    `DELETE FROM friendships
     WHERE (requester_id = ? AND addressee_id = ?) OR (requester_id = ? AND addressee_id = ?)`,
    [a, b, b, a],
  );
}

export async function listFriendshipsByUser(userId: string): Promise<Friendship[]> {
  const rows = await getRows<FriendshipRow>(
    `SELECT ${COLUMNS} FROM friendships
     WHERE requester_id = ? OR addressee_id = ?
     ORDER BY created_at DESC`,
    [userId, userId],
  );
  return rows.map(toFriendship);
}

export async function listAcceptedFriendIds(userId: string): Promise<string[]> {
  const rows = await getRows<{ requester_id: string; addressee_id: string }>(
    `SELECT requester_id, addressee_id FROM friendships
     WHERE status = 'accepted' AND (requester_id = ? OR addressee_id = ?)`,
    [userId, userId],
  );
  return rows.map((row) => (row.requester_id === userId ? row.addressee_id : row.requester_id));
}
