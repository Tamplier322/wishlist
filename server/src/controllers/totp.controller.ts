import type { Request, Response } from 'express';
import {
  beginTotpSetup,
  disableTotp,
  enableTotp,
  getTotpStatus,
} from '../services/totp.service';
import { asyncHandler, parseBody } from '../utils/controller-helpers';
import { totpCodeSchema } from '../utils/validators';

export const totpStatusHandler = asyncHandler(async (req: Request, res: Response) => {
  const status = await getTotpStatus(req.user!.id);
  res.setHeader('Cache-Control', 'no-store');
  res.json(status);
});

export const totpSetupHandler = asyncHandler(async (req: Request, res: Response) => {
  const result = await beginTotpSetup(req.user!.id, req.user!.username);
  res.setHeader('Cache-Control', 'no-store');
  res.json(result);
});

export const totpEnableHandler = asyncHandler(async (req: Request, res: Response) => {
  const body = parseBody(totpCodeSchema, req.body);
  await enableTotp(req.user!.id, body.code);
  res.json({ enabled: true });
});

export const totpDisableHandler = asyncHandler(async (req: Request, res: Response) => {
  const body = parseBody(totpCodeSchema, req.body);
  await disableTotp(req.user!.id, body.code);
  res.json({ enabled: false });
});
