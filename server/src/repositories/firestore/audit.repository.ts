import { firestore, COLLECTIONS } from '../../config/firebase';
import { createId } from '../../utils/ids';
import type { AuditEntry, AuditInput } from '../../types/domain';

interface AuditDoc {
  userId: string | null;
  method: string;
  path: string;
  status: number;
  ip: string | null;
  requestId: string | null;
  createdAt: string;
}

function collection() {
  return firestore().collection(COLLECTIONS.auditLog);
}

export async function createAuditEntry(input: AuditInput): Promise<void> {
  const doc: AuditDoc = {
    userId: input.userId,
    method: input.method,
    path: input.path,
    status: input.status,
    ip: input.ip,
    requestId: input.requestId,
    createdAt: new Date().toISOString(),
  };
  await collection().doc(createId()).set(doc);
}

export async function listAuditEntries(limit: number): Promise<AuditEntry[]> {
  const snapshot = await collection().orderBy('createdAt', 'desc').limit(limit).get();
  return snapshot.docs.map((doc) => {
    const data = doc.data() as AuditDoc;
    return {
      id: doc.id,
      userId: data.userId,
      method: data.method,
      path: data.path,
      status: Number(data.status),
      ip: data.ip,
      requestId: data.requestId,
      createdAt: data.createdAt,
    };
  });
}

export async function deleteExpiredAuditEntries(beforeIso: string): Promise<void> {
  const snapshot = await collection().where('createdAt', '<', beforeIso).limit(400).get();
  if (snapshot.empty) return;
  const batch = firestore().batch();
  snapshot.docs.forEach((doc) => batch.delete(doc.ref));
  await batch.commit();
}
