import type {
  AiProductResult,
  Category,
  FriendProfile,
  FriendRequest,
  FriendsOverview,
  FriendSummary,
  OAuthAccountInfo,
  OAuthAccountsResponse,
  Offer,
  OffersResult,
  PublicUser,
  SharedWishlistView,
  TrashItem,
  User,
  WishItem,
  Wishlist,
  WishlistContent,
  WishlistEvent,
  WishlistWithStats,
} from './index';
import type {
  ApiAiProductResult,
  ApiCategory,
  ApiEvent,
  ApiFriendProfile,
  ApiFriendRequest,
  ApiFriendsOverview,
  ApiFriendSummary,
  ApiOAuthAccount,
  ApiOAuthAccounts,
  ApiOffer,
  ApiOffersResult,
  ApiPublicUser,
  ApiSharedWishlistView,
  ApiTrashItem,
  ApiUser,
  ApiWishItem,
  ApiWishlist,
  ApiWishlistContent,
  ApiWishlistWithStats,
} from './api-contract';

type Satisfies<Server extends Client, Client> = [Server] extends [Client] ? true : false;

const publicUser: Satisfies<ApiPublicUser, PublicUser> = true;
const category: Satisfies<ApiCategory, Category> = true;
const wishItem: Satisfies<ApiWishItem, WishItem> = true;
const trashItem: Satisfies<ApiTrashItem, TrashItem> = true;
const wishlist: Satisfies<ApiWishlist, Wishlist> = true;
const offer: Satisfies<ApiOffer, Offer> = true;
const offersResult: Satisfies<ApiOffersResult, OffersResult> = true;
const aiProductResult: Satisfies<ApiAiProductResult, AiProductResult> = true;
const wishlistContent: Satisfies<ApiWishlistContent, WishlistContent> = true;
const event: Satisfies<ApiEvent, WishlistEvent> = true;
const user: Satisfies<ApiUser, User> = true;
const oauthAccount: Satisfies<ApiOAuthAccount, OAuthAccountInfo> = true;
const oauthAccounts: Satisfies<ApiOAuthAccounts, OAuthAccountsResponse> = true;
const wishlistWithStats: Satisfies<ApiWishlistWithStats, WishlistWithStats> = true;
const friendSummary: Satisfies<ApiFriendSummary, FriendSummary> = true;
const friendRequest: Satisfies<ApiFriendRequest, FriendRequest> = true;
const friendsOverview: Satisfies<ApiFriendsOverview, FriendsOverview> = true;
const friendProfile: Satisfies<ApiFriendProfile, FriendProfile> = true;
const sharedWishlistView: Satisfies<ApiSharedWishlistView, SharedWishlistView> = true;

export const contractParityChecks = [
  publicUser,
  category,
  wishItem,
  trashItem,
  wishlist,
  offer,
  offersResult,
  aiProductResult,
  wishlistContent,
  event,
  user,
  oauthAccount,
  oauthAccounts,
  wishlistWithStats,
  friendSummary,
  friendRequest,
  friendsOverview,
  friendProfile,
  sharedWishlistView,
] as const;
