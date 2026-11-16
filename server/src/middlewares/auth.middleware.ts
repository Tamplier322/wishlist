import type { NextFunction, Request, Response } from 'express';
import { forbidden, unauthorized } from '../utils/errors';
import { verifyToken } from '../utils/jwt';
import { findUserById } from '../repositories/user.repository';

function extractToken(headerValue: string | undefined): string | null {
  if (!headerValue) return null;
  const [scheme, token] = headerValue.split(' ');
  return scheme === 'Bearer' && token ? token : null;
}


export function requireAuth(req: Request, _res: Response, next: NextFunction): void {
  const token = extractToken(req.headers.authorization);
  if (!token) {
    next(unauthorized());
    return;
  }
  try {
    const payload = verifyToken(token);
    req.user = { id: payload.sub, username: payload.username };
    next();
  } catch {
    next(unauthorized('Сессия истекла, войдите заново'));
  }
}

export async function requireAdmin(
  req: Request,
  _res: Response,
  next: NextFunction,
): Promise<void> {
  const token = extractToken(req.headers.authorization);
  if (!token) {
    next(unauthorized());
    return;
  }
  try {
    const payload = verifyToken(token);
    const user = await findUserById(payload.sub);
    if (!user || user.role !== 'admin') {
      next(forbidden('Доступ только для администратора'));
      return;
    }
    req.user = { id: user.id, username: user.username };
    next();
  } catch {
    next(unauthorized('Сессия истекла, войдите заново'));
  }
}
