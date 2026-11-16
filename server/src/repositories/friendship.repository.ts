import { env } from '../config/env';
import * as sql from './sql/friendship.repository';
import * as firestore from './firestore/friendship.repository';

const impl = env.dbDriver === 'firestore' ? firestore : sql;

export const createFriendship = impl.createFriendship;
export const findFriendship = impl.findFriendship;
export const findFriendshipBetween = impl.findFriendshipBetween;
export const findAcceptedFriendshipBetween = impl.findAcceptedFriendshipBetween;
export const updateFriendshipStatus = impl.updateFriendshipStatus;
export const deleteFriendship = impl.deleteFriendship;
export const deleteFriendshipBetween = impl.deleteFriendshipBetween;
export const listFriendshipsByUser = impl.listFriendshipsByUser;
export const listAcceptedFriendIds = impl.listAcceptedFriendIds;
