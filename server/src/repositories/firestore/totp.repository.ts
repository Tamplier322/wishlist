import { firestore, COLLECTIONS } from '../../config/firebase';
import type { TotpRecord } from '../sql/totp.repository';

interface TotpDoc {
  secret: string;
  enabled: boolean;
  createdAt: string;
}

function collection() {
  return firestore().collection(COLLECTIONS.userTotp);
}

export async function getTotp(userId: string): Promise<TotpRecord | null> {
  const snapshot = await collection().doc(userId).get();
  if (!snapshot.exists) return null;
  const data = snapshot.data() as TotpDoc | undefined;
  if (!data) return null;
  return {
    userId,
    secret: data.secret,
    enabled: data.enabled === true,
    createdAt: data.createdAt,
  };
}

export async function upsertTotp(userId: string, secret: string, enabled: boolean): Promise<void> {
  await collection().doc(userId).set({
    secret,
    enabled,
    createdAt: new Date().toISOString(),
  });
}

export async function setTotpEnabled(userId: string, enabled: boolean): Promise<void> {
  await collection().doc(userId).set({ enabled }, { merge: true });
}

export async function deleteTotp(userId: string): Promise<void> {
  await collection().doc(userId).delete();
}
