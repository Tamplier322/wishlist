import type { Request, Response } from 'express';
import { exportAccount } from '../services/account.service';
import { asyncHandler } from '../utils/controller-helpers';

export const exportAccountHandler = asyncHandler(async (req: Request, res: Response) => {
  const data = await exportAccount(req.user!.id);
  res.setHeader('Content-Disposition', 'attachment; filename="wishlist-export.json"');
  res.json(data);
});
