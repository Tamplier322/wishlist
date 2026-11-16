import type { AuthEvent } from '../types/domain';

export interface AdminStats {
  users: number;
  wishlists: number;
  items: number;
  comments: number;
  invites: number;
  events: number;
  authEvents: number;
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

export interface AdminAuthEventRow extends AuthEvent {
  username: string | null;
}
