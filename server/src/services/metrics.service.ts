import { env } from '../config/env';
import { logger } from '../config/logger';
import {
  aggregateOverview,
  aggregateUserMetrics,
  deleteMetricsBefore,
  findDailyMetrics,
  insertMetricEvent,
  listUserIds,
  upsertDailyMetrics,
} from '../repositories/metrics.repository';
import type {
  DailyMetricsRow,
  MetricEventInput,
  MetricsOverview,
  UserMetrics,
} from '../types/domain';

function dayKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function recordMetricEvent(input: MetricEventInput): void {
  void insertMetricEvent(input).catch((error) => {
    logger.warn({ err: error, kind: input.kind }, 'Не удалось записать событие метрик');
  });
}

export async function getUserMetrics(userId: string): Promise<UserMetrics> {
  return aggregateUserMetrics(userId);
}

export async function getMetricsOverview(): Promise<MetricsOverview> {
  return aggregateOverview();
}

export async function getUserMetricsHistory(
  userId: string,
  days = 90,
): Promise<DailyMetricsRow[]> {
  const span = Math.min(Math.max(days, 1), 730);
  const to = dayKey(new Date());
  const from = dayKey(new Date(Date.now() - span * 24 * 60 * 60 * 1000));
  return findDailyMetrics(userId, from, to);
}

export async function runMetricsSnapshot(): Promise<number> {
  const day = dayKey(new Date());
  const userIds = await listUserIds();
  let stored = 0;
  for (const userId of userIds) {
    try {
      const metrics = await aggregateUserMetrics(userId);
      await upsertDailyMetrics(userId, day, metrics);
      stored += 1;
    } catch (error) {
      logger.warn({ err: error, userId }, 'Не удалось сохранить снапшот метрик пользователя');
    }
  }
  return stored;
}

export async function cleanupMetrics(): Promise<void> {
  const retentionDays = Math.max(env.metrics.retentionDays, 1);
  const cutoff = new Date(Date.now() - retentionDays * 24 * 60 * 60 * 1000);
  await deleteMetricsBefore(dayKey(cutoff), cutoff.toISOString());
}

export function startMetricsJobs(): void {
  const run = (): void => {
    void runMetricsSnapshot().catch((error) =>
      logger.warn({ err: error }, 'Метрики: не удалось сохранить снапшот'),
    );
    void cleanupMetrics().catch((error) =>
      logger.warn({ err: error }, 'Метрики: не удалось выполнить очистку'),
    );
  };

  run();
  const timer = setInterval(run, env.metrics.snapshotIntervalMs);
  timer.unref();
}
