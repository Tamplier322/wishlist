import { env } from '../config/env';
import * as sql from './sql/admin.repository';
import * as firestore from './firestore/admin.repository';

const impl = env.dbDriver === 'firestore' ? firestore : sql;

export type { AdminAuthEventRow, AdminStats, AdminWishlistRow } from './admin.types';

export const adminStats = impl.adminStats;
export const listAdminWishlists = impl.listAdminWishlists;
export const listAdminAuthEvents = impl.listAdminAuthEvents;
