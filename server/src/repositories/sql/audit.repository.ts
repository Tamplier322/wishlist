import { execRun, getRows } from '../../config/database';
import { createId } from '../../utils/ids';
import type { AuditEntry, AuditInput } from '../../types/domain';

interface AuditRow {
  id: string;
  user_id: string | null;
  method: string;
  path: string;
  status: number;
  ip: string | null;
  request_id: string | null;
  created_at: string;
}

function toEntry(row: AuditRow): AuditEntry {
  return {
    id: row.id,
    userId: row.user_id,
    method: row.method,
    path: row.path,
    status: Number(row.status),
    ip: row.ip,
    requestId: row.request_id,
    createdAt: row.created_at,
  };
}

export async function createAuditEntry(input: AuditInput): Promise<void> {
  await execRun(
    `INSERT INTO audit_log (id, user_id, method, path, status, ip, request_id, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      createId(),
      input.userId,
      input.method,
      input.path,
      input.status,
      input.ip,
      input.requestId,
      new Date().toISOString(),
    ],
  );
}

export async function listAuditEntries(limit: number): Promise<AuditEntry[]> {
  const rows = await getRows<AuditRow>(
    `SELECT id, user_id, method, path, status, ip, request_id, created_at
     FROM audit_log ORDER BY created_at DESC LIMIT ?`,
    [limit],
  );
  return rows.map(toEntry);
}

export async function deleteExpiredAuditEntries(beforeIso: string): Promise<void> {
  await execRun('DELETE FROM audit_log WHERE created_at < ?', [beforeIso]);
}
