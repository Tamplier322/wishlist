import {
  listRefreshTokensByUser,
  revokeRefreshTokenRecord,
} from '../repositories/refresh-token.repository';
import { notFound } from '../utils/errors';
import { hashRefreshToken } from './refresh-token.service';

export interface DeviceSession {
  id: string;
  createdAt: string;
  expiresAt: string;
  current: boolean;
}

function isLive(record: { revokedAt: string | null; expiresAt: string }): boolean {
  if (record.revokedAt !== null) return false;
  return new Date(record.expiresAt).getTime() > Date.now();
}

export async function listSessions(userId: string, currentRaw?: string): Promise<DeviceSession[]> {
  const records = await listRefreshTokensByUser(userId);
  const currentHash = currentRaw ? hashRefreshToken(currentRaw) : null;
  return records.filter(isLive).map((record) => ({
    id: record.tokenHash,
    createdAt: record.createdAt,
    expiresAt: record.expiresAt,
    current: currentHash !== null && record.tokenHash === currentHash,
  }));
}

export async function revokeSession(userId: string, sessionId: string): Promise<void> {
  const records = await listRefreshTokensByUser(userId);
  const target = records.find((record) => record.tokenHash === sessionId);
  if (!target) throw notFound('Сессия не найдена');
  await revokeRefreshTokenRecord(target.tokenHash);
}

export async function revokeOtherSessions(userId: string, currentRaw?: string): Promise<number> {
  const records = await listRefreshTokensByUser(userId);
  const currentHash = currentRaw ? hashRefreshToken(currentRaw) : null;
  let revoked = 0;
  for (const record of records) {
    if (!isLive(record)) continue;
    if (currentHash !== null && record.tokenHash === currentHash) continue;
    await revokeRefreshTokenRecord(record.tokenHash);
    revoked += 1;
  }
  return revoked;
}
