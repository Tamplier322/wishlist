import { findUserById } from '../repositories/user.repository';
import { findWishlistsByUser } from '../repositories/wishlist.repository';
import { findItemsByWishlist } from '../repositories/item.repository';
import { findCategoriesByOwner } from '../repositories/category.repository';
import { findIncomingInvites } from '../repositories/invite.repository';
import { findOAuthAccountsByUser } from '../repositories/oauth-account.repository';
import { findAuthEventsByUser } from '../repositories/auth-event.repository';
import { notFound } from '../utils/errors';
import type {
  AuthEvent,
  Category,
  Invite,
  OAuthAccount,
  WishItem,
  Wishlist,
} from '../types/domain';

export interface AccountExport {
  exportedAt: string;
  profile: {
    id: string;
    username: string;
    displayName: string;
    email: string;
    avatarColor: string;
    avatarImage: string | null;
    createdAt: string;
  };
  wishlists: Array<Wishlist & { items: WishItem[] }>;
  categories: Category[];
  invites: Invite[];
  oauthAccounts: OAuthAccount[];
  authEvents: AuthEvent[];
}

export async function exportAccount(userId: string): Promise<AccountExport> {
  const user = await findUserById(userId);
  if (!user) throw notFound('Пользователь не найден');

  const wishlists = await findWishlistsByUser(userId);
  const wishlistsWithItems = await Promise.all(
    wishlists.map(async (wishlist) => ({
      ...wishlist,
      items: await findItemsByWishlist(wishlist.id),
    })),
  );

  const [categories, invites, oauthAccounts, authEvents] = await Promise.all([
    findCategoriesByOwner(userId),
    findIncomingInvites(userId),
    findOAuthAccountsByUser(userId),
    findAuthEventsByUser(userId, 200),
  ]);

  return {
    exportedAt: new Date().toISOString(),
    profile: {
      id: user.id,
      username: user.username,
      displayName: user.displayName,
      email: user.email,
      avatarColor: user.avatarColor,
      avatarImage: user.avatarImage,
      createdAt: user.createdAt,
    },
    wishlists: wishlistsWithItems,
    categories,
    invites,
    oauthAccounts,
    authEvents,
  };
}
