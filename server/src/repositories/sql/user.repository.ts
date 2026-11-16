import { execRun, getRow, getRows } from '../../config/database';
import { createId } from '../../utils/ids';
import type { PublicUser, User, UserRole } from '../../types/domain';

export interface UserWithPassword extends User {
  passwordHash: string;
}

interface UserRow {
  id: string;
  username: string;
  display_name: string;
  email: string;
  password_hash: string;
  avatar_color: string;
  avatar_image: string | null;
  has_password: number;
  role: string;
  is_blocked: number;
  created_at: string;
}

function toUser(row: UserRow): User {
  return {
    id: row.id,
    username: row.username,
    displayName: row.display_name || row.username,
    email: row.email,
    avatarColor: row.avatar_color,
    avatarImage: row.avatar_image,
    hasPassword: row.has_password !== 0,
    role: row.role === 'admin' ? 'admin' : 'user',
    isBlocked: row.is_blocked !== 0,
    createdAt: row.created_at,
  };
}

function toUserWithPassword(row: UserRow): UserWithPassword {
  return { ...toUser(row), passwordHash: row.password_hash };
}

const COLUMNS =
  'id, username, display_name, email, password_hash, avatar_color, avatar_image, has_password, role, is_blocked, created_at';


export async function createUser(input: {
  username: string;
  displayName?: string;
  email: string;
  passwordHash: string;
  avatarColor: string;
  hasPassword?: boolean;
  role?: UserRole;
}): Promise<User> {
  const id = createId();
  const now = new Date().toISOString();
  const hasPassword = input.hasPassword !== false;
  const displayName = input.displayName?.trim() || input.username;
  const role: UserRole = input.role === 'admin' ? 'admin' : 'user';
  await execRun(
    `INSERT INTO users
      (id, username, display_name, email, password_hash, avatar_color, avatar_image, has_password, role, is_blocked, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      input.username,
      displayName,
      input.email,
      input.passwordHash,
      input.avatarColor,
      null,
      hasPassword ? 1 : 0,
      role,
      0,
      now,
    ],
  );
  return {
    id,
    username: input.username,
    displayName,
    email: input.email,
    avatarColor: input.avatarColor,
    avatarImage: null,
    hasPassword,
    role,
    isBlocked: false,
    createdAt: now,
  };
}


export async function findUserByLogin(login: string): Promise<UserWithPassword | null> {
  const row = await getRow<UserRow>(
    `SELECT ${COLUMNS} FROM users
     WHERE LOWER(username) = LOWER(?) OR LOWER(email) = LOWER(?)`,
    [login, login],
  );
  return row ? toUserWithPassword(row) : null;
}

export async function findUserByUsername(username: string): Promise<User | null> {
  const row = await getRow<UserRow>(
    `SELECT ${COLUMNS} FROM users WHERE LOWER(username) = LOWER(?)`,
    [username],
  );
  return row ? toUser(row) : null;
}

export async function findUserByEmail(email: string): Promise<User | null> {
  const row = await getRow<UserRow>(
    `SELECT ${COLUMNS} FROM users WHERE LOWER(email) = LOWER(?)`,
    [email],
  );
  return row ? toUser(row) : null;
}

export async function findUserById(id: string): Promise<User | null> {
  const row = await getRow<UserRow>(`SELECT ${COLUMNS} FROM users WHERE id = ?`, [id]);
  return row ? toUser(row) : null;
}

export async function findUserWithPasswordById(id: string): Promise<UserWithPassword | null> {
  const row = await getRow<UserRow>(`SELECT ${COLUMNS} FROM users WHERE id = ?`, [id]);
  return row ? toUserWithPassword(row) : null;
}

export async function updatePassword(id: string, passwordHash: string): Promise<User | null> {
  await execRun(`UPDATE users SET password_hash = ?, has_password = 1 WHERE id = ?`, [
    passwordHash,
    id,
  ]);
  return findUserById(id);
}

export async function updateUserProfile(
  id: string,
  patch: {
    displayName?: string;
    username?: string;
    email?: string;
    avatarColor?: string;
    avatarImage?: string | null;
    role?: UserRole;
    isBlocked?: boolean;
  },
): Promise<User | null> {
  const existing = await findUserById(id);
  if (!existing) return null;

  const fields: string[] = [];
  const values: Array<string | number | null> = [];
  if (patch.displayName !== undefined) {
    fields.push('display_name = ?');
    values.push(patch.displayName);
  }
  if (patch.username !== undefined) {
    fields.push('username = ?');
    values.push(patch.username);
  }
  if (patch.email !== undefined) {
    fields.push('email = ?');
    values.push(patch.email);
  }
  if (patch.avatarColor !== undefined) {
    fields.push('avatar_color = ?');
    values.push(patch.avatarColor);
  }
  if (patch.avatarImage !== undefined) {
    fields.push('avatar_image = ?');
    values.push(patch.avatarImage);
  }
  if (patch.role !== undefined) {
    fields.push('role = ?');
    values.push(patch.role === 'admin' ? 'admin' : 'user');
  }
  if (patch.isBlocked !== undefined) {
    fields.push('is_blocked = ?');
    values.push(patch.isBlocked ? 1 : 0);
  }

  if (fields.length > 0) {
    await execRun(`UPDATE users SET ${fields.join(', ')} WHERE id = ?`, [...values, id]);
  }
  return findUserById(id);
}

export async function deleteUserAccount(id: string): Promise<void> {
  await execRun(
    `DELETE FROM events
     WHERE actor_id = ?
        OR wishlist_id IN (SELECT id FROM wishlists WHERE owner_id = ?)`,
    [id, id],
  );
  await execRun('DELETE FROM auth_events WHERE user_id = ?', [id]);
  await execRun('DELETE FROM users WHERE id = ?', [id]);
}

export async function findPublicUserById(id: string): Promise<PublicUser | null> {
  const row = await getRow<Pick<UserRow, 'id' | 'username' | 'avatar_color'>>(
    'SELECT id, username, avatar_color FROM users WHERE id = ?',
    [id],
  );
  return row ? { id: row.id, username: row.username, avatarColor: row.avatar_color } : null;
}

export async function listUsers(input: {
  search?: string;
  limit: number;
  offset: number;
}): Promise<{ items: User[]; total: number }> {
  const where: string[] = [];
  const params: Array<string | number> = [];
  if (input.search && input.search.trim()) {
    where.push('(LOWER(username) LIKE ? OR LOWER(email) LIKE ? OR LOWER(display_name) LIKE ?)');
    const like = `%${input.search.trim().toLowerCase()}%`;
    params.push(like, like, like);
  }
  const clause = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
  const totalRow = await getRow<{ total: number }>(
    `SELECT COUNT(*) AS total FROM users ${clause}`,
    params,
  );
  const rows = await getRows<UserRow>(
    `SELECT ${COLUMNS} FROM users ${clause} ORDER BY created_at DESC LIMIT ? OFFSET ?`,
    [...params, input.limit, input.offset],
  );
  return { items: rows.map(toUser), total: totalRow?.total ?? 0 };
}

export async function countUsers(): Promise<number> {
  const row = await getRow<{ total: number }>('SELECT COUNT(*) AS total FROM users');
  return row?.total ?? 0;
}
