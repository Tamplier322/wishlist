import type { NextFunction, Request, Response } from 'express';
import { isFeatureEnabled } from '../config/features';

interface IdempotentEntry {
  status: number;
  body: string;
  contentType: string;
  expiresAt: number;
}

const TTL_MS = 24 * 60 * 60 * 1000;
const MAX_ENTRIES = 5000;
const store = new Map<string, IdempotentEntry>();

const MUTATING = new Set(['POST', 'PATCH', 'PUT']);

function keyOf(req: Request): string | null {
  const raw = req.headers['idempotency-key'];
  if (typeof raw !== 'string') return null;
  const value = raw.trim();
  if (value.length < 8 || value.length > 200) return null;
  const identity = req.user?.id ?? `ip:${req.ip ?? req.socket.remoteAddress ?? 'unknown'}`;
  return `${identity}:${req.method}:${req.path}:${value}`;
}

function prune(now: number): void {
  if (store.size <= MAX_ENTRIES) return;
  store.forEach((entry, key) => {
    if (entry.expiresAt <= now) store.delete(key);
  });
}

function remember(key: string, res: Response, payload: unknown): void {
  if (res.statusCode >= 500) return;
  const body = typeof payload === 'string' ? payload : JSON.stringify(payload);
  if (body === undefined) return;
  store.set(key, {
    status: res.statusCode,
    body,
    contentType: String(res.getHeader('content-type') ?? 'application/json'),
    expiresAt: Date.now() + TTL_MS,
  });
}

export function idempotencyMiddleware(req: Request, res: Response, next: NextFunction): void {
  if (!isFeatureEnabled('idempotency') || !MUTATING.has(req.method)) {
    next();
    return;
  }

  const key = keyOf(req);
  if (!key) {
    next();
    return;
  }

  const now = Date.now();
  const cached = store.get(key);
  if (cached && cached.expiresAt > now) {
    res.setHeader('Idempotent-Replay', 'true');
    res.status(cached.status).setHeader('Content-Type', cached.contentType).send(cached.body);
    return;
  }

  const originalJson = res.json.bind(res);
  const originalSend = res.send.bind(res);

  res.json = (payload: unknown) => {
    remember(key, res, payload);
    return originalJson(payload);
  };
  res.send = (payload?: unknown) => {
    if (typeof payload === 'string') remember(key, res, payload);
    return originalSend(payload as never);
  };

  prune(now);
  next();
}
