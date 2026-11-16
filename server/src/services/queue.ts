import { logger } from '../config/logger';
import type { WishKind } from '../types/domain';

type JobHandler<T = unknown> = (payload: T) => Promise<void>;

interface QueueJob {
  name: string;
  payload: unknown;
  attempts: number;
}

export interface QueueStats {
  name: string;
  pending: number;
  running: number;
  processed: number;
  failed: number;
}

export interface TaskQueueOptions {
  concurrency: number;
  maxAttempts: number;
  baseDelayMs: number;
  maxDelayMs: number;
}

const DEFAULT_OPTIONS: TaskQueueOptions = {
  concurrency: 5,
  maxAttempts: 4,
  baseDelayMs: 500,
  maxDelayMs: 15_000,
};

export class TaskQueue {
  private readonly handlers = new Map<string, JobHandler>();
  private readonly queue: QueueJob[] = [];
  private readonly counters = new Map<string, { processed: number; failed: number }>();
  private running = 0;

  constructor(private readonly options: TaskQueueOptions = DEFAULT_OPTIONS) {}

  register<T>(name: string, handler: JobHandler<T>): void {
    this.handlers.set(name, handler as JobHandler);
  }

  enqueue<T>(name: string, payload: T): void {
    if (!this.handlers.has(name)) {
      logger.warn({ job: name }, 'task queue: нет обработчика для задачи');
      return;
    }
    this.queue.push({ name, payload, attempts: 0 });
    void this.process();
  }

  snapshot(): QueueStats[] {
    return [...this.handlers.keys()].map((name) => {
      const counter = this.counters.get(name) ?? { processed: 0, failed: 0 };
      return {
        name,
        pending: this.queue.filter((job) => job.name === name).length,
        running: this.running,
        processed: counter.processed,
        failed: counter.failed,
      };
    });
  }

  async drain(): Promise<void> {
    while (this.queue.length > 0 || this.running > 0) {
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
  }

  private process(): void {
    while (this.running < this.options.concurrency && this.queue.length > 0) {
      const job = this.queue.shift();
      if (!job) return;
      this.running += 1;
      void this.run(job).finally(() => {
        this.running -= 1;
        this.process();
      });
    }
  }

  private async run(job: QueueJob): Promise<void> {
    const handler = this.handlers.get(job.name);
    if (!handler) return;
    const counter = this.counters.get(job.name) ?? { processed: 0, failed: 0 };
    try {
      await handler(job.payload);
      counter.processed += 1;
      this.counters.set(job.name, counter);
    } catch (error) {
      job.attempts += 1;
      if (job.attempts < this.options.maxAttempts) {
        const delay = Math.min(
          this.options.baseDelayMs * 2 ** (job.attempts - 1),
          this.options.maxDelayMs,
        );
        setTimeout(() => {
          this.queue.push(job);
          this.process();
        }, delay);
        return;
      }
      counter.failed += 1;
      this.counters.set(job.name, counter);
      logger.error({ err: error, job: job.name }, 'task queue: задача провалена после всех попыток');
    }
  }
}

export const taskQueue = new TaskQueue();

export function registerQueueHandlers(): void {
  taskQueue.register<{
    userIds: string[];
    title: string;
    body: string;
    excludeUserId?: string;
  }>('push', async ({ userIds, title, body, excludeUserId }) => {
    const { sendPushToUsers } = await import('./push.service');
    await sendPushToUsers(userIds, { title, body }, excludeUserId);
  });

  taskQueue.register<{ itemId: string; wishlistId: string; query: string; kind: WishKind }>(
    'ai-product-search',
    async (payload) => {
      const { runAiProductSearchJob } = await import('./ai/ai-product.service');
      await runAiProductSearchJob(payload);
    },
  );
}
