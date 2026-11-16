import { firestore, COLLECTIONS } from '../../config/firebase';
import { createId } from '../../utils/ids';
import type { Friendship, FriendshipStatus } from '../../types/domain';

interface FriendshipDoc {
  requesterId: string;
  addresseeId: string;
  status: FriendshipStatus;
  createdAt: string;
  updatedAt: string;
}

function collection() {
  return firestore().collection(COLLECTIONS.friendships);
}

function toFriendship(id: string, data: FriendshipDoc): Friendship {
  return {
    id,
    requesterId: data.requesterId,
    addresseeId: data.addresseeId,
    status: data.status === 'accepted' ? 'accepted' : 'pending',
    createdAt: data.createdAt,
    updatedAt: data.updatedAt,
  };
}

export async function createFriendship(
  requesterId: string,
  addresseeId: string,
): Promise<Friendship> {
  const id = createId();
  const now = new Date().toISOString();
  const doc: FriendshipDoc = {
    requesterId,
    addresseeId,
    status: 'pending',
    createdAt: now,
    updatedAt: now,
  };
  await collection().doc(id).set(doc);
  return toFriendship(id, doc);
}

export async function findFriendship(id: string): Promise<Friendship | null> {
  const snapshot = await collection().doc(id).get();
  if (!snapshot.exists) return null;
  return toFriendship(id, snapshot.data() as FriendshipDoc);
}

async function queryBetween(a: string, b: string): Promise<Friendship | null> {
  const [forward, backward] = await Promise.all([
    collection().where('requesterId', '==', a).where('addresseeId', '==', b).limit(1).get(),
    collection().where('requesterId', '==', b).where('addresseeId', '==', a).limit(1).get(),
  ]);
  const doc = forward.docs[0] ?? backward.docs[0];
  return doc ? toFriendship(doc.id, doc.data() as FriendshipDoc) : null;
}

export async function findFriendshipBetween(a: string, b: string): Promise<Friendship | null> {
  return queryBetween(a, b);
}

export async function findAcceptedFriendshipBetween(
  a: string,
  b: string,
): Promise<Friendship | null> {
  const friendship = await queryBetween(a, b);
  return friendship && friendship.status === 'accepted' ? friendship : null;
}

export async function updateFriendshipStatus(
  id: string,
  status: FriendshipStatus,
): Promise<void> {
  await collection()
    .doc(id)
    .update({ status, updatedAt: new Date().toISOString() });
}

export async function deleteFriendship(id: string): Promise<void> {
  await collection().doc(id).delete();
}

export async function deleteFriendshipBetween(a: string, b: string): Promise<void> {
  const friendship = await queryBetween(a, b);
  if (friendship) await collection().doc(friendship.id).delete();
}

export async function listFriendshipsByUser(userId: string): Promise<Friendship[]> {
  const [asRequester, asAddressee] = await Promise.all([
    collection().where('requesterId', '==', userId).get(),
    collection().where('addresseeId', '==', userId).get(),
  ]);
  const map = new Map<string, Friendship>();
  [...asRequester.docs, ...asAddressee.docs].forEach((doc) => {
    map.set(doc.id, toFriendship(doc.id, doc.data() as FriendshipDoc));
  });
  return [...map.values()].sort((left, right) => right.createdAt.localeCompare(left.createdAt));
}

export async function listAcceptedFriendIds(userId: string): Promise<string[]> {
  const friendships = await listFriendshipsByUser(userId);
  return friendships
    .filter((friendship) => friendship.status === 'accepted')
    .map((friendship) =>
      friendship.requesterId === userId ? friendship.addresseeId : friendship.requesterId,
    );
}
