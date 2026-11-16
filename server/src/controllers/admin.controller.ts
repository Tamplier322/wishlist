import type { Request, Response } from 'express';
import {
  deleteUserAdmin,
  deleteWishlistAdmin,
  getStats,
  getUserDetail,
  listAuthEventsAdmin,
  listUsersAdmin,
  listWishlistsAdmin,
  revokeUserSessions,
  updateUserAdmin,
  type PageInput,
} from '../services/admin.service';
import {
  getMetricsOverview,
  getUserMetrics,
  getUserMetricsHistory,
  runMetricsSnapshot,
} from '../services/metrics.service';
import { asyncHandler, parseBody } from '../utils/controller-helpers';
import { badRequest } from '../utils/errors';
import { adminUserPatchSchema } from '../utils/validators';

function readPage(req: Request): PageInput {
  const page = Number(req.query.page);
  const pageSize = Number(req.query.pageSize);
  const search = typeof req.query.search === 'string' ? req.query.search : undefined;
  return {
    page: Number.isFinite(page) && page > 0 ? Math.floor(page) : 1,
    pageSize: Number.isFinite(pageSize) && pageSize > 0 ? Math.floor(pageSize) : 20,
    search,
  };
}

export const adminStatsHandler = asyncHandler(async (_req: Request, res: Response) => {
  res.json(await getStats());
});

export const adminListUsersHandler = asyncHandler(async (req: Request, res: Response) => {
  res.json(await listUsersAdmin(readPage(req)));
});

export const adminGetUserHandler = asyncHandler(async (req: Request, res: Response) => {
  res.json(await getUserDetail(req.params.id));
});

export const adminUpdateUserHandler = asyncHandler(async (req: Request, res: Response) => {
  const body = parseBody(adminUserPatchSchema, req.body ?? {});
  if (req.params.id === req.user!.id) {
    if (body.role === 'user') throw badRequest('Нельзя снять с себя права администратора');
    if (body.isBlocked === true) throw badRequest('Нельзя заблокировать самого себя');
  }
  await updateUserAdmin(req.params.id, body);
  res.json((await getUserDetail(req.params.id)).user);
});

export const adminDeleteUserHandler = asyncHandler(async (req: Request, res: Response) => {
  if (req.params.id === req.user!.id) {
    throw badRequest('Нельзя удалить собственный аккаунт через админ-панель');
  }
  await deleteUserAdmin(req.params.id);
  res.status(204).end();
});

export const adminRevokeUserHandler = asyncHandler(async (req: Request, res: Response) => {
  await revokeUserSessions(req.params.id);
  res.json({ ok: true });
});

export const adminListWishlistsHandler = asyncHandler(async (req: Request, res: Response) => {
  res.json(await listWishlistsAdmin(readPage(req)));
});

export const adminDeleteWishlistHandler = asyncHandler(async (req: Request, res: Response) => {
  await deleteWishlistAdmin(req.params.id);
  res.status(204).end();
});

export const adminListEventsHandler = asyncHandler(async (req: Request, res: Response) => {
  res.json(await listAuthEventsAdmin(readPage(req)));
});

export const adminMetricsOverviewHandler = asyncHandler(async (_req: Request, res: Response) => {
  res.json(await getMetricsOverview());
});

export const adminUserMetricsHandler = asyncHandler(async (req: Request, res: Response) => {
  res.json(await getUserMetrics(req.params.id));
});

export const adminUserMetricsHistoryHandler = asyncHandler(async (req: Request, res: Response) => {
  const days = Number(req.query.days);
  res.json({ items: await getUserMetricsHistory(req.params.id, Number.isFinite(days) ? days : 90) });
});

export const adminMetricsSnapshotHandler = asyncHandler(async (_req: Request, res: Response) => {
  res.json({ stored: await runMetricsSnapshot() });
});
