import { execRun, getRow } from '../../config/database';

export interface TotpRecord {
  userId: string;
  secret: string;
  enabled: boolean;
  createdAt: string;
}

interface TotpRow {
  user_id: string;
  secret: string;
  enabled: number;
  created_at: string;
}

function toRecord(row: TotpRow): TotpRecord {
  return {
    userId: row.user_id,
    secret: row.secret,
    enabled: row.enabled !== 0,
    createdAt: row.created_at,
  };
}

export async function getTotp(userId: string): Promise<TotpRecord | null> {
  const row = await getRow<TotpRow>(
    `SELECT user_id, secret, enabled, created_at FROM user_totp WHERE user_id = ?`,
    [userId],
  );
  return row ? toRecord(row) : null;
}

export async function upsertTotp(userId: string, secret: string, enabled: boolean): Promise<void> {
  await execRun(
    `INSERT INTO user_totp (user_id, secret, enabled, created_at)
     VALUES (?, ?, ?, ?)
     ON CONFLICT(user_id) DO UPDATE SET secret = excluded.secret, enabled = excluded.enabled`,
    [userId, secret, enabled ? 1 : 0, new Date().toISOString()],
  );
}

export async function setTotpEnabled(userId: string, enabled: boolean): Promise<void> {
  await execRun(`UPDATE user_totp SET enabled = ? WHERE user_id = ?`, [enabled ? 1 : 0, userId]);
}

export async function deleteTotp(userId: string): Promise<void> {
  await execRun(`DELETE FROM user_totp WHERE user_id = ?`, [userId]);
}
