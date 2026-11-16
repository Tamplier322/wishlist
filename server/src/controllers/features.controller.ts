import type { Request, Response } from 'express';
import { featureFlags, isFeatureEnabled } from '../config/features';
import { recommendForUser } from '../services/recommendations.service';
import { asyncHandler } from '../utils/controller-helpers';
import { notFound } from '../utils/errors';

export const featuresHandler = (_req: Request, res: Response): void => {
  res.setHeader('Cache-Control', 'public, max-age=60');
  res.json(featureFlags());
};

export const recommendationsHandler = asyncHandler(async (req: Request, res: Response) => {
  if (!isFeatureEnabled('recommendations')) {
    throw notFound('Рекомендации отключены');
  }
  const recommendations = await recommendForUser(req.user!.id);
  res.json(recommendations);
});
