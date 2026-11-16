import bcrypt from 'bcryptjs';
import { env } from '../config/env';
import { logger } from '../config/logger';
import {
  createUser,
  deleteUserAccount,
  findUserById,
  findUserByUsername,
  listUsers,
  updatePassword,
  updateUserProfile,
} from '../repositories/user.repository';
import {
  deleteWishlist as deleteWishlistRecord,
  findWishlistsByUser,
} from '../repositories/wishlist.repository';
import { findOAuthAccountsByUser } from '../repositories/oauth-account.repository';
import { findAuthEventsByUser } from '../repositories/auth-event.repository';
import {
  adminStats,
  listAdminAuthEvents,
  listAdminWishlists,
} from '../repositories/admin.repository';
import { revokeAllUserTokens } from './refresh-token.service';
import { pickUserColor } from '../utils/colors';
import { badRequest, notFound } from '../utils/errors';
import { signUploadUrl } from '../utils/signed-url';
import type { User, UserRole } from '../types/domain';

const BCRYPT_ROUNDS = 12;

export async function ensureAdminAccount(): Promise<void> {
  const login = env.admin.login.trim();
  const password = env.admin.password;
  if (!login || !password) {
    logger.warn('ADMIN_LOGIN/ADMIN_PASSWORD не заданы — создание администратора пропущено');
    return;
  }

  const existing = await findUserByUsername(login);
  const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);

  if (!existing) {
    await createUser({
      username: login,
      displayName: 'Администратор',
      email: env.admin.email,
      passwordHash,
      avatarColor: pickUserColor(),
      role: 'admin',
    });
    logger.info({ login }, 'Создан аккаунт администратора');
    return;
  }

  await updateUserProfile(existing.id, { role: 'admin' });
  await updatePassword(existing.id, passwordHash);
  logger.info({ login }, 'Учётные данные администратора обновлены');
}

export interface PageInput {
  page?: number;
  pageSize?: number;
  search?: string;
}

function paginate(input: PageInput): { limit: number; offset: number; page: number } {
  const pageSize = Math.min(Math.max(input.pageSize ?? 20, 1), 100);
  const page = Math.max(input.page ?? 1, 1);
  return { limit: pageSize, offset: (page - 1) * pageSize, page };
}

function toAdminUser(user: User) {
  return {
    id: user.id,
    username: user.username,
    displayName: user.displayName,
    email: user.email,
    avatarColor: user.avatarColor,
    avatarImage: user.avatarImage ? signUploadUrl(user.avatarImage) : null,
    hasPassword: user.hasPassword,
    role: user.role,
    isBlocked: user.isBlocked,
    createdAt: user.createdAt,
  };
}

export async function getStats() {
  return adminStats();
}

export async function listUsersAdmin(input: PageInput) {
  const { limit, offset, page } = paginate(input);
  const result = await listUsers({ search: input.search, limit, offset });
  return {
    items: result.items.map(toAdminUser),
    total: result.total,
    page,
    pageSize: limit,
  };
}

export async function getUserDetail(id: string) {
  const user = await findUserById(id);
  if (!user) throw notFound('Пользователь не найден');

  const [wishlists, accounts, authEvents] = await Promise.all([
    findWishlistsByUser(id),
    findOAuthAccountsByUser(id),
    findAuthEventsByUser(id, 20),
  ]);

  return {
    user: toAdminUser(user),
    wishlists: wishlists.map((wishlist) => ({
      id: wishlist.id,
      name: wishlist.name,
      isShared: wishlist.isShared,
      createdAt: wishlist.createdAt,
    })),
    oauthAccounts: accounts.map((account) => ({
      provider: account.provider,
      displayName: account.displayName,
      email: account.email,
      createdAt: account.createdAt,
    })),
    authEvents,
  };
}

export async function updateUserAdmin(
  id: string,
  patch: { role?: UserRole; isBlocked?: boolean },
): Promise<User> {
  const existing = await findUserById(id);
  if (!existing) throw notFound('Пользователь не найден');

  const normalized: { role?: UserRole; isBlocked?: boolean } = {};
  if (patch.role !== undefined) normalized.role = patch.role === 'admin' ? 'admin' : 'user';
  if (patch.isBlocked !== undefined) normalized.isBlocked = patch.isBlocked;

  const updated = await updateUserProfile(id, normalized);
  if (!updated) throw notFound('Пользователь не найден');

  if (patch.isBlocked === true) await revokeAllUserTokens(id);
  return updated;
}

export async function deleteUserAdmin(id: string): Promise<void> {
  const existing = await findUserById(id);
  if (!existing) throw notFound('Пользователь не найден');
  await revokeAllUserTokens(id);
  await deleteUserAccount(id);
}

export async function revokeUserSessions(id: string): Promise<void> {
  const existing = await findUserById(id);
  if (!existing) throw notFound('Пользователь не найден');
  await revokeAllUserTokens(id);
}

export async function listWishlistsAdmin(input: PageInput) {
  const { limit, offset } = paginate(input);
  return listAdminWishlists({ search: input.search, limit, offset });
}

export async function deleteWishlistAdmin(id: string): Promise<void> {
  const deleted = await deleteWishlistRecord(id);
  if (!deleted) throw badRequest('Не удалось удалить список');
}

export async function listAuthEventsAdmin(input: PageInput) {
  const { limit, offset } = paginate(input);
  return listAdminAuthEvents({ limit, offset });
}
