import {
  createFriendship,
  deleteFriendship,
  deleteFriendshipBetween,
  findAcceptedFriendshipBetween,
  findFriendship,
  findFriendshipBetween,
  listAcceptedFriendIds,
  listFriendshipsByUser,
  updateFriendshipStatus,
} from '../repositories/friendship.repository';
import {
  findFriendVisibleWishlists,
  findItemsStats,
} from '../repositories/wishlist.repository';
import { findPublicUserById, findUserByUsername } from '../repositories/user.repository';
import type {
  FriendRequest,
  FriendSummary,
  FriendsOverview,
  PublicUser,
  WishlistWithStats,
} from '../types/domain';
import { badRequest, conflict, forbidden, notFound } from '../utils/errors';

export async function areFriends(a: string, b: string): Promise<boolean> {
  if (a === b) return false;
  return (await findAcceptedFriendshipBetween(a, b)) !== null;
}

export async function listFriendIds(userId: string): Promise<string[]> {
  return listAcceptedFriendIds(userId);
}

export async function getFriendsOverview(userId: string): Promise<FriendsOverview> {
  const friendships = await listFriendshipsByUser(userId);
  const friends: FriendSummary[] = [];
  const incoming: FriendRequest[] = [];
  const outgoing: FriendRequest[] = [];

  await Promise.all(
    friendships.map(async (friendship) => {
      const otherId =
        friendship.requesterId === userId ? friendship.addresseeId : friendship.requesterId;
      const user = await findPublicUserById(otherId);
      if (!user) return;
      if (friendship.status === 'accepted') {
        friends.push({ user, since: friendship.updatedAt });
      } else if (friendship.requesterId === userId) {
        outgoing.push({
          id: friendship.id,
          user,
          direction: 'outgoing',
          createdAt: friendship.createdAt,
        });
      } else {
        incoming.push({
          id: friendship.id,
          user,
          direction: 'incoming',
          createdAt: friendship.createdAt,
        });
      }
    }),
  );

  friends.sort((left, right) => left.user.username.localeCompare(right.user.username));
  incoming.sort((left, right) => right.createdAt.localeCompare(left.createdAt));
  outgoing.sort((left, right) => right.createdAt.localeCompare(left.createdAt));
  return { friends, incoming, outgoing };
}

export async function sendFriendRequest(userId: string, username: string): Promise<void> {
  const target = await findUserByUsername(username.trim());
  if (!target) throw notFound('Пользователь с таким логином не найден');
  if (target.id === userId) throw badRequest('Нельзя добавить себя в друзья');

  const existing = await findFriendshipBetween(userId, target.id);
  if (existing) {
    if (existing.status === 'accepted') throw conflict('Вы уже друзья');
    if (existing.requesterId === userId) throw conflict('Заявка уже отправлена');
    await updateFriendshipStatus(existing.id, 'accepted');
    return;
  }
  await createFriendship(userId, target.id);
}

export async function respondToFriendRequest(
  userId: string,
  requestId: string,
  accept: boolean,
): Promise<void> {
  const friendship = await findFriendship(requestId);
  if (!friendship) throw notFound('Заявка не найдена');
  if (friendship.addresseeId !== userId) throw forbidden('Нет доступа к этой заявке');
  if (friendship.status !== 'pending') throw conflict('Заявка уже обработана');
  if (accept) await updateFriendshipStatus(friendship.id, 'accepted');
  else await deleteFriendship(friendship.id);
}

export async function cancelFriendRequest(userId: string, requestId: string): Promise<void> {
  const friendship = await findFriendship(requestId);
  if (!friendship) throw notFound('Заявка не найдена');
  if (friendship.requesterId !== userId) throw forbidden('Нет доступа к этой заявке');
  if (friendship.status !== 'pending') throw conflict('Заявку нельзя отменить');
  await deleteFriendship(friendship.id);
}

export async function removeFriend(userId: string, friendUserId: string): Promise<void> {
  if (userId === friendUserId) throw badRequest('Некорректный пользователь');
  await deleteFriendshipBetween(userId, friendUserId);
}

export async function getFriendLists(
  viewerId: string,
  friendUserId: string,
): Promise<WishlistWithStats[]> {
  const isFriend = await areFriends(viewerId, friendUserId);
  const wishlists = await findFriendVisibleWishlists(friendUserId);
  const visible = wishlists.filter(
    (wishlist) =>
      wishlist.visibility === 'public' || (wishlist.visibility === 'friends' && isFriend),
  );
  const stats = await findItemsStats(visible.map((wishlist) => wishlist.id));
  return visible.map((wishlist) => ({
    ...wishlist,
    stats: stats.get(wishlist.id) ?? { total: 0, purchased: 0 },
  }));
}

export interface FriendProfile {
  user: PublicUser;
  isFriend: boolean;
  lists: WishlistWithStats[];
}

export async function getFriendProfile(
  viewerId: string,
  friendUserId: string,
): Promise<FriendProfile> {
  const user = await findPublicUserById(friendUserId);
  if (!user) throw notFound('Пользователь не найден');
  const isFriend = await areFriends(viewerId, friendUserId);
  const lists = await getFriendLists(viewerId, friendUserId);
  return { user, isFriend, lists };
}
