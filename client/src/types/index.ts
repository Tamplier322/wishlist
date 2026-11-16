

export type Priority = 'low' | 'medium' | 'high';
export type ItemStatus = 'wanted' | 'reserved' | 'purchased';
export type WishKind = 'game' | 'skin' | 'book' | 'app' | 'tech' | 'other';
export type ViewMode = 'cards' | 'text';

export const WISH_KINDS: ReadonlyArray<{ value: WishKind; label: string }> = [
  { value: 'game', label: 'Игра' },
  { value: 'book', label: 'Книга' },
  { value: 'app', label: 'Приложение / медиа' },
  { value: 'tech', label: 'Техника' },
  { value: 'other', label: 'Другое' },
  { value: 'skin', label: 'Игровой предмет' },
];

export const PRIORITY_LABELS: Record<Priority, string> = {
  low: 'Низкий',
  medium: 'Средний',
  high: 'Высокий',
};

export const STATUS_LABELS: Record<ItemStatus, string> = {
  wanted: 'Хочу',
  reserved: 'Забронировано',
  purchased: 'Куплено',
};

export const KIND_LABELS: Record<WishKind, string> = {
  game: 'Игра',
  skin: 'Скин',
  book: 'Книга',
  app: 'Приложение',
  tech: 'Техника',
  other: 'Другое',
};

export type UserRole = 'user' | 'admin';

export interface User {
  id: string;
  username: string;
  displayName: string;
  email: string;
  avatarColor: string;

  avatarImage: string | null;
  hasPassword?: boolean;
  role?: UserRole;
  isBlocked?: boolean;
  createdAt: string;
}

export type OAuthProvider = 'google' | 'telegram';

export type AuthEventType =
  | 'login'
  | 'login_failed'
  | 'oauth_login'
  | 'password_set'
  | 'logout'
  | 'session_revoked'
  | 'token_reuse';

export interface AuthEvent {
  id: string;
  userId: string | null;
  event: AuthEventType;
  ip: string | null;
  userAgent: string | null;
  createdAt: string;
}

export interface AuthEventsResponse {
  events: AuthEvent[];
}

export interface DeviceSession {
  id: string;
  createdAt: string;
  expiresAt: string;
  current: boolean;
}

export interface SessionsResponse {
  sessions: DeviceSession[];
}

export interface AdminStats {
  users: number;
  wishlists: number;
  items: number;
  comments: number;
  invites: number;
  events: number;
  authEvents: number;
}

export interface AdminUser {
  id: string;
  username: string;
  displayName: string;
  email: string;
  avatarColor: string;
  avatarImage: string | null;
  hasPassword: boolean;
  role: UserRole;
  isBlocked: boolean;
  createdAt: string;
}

export interface AdminUserList {
  items: AdminUser[];
  total: number;
  page: number;
  pageSize: number;
}

export interface AdminWishlistRow {
  id: string;
  ownerId: string;
  ownerUsername: string;
  name: string;
  description: string;
  isShared: boolean;
  shareSlug: string | null;
  createdAt: string;
  itemCount: number;
  memberCount: number;
}

export interface AdminWishlistList {
  items: AdminWishlistRow[];
  total: number;
}

export interface AdminAuthEventRow extends AuthEvent {
  username: string | null;
}

export interface AdminAuthEventList {
  items: AdminAuthEventRow[];
  total: number;
}

export interface AdminUserDetail {
  user: AdminUser;
  wishlists: Array<{ id: string; name: string; isShared: boolean; createdAt: string }>;
  oauthAccounts: Array<{
    provider: OAuthProvider;
    displayName: string | null;
    email: string | null;
    createdAt: string;
  }>;
  authEvents: AuthEvent[];
}

export interface MetricCounter {
  userId: string;
  username: string;
  count: number;
}

export interface UserMetrics {
  userId: string;
  wishlistsOwned: number;
  itemsCreated: number;
  itemsPurchased: number;
  itemsReservedByOthers: number;
  reservationsMade: number;
  reservationsReceived: number;
  commentsWritten: number;
  commentsReceived: number;
  invitesSent: number;
  invitesReceived: number;
  memberships: number;
  loginCount: number;
  lastLoginAt: string | null;
  totalWishValue: number;
  purchasedValue: number;
  byStatus: Record<ItemStatus, number>;
  byKind: Record<WishKind, number>;
  byPriority: Record<Priority, number>;
  topReservers: MetricCounter[];
  computedAt: string;
}

export interface DailyMetricsRow {
  day: string;
  payload: UserMetrics;
}

export interface TopWishlist {
  wishlistId: string;
  name: string;
  ownerUsername: string;
  itemCount: number;
  purchasedCount: number;
}

export interface MetricsOverview {
  totalUsers: number;
  activeUsers30d: number;
  totalWishlists: number;
  totalItems: number;
  totalPurchased: number;
  totalReserved: number;
  totalComments: number;
  totalInvites: number;
  totalLogins: number;
  totalWishValue: number;
  topByItems: MetricCounter[];
  topByPurchased: MetricCounter[];
  topReservers: MetricCounter[];
  topWishlists: TopWishlist[];
}

export interface OAuthAccountInfo {
  provider: OAuthProvider;
  displayName: string | null;
  avatarUrl: string | null;
  email: string | null;
  createdAt: string;
}

export interface OAuthAvailability {
  google: boolean;
  telegram: { enabled: boolean; botUsername: string | null; botId: string | null };
}

export interface OAuthAccountsResponse {
  accounts: OAuthAccountInfo[];
  hasPassword: boolean;
  available: OAuthAvailability;
}

export interface AuthResponse {
  token: string;
  refreshToken?: string;
  user: User;
}

export interface PublicUser {
  id: string;
  username: string;
  avatarColor: string;
}

export interface Category {
  id: string;
  ownerId: string;
  name: string;
  color: string;
  position: number;
}

export interface Workspace {
  id: string;
  ownerId: string;
  name: string;
  color: string;
  createdAt: string;
}

export type WishlistVisibility = 'private' | 'friends' | 'public';

export interface Wishlist {
  id: string;
  ownerId: string;
  name: string;
  description: string;
  isShared: boolean;
  shareSlug: string | null;

  deadline: string | null;
  surpriseMode: boolean;

  visibility: WishlistVisibility;
  theme: string | null;

  workspaceId: string | null;
  createdAt: string;
}

export interface Comment {
  id: string;
  itemId: string;
  author: { id: string; username: string; avatarColor: string };
  text: string;
  hideFromAuthor: boolean;
  createdAt: string;
}

export interface WishlistStats {
  total: number;
  purchased: number;
}

export interface WishlistWithStats extends Wishlist {
  stats: WishlistStats;
}

export interface WishlistMember {
  id: string;
  wishlistId: string;
  userId: string;
  color: string;
  role: 'owner' | 'editor' | 'viewer' | 'member';
  joinedAt: string;
  user: PublicUser;
}

export interface FriendSummary {
  user: PublicUser;
  since: string;
}

export interface FriendRequest {
  id: string;
  user: PublicUser;
  direction: 'incoming' | 'outgoing';
  createdAt: string;
}

export interface FriendsOverview {
  friends: FriendSummary[];
  incoming: FriendRequest[];
  outgoing: FriendRequest[];
}

export interface FriendProfile {
  user: PublicUser;
  isFriend: boolean;
  lists: WishlistWithStats[];
}

export interface Invite {
  id: string;
  wishlistId: string;
  fromUserId: string;
  toUserId: string;
  status: 'pending' | 'accepted' | 'declined';
  createdAt: string;
  wishlistName: string;
  fromUsername: string;
}


export interface InviteInfo {
  wishlistId: string;
  name: string;
  owner: { id: string; username: string; avatarColor: string };
}

export interface WishItem {
  id: string;
  wishlistId: string;
  authorId: string;
  authorName: string;
  authorColor: string;
  categoryId: string | null;
  title: string;
  description: string;
  link: string;
  imageUrl: string;
  price: number | null;
  currency: string;
  priority: Priority;
  kind: WishKind;
  status: ItemStatus;
  reservedBy: string | null;
  reservedByName: string | null;
  reservedByColor: string | null;
  reservedUntil: string | null;
  purchasedBy: string | null;
  purchasedByName: string | null;
  purchasedByColor: string | null;
  purchasedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface TrashItem extends WishItem {
  deletedAt: string;
}

export type WishlistEventAction =
  | 'item-added'
  | 'item-updated'
  | 'item-removed'
  | 'item-restored'
  | 'item-purged'
  | 'wishlist-updated'
  | 'member-removed'
  | 'category-changed';

export interface WishlistEvent {
  id: string;
  wishlistId: string;
  actorId: string;
  actorName: string;
  action: WishlistEventAction;
  targetId: string | null;
  title: string | null;
  detail: string | null;
  createdAt: string;
}

export interface Offer {
  id: string;
  provider: string;
  title: string;
  price: number | null;
  currency: string;
  shipping?: number | null;
  totalPrice?: number | null;
  rating: number | null;
  ratingSource: string | null;
  extra: string | null;
  imageUrl: string | null;
  url: string;
  exact?: boolean;

  matchScore?: number;
  relevanceScore?: number;
  searchTerms?: string[];
}

export interface BestPrice {
  price: number;
  currency: string;
  provider: string;
  exact: boolean;
  shipping?: number | null;
  totalPrice?: number | null;
}

export interface PricePoint {
  t: string;
  price: number;
  currency: string;
  provider: string;
}

export interface PriceHistory {
  points: PricePoint[];
}

export interface SearchLink {
  name: string;
  url: string;
}

export interface BestImage {
  url: string | null;
}

export interface OffersResult {
  query: string;
  kind: WishKind;
  offers: Offer[];
  searchLinks: SearchLink[];
  providersUsed: string[];
  bestPrice: BestPrice | null;
}

export interface AiProductResult extends OffersResult {
  title: string;
  imageUrl: string | null;
  price: number | null;
  currency: string;
  productUrl: string | null;
  store: string | null;
  ai: boolean;
}

export interface WishlistContent {
  wishlist: Wishlist;
  members: WishlistMember[];
  categories: Category[];
  items: WishItem[];

  inviteCode?: string | null;
}

export interface SharedWishlistView {
  wishlist: Pick<
    Wishlist,
    'id' | 'name' | 'description' | 'shareSlug' | 'visibility' | 'theme' | 'surpriseMode'
  >;
  owner: PublicUser;
  members: WishlistMember[];
  categories: Category[];
  items: WishItem[];
  canReserve: boolean;
  isOwner: boolean;
  isFriend: boolean;
}


export interface Credentials {
  login: string;
  password: string;
  totpCode?: string;
}

export interface TotpStatus {
  enabled: boolean;
}

export interface TotpSetup {
  secret: string;
  otpauthUri: string;
}

export interface RegisterData {
  username: string;
  email: string;
  password: string;
}

export interface ItemFormValue {
  title: string;
  description: string;
  link: string;
  imageUrl: string;
  categoryId: string | null;
  price: number | null;
  currency: string;
  priority: Priority;
  kind: WishKind;
  status: ItemStatus;
}


export interface WishlistChange {
  id?: number;
  wishlistId: string;
  actorId: string;
  reason:
    | 'item-added'
    | 'item-updated'
    | 'item-removed'
    | 'wishlist-updated'
    | 'member-removed'
    | 'category-changed'
    | 'comment-added';
  detail?: string;
  status?: ItemStatus;
  at?: string;
}

export interface PresenceUser {
  userId: string;
  username: string;
  color: string | null;
}

export interface PresencePayload {
  wishlistId: string;
  users: PresenceUser[];
}

export interface TypingPayload {
  wishlistId: string;
  itemId: string;
  userId: string;
  username: string;
}
