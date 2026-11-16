import type { NextFunction, Request, Response } from 'express';
import { HttpError } from '../utils/errors';
import { isProduction } from '../config/env';

interface ZodLikeError {
  issues?: unknown[];
}


export function errorMiddleware(err: unknown, req: Request, res: Response, _next: NextFunction): void {
  const requestId = req.id;

  if (err instanceof HttpError) {
    res
      .status(err.status)
      .json({ message: err.message, code: err.code, details: err.details, requestId });
    return;
  }

  const zodIssue = err as ZodLikeError;
  if (zodIssue && Array.isArray(zodIssue.issues)) {
    res
      .status(400)
      .json({ message: 'Ошибка валидации данных', code: 'VALIDATION', details: zodIssue.issues, requestId });
    return;
  }

  console.error('Unhandled error:', err);
  res.status(500).json({
    message: 'Внутренняя ошибка сервера',
    code: 'INTERNAL',
    requestId,
    error: isProduction ? undefined : String(err),
  });
}
