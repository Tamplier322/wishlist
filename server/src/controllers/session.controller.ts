import type { Request, Response } from 'express';
import {
  listSessions,
  revokeOtherSessions,
  revokeSession,
} from '../services/session.service';
import { readRefreshCookie } from '../services/auth-cookies';
import { recordAuthEvent } from '../services/auth-audit.service';
import { asyncHandler } from '../utils/controller-helpers';

export const listSessionsHandler = asyncHandler(async (req: Request, res: Response) => {
  const sessions = await listSessions(req.user!.id, readRefreshCookie(req));
  res.setHeader('Cache-Control', 'no-store');
  res.json({ sessions });
});

export const revokeSessionHandler = asyncHandler(async (req: Request, res: Response) => {
  await revokeSession(req.user!.id, String(req.params.id));
  recordAuthEvent(req, 'session_revoked', req.user!.id);
  res.status(204).end();
});

export const revokeOtherSessionsHandler = asyncHandler(async (req: Request, res: Response) => {
  const revoked = await revokeOtherSessions(req.user!.id, readRefreshCookie(req));
  recordAuthEvent(req, 'session_revoked', req.user!.id);
  res.json({ revoked });
});
