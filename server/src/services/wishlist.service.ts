import {
  createWishlist,
  deleteWishlist,
  findWishlistById,
  findWishlistBySlug,
  findWishlistsByUser,
  setShared,
  updateWishlist,
} from '../repositories/wishlist.repository';
import {
  addMember,
  countMembers,
  deleteMember,
  findMember,
  findMembersByWishlist,
  findTakenColors,
  updateMemberRole,
} from '../repositories/member.repository';
import { findItemsStats } from '../repositories/wishlist.repository';
import type { WishlistWithStats } from '../types/domain';
import { findCategoriesByOwner } from '../repositories/category.repository';
import { findItemRecordById, findItemsByWishlist, updateItem } from '../repositories/item.repository';
import { findUserById, findPublicUserById } from '../repositories/user.repository';
import type {
  MemberRole,
  PublicUser,
  SharedWishlistView,
  WishItem,
  Wishlist,
  WishlistContent,
  WishlistMember,
  WishlistVisibility,
} from '../types/domain';
import { releaseExpiredReservations, reservationExpiryIso } from './reservation.service';
import { recordMetricEvent } from './metrics.service';
import { emitWishlistChange } from '../socket/events';
import { areFriends } from './friend.service';
import { pickMemberColor } from '../utils/colors';
import { badRequest, conflict, forbidden, notFound } from '../utils/errors';


export const MAX_TOTAL_MEMBERS = 5;

export async function listWishlists(userId: string): Promise<WishlistWithStats[]> {
  const wishlists = await findWishlistsByUser(userId);
  const stats = await findItemsStats(wishlists.map((wishlist) => wishlist.id));

  return wishlists.map((wishlist) => ({
    ...wishlist,
    stats: stats.get(wishlist.id) ?? { total: 0, purchased: 0 },
  }));
}

export async function createWishlistForUser(
  userId: string,
  input: {
    name: string;
    description?: string;
    workspaceId?: string | null;
    visibility?: WishlistVisibility;
    theme?: string | null;
    memberIds?: string[];
  },
): Promise<Wishlist> {
  const user = await findUserById(userId);
  if (!user) throw notFound('Пользователь не найден');

  const memberIds = [...new Set((input.memberIds ?? []).filter((id) => id && id !== userId))];
  if (memberIds.length > MAX_TOTAL_MEMBERS - 1) {
    throw conflict(`Достигнут лимит участников (${MAX_TOTAL_MEMBERS})`);
  }
  for (const memberId of memberIds) {
    if (!(await areFriends(userId, memberId))) {
      throw badRequest('Добавлять в общий список можно только друзей');
    }
  }

  const wishlist = await createWishlist({
    ownerId: userId,
    name: input.name,
    description: input.description,
    workspaceId: input.workspaceId ?? null,
    visibility: input.visibility ?? 'private',
    theme: input.theme ?? null,
  });

  await addMember(
    { wishlistId: wishlist.id, userId, color: user.avatarColor, role: 'owner' },
    user,
  );

  if (memberIds.length > 0) {
    const takenColors = [user.avatarColor];
    for (const memberId of memberIds) {
      const memberUser = await findUserById(memberId);
      if (!memberUser) continue;
      const color = pickMemberColor(takenColors);
      takenColors.push(color);
      await addMember({ wishlistId: wishlist.id, userId: memberId, color, role: 'member' });
    }
  }

  recordMetricEvent({ userId, kind: 'wishlist_created', wishlistId: wishlist.id });
  return wishlist;
}

export async function addMemberToWishlist(
  wishlistId: string,
  actorId: string,
  memberUserId: string,
): Promise<void> {
  const wishlist = await getAccessibleWishlist(wishlistId, actorId);
  requireOwner(wishlist, actorId);
  if (memberUserId === actorId) throw badRequest('Нельзя добавить себя в список');
  if (!(await areFriends(actorId, memberUserId))) {
    throw badRequest('Добавлять в список можно только друзей');
  }

  const [existing, memberCount, takenColors] = await Promise.all([
    findMember(wishlistId, memberUserId),
    countMembers(wishlistId),
    findTakenColors(wishlistId),
  ]);
  if (existing) throw conflict('Пользователь уже участник списка');
  if (memberCount >= MAX_TOTAL_MEMBERS) {
    throw conflict(`Достигнут лимит участников (${MAX_TOTAL_MEMBERS})`);
  }
  const target = await findUserById(memberUserId);
  if (!target) throw notFound('Пользователь не найден');

  await addMember({
    wishlistId,
    userId: memberUserId,
    color: pickMemberColor(takenColors),
    role: 'member',
  });
  emitWishlistChange({ wishlistId, actorId, reason: 'wishlist-updated', detail: 'member-joined' });
}


export async function getAccessibleWishlist(wishlistId: string, userId: string): Promise<Wishlist> {
  const wishlist = await findWishlistById(wishlistId);
  if (!wishlist) throw notFound('Список не найден');
  if (wishlist.ownerId !== userId && !(await findMember(wishlistId, userId))) {
    throw forbidden('Нет доступа к этому списку');
  }
  return wishlist;
}

export function requireOwner(wishlist: Wishlist, userId: string): void {
  if (wishlist.ownerId !== userId) throw forbidden('Доступно только владельцу списка');
}

export async function assertCanEdit(wishlist: Wishlist, userId: string): Promise<void> {
  if (wishlist.ownerId === userId) return;
  const member = await findMember(wishlist.id, userId);
  if (!member) throw forbidden('Нет доступа к этому списку');
  if (member.role === 'viewer') throw forbidden('Режим просмотра: изменения запрещены');
}

export async function editWishlist(
  wishlistId: string,
  userId: string,
  patch: {
    name?: string;
    description?: string;
    deadline?: string | null;
    workspaceId?: string | null;
    surpriseMode?: boolean;
    visibility?: WishlistVisibility;
    theme?: string | null;
  },
): Promise<Wishlist> {
  const wishlist = await getAccessibleWishlist(wishlistId, userId);
  requireOwner(wishlist, userId);
  const updated = await updateWishlist(wishlistId, patch, wishlist);
  if (!updated) throw notFound('Список не найден');
  emitWishlistChange({ wishlistId, actorId: userId, reason: 'wishlist-updated' });
  return updated;
}

export async function removeWishlist(wishlistId: string, userId: string): Promise<void> {
  const wishlist = await getAccessibleWishlist(wishlistId, userId);
  requireOwner(wishlist, userId);
  await deleteWishlist(wishlistId);
}

export async function setWishlistShared(
  wishlistId: string,
  userId: string,
  isShared: boolean,
): Promise<Wishlist> {
  const wishlist = await getAccessibleWishlist(wishlistId, userId);
  requireOwner(wishlist, userId);
  const updated = await setShared(wishlistId, isShared, wishlist);
  if (!updated) throw notFound('Список не найден');
  return updated;
}

export async function getWishlistContent(wishlistId: string, userId: string): Promise<WishlistContent> {
  const wishlist = await getAccessibleWishlist(wishlistId, userId);
  const [members, categories, rawItems] = await Promise.all([
    findMembersByWishlist(wishlistId),
    findCategoriesByOwner(wishlist.ownerId),
    findItemsByWishlist(wishlistId),
  ]);
  const isOwner = wishlist.ownerId === userId;
  const items = await releaseExpiredReservations(rawItems);

  const visibleItems =
    isOwner && wishlist.surpriseMode
      ? items.map((item) =>
          item.reservedBy && item.reservedBy !== wishlist.ownerId
            ? { ...item, reservedBy: null, reservedByName: null, reservedByColor: null }
            : item,
        )
      : items;

  return {
    wishlist,
    members,
    categories,
    items: visibleItems,

    inviteCode: isOwner ? wishlist.inviteCode : undefined,
  };
}

export async function setMemberRole(
  wishlistId: string,
  actorId: string,
  targetUserId: string,
  role: Extract<MemberRole, 'editor' | 'viewer'>,
): Promise<void> {
  const wishlist = await getAccessibleWishlist(wishlistId, actorId);
  requireOwner(wishlist, actorId);
  if (targetUserId === wishlist.ownerId) throw badRequest('Роль владельца изменить нельзя');
  const member = await findMember(wishlistId, targetUserId);
  if (!member) throw notFound('Участник не найден');
  await updateMemberRole(wishlistId, targetUserId, role);
  emitWishlistChange({ wishlistId, actorId, reason: 'wishlist-updated', detail: 'role' });
}

export async function listMembers(wishlistId: string, userId: string): Promise<WishlistMember[]> {
  const wishlist = await getAccessibleWishlist(wishlistId, userId);
  return findMembersByWishlist(wishlist.id);
}


export async function removeMemberFromWishlist(
  wishlistId: string,
  actorId: string,
  targetUserId: string,
): Promise<void> {
  const wishlist = await getAccessibleWishlist(wishlistId, actorId);
  requireOwner(wishlist, actorId);
  if (targetUserId === wishlist.ownerId) throw badRequest('Владельца нельзя исключить из списка');
  await deleteMember(wishlistId, targetUserId);
  emitWishlistChange({ wishlistId, actorId, reason: 'member-removed' });
}


async function buildSharedView(
  wishlist: Wishlist,
  flags: { canReserve: boolean; isOwner: boolean; isFriend: boolean },
): Promise<SharedWishlistView> {
  const owner: PublicUser | null = await findPublicUserById(wishlist.ownerId);
  if (!owner) throw notFound('Владелец списка не найден');

  const [members, categories, rawItems] = await Promise.all([
    findMembersByWishlist(wishlist.id),
    findCategoriesByOwner(wishlist.ownerId),
    findItemsByWishlist(wishlist.id),
  ]);
  const items = await releaseExpiredReservations(rawItems);

  return {
    wishlist: {
      id: wishlist.id,
      name: wishlist.name,
      description: wishlist.description,
      shareSlug: wishlist.shareSlug,
      visibility: wishlist.visibility,
      theme: wishlist.theme,
      surpriseMode: wishlist.surpriseMode,
    },
    owner,
    members,
    categories,
    items,
    canReserve: flags.canReserve,
    isOwner: flags.isOwner,
    isFriend: flags.isFriend,
  };
}

export async function getSharedWishlist(slug: string): Promise<SharedWishlistView> {
  const wishlist = await findWishlistBySlug(slug);
  if (!wishlist) throw notFound('Список не найден или доступ по ссылке закрыт');
  return buildSharedView(wishlist, { canReserve: false, isOwner: false, isFriend: false });
}

export async function getWishlistView(
  wishlistId: string,
  viewerId: string,
): Promise<SharedWishlistView> {
  const wishlist = await findWishlistById(wishlistId);
  if (!wishlist) throw notFound('Список не найден');

  const isOwner = wishlist.ownerId === viewerId;
  const member = isOwner ? null : await findMember(wishlistId, viewerId);
  const isFriend = !isOwner && !member ? await areFriends(viewerId, wishlist.ownerId) : false;
  const allowed =
    isOwner ||
    member !== null ||
    wishlist.visibility === 'public' ||
    (wishlist.visibility === 'friends' && isFriend);
  if (!allowed) throw forbidden('Этот список скрыт настройками приватности');

  return buildSharedView(wishlist, { canReserve: !isOwner, isOwner, isFriend });
}

export async function reserveSharedItem(
  wishlistId: string,
  itemId: string,
  viewerId: string,
  reserve: boolean,
): Promise<WishItem> {
  const wishlist = await findWishlistById(wishlistId);
  if (!wishlist) throw notFound('Список не найден');
  if (wishlist.ownerId === viewerId) throw forbidden('В своём списке бронировать нельзя');

  const member = await findMember(wishlistId, viewerId);
  const isFriend = await areFriends(viewerId, wishlist.ownerId);
  const allowed =
    member !== null ||
    wishlist.visibility === 'public' ||
    (wishlist.visibility === 'friends' && isFriend);
  if (!allowed) throw forbidden('Список недоступен для бронирования');

  const item = await findItemRecordById(itemId);
  if (!item || item.wishlistId !== wishlistId || item.deletedAt) throw notFound('Желание не найдено');

  let updated: WishItem | null;
  if (reserve) {
    if (item.status === 'purchased') throw badRequest('Желание уже куплено');
    if (item.status === 'reserved' && item.reservedBy !== viewerId) {
      throw conflict('Желание уже забронировано');
    }
    updated = await updateItem(
      itemId,
      { status: 'reserved', reservedBy: viewerId, reservedUntil: reservationExpiryIso() },
      item,
    );
  } else {
    if (item.reservedBy !== viewerId) {
      throw forbidden('Снять бронь может только тот, кто её поставил');
    }
    updated = await updateItem(itemId, { status: 'wanted', reservedBy: null, reservedUntil: null }, item);
  }
  if (!updated) throw notFound('Желание не найдено');

  emitWishlistChange({
    wishlistId,
    actorId: viewerId,
    reason: 'item-updated',
    detail: updated.title,
    status: updated.status,
  });
  return updated;
}
