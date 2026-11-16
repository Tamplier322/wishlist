import type { NextFunction, Request, Response } from 'express';
import { isFeatureEnabled } from '../config/features';
import { logger } from '../config/logger';
import { createAuditEntry } from '../repositories/audit.repository';

const READ_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

function routePath(req: Request): string {
  const route = req.route as { path?: string } | undefined;
  if (route?.path) return `${req.baseUrl}${route.path}`;
  return req.originalUrl.split('?')[0] ?? req.path;
}

export function auditMiddleware(req: Request, res: Response, next: NextFunction): void {
  if (!isFeatureEnabled('auditLog') || READ_METHODS.has(req.method)) {
    next();
    return;
  }

  res.on('finish', () => {
    const rawId = req.id;
    const entry = {
      userId: req.user?.id ?? null,
      method: req.method,
      path: routePath(req),
      status: res.statusCode,
      ip: req.ip ?? null,
      requestId: typeof rawId === 'string' ? rawId : rawId != null ? String(rawId) : null,
    };
    logger.info({ audit: entry }, 'audit');
    void createAuditEntry(entry).catch(() => {
      logger.warn({ path: entry.path }, 'audit log persist failed');
    });
  });

  next();
}
