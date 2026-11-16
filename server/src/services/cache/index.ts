import { env } from '../../config/env';
import { MemoryCache } from './memory.cache';
import { RedisRestCache } from './redis-rest.cache';
import type { CacheStore } from './types';

const memory = new MemoryCache(2000);

export const sharedCache: CacheStore =
  env.redisRestUrl !== '' && env.redisRestToken !== ''
    ? new RedisRestCache(env.redisRestUrl, env.redisRestToken, memory)
    : memory;

export async function cached<T>(
  key: string,
  ttlMs: number,
  loader: () => Promise<T>,
  tags: readonly string[] = [],
): Promise<T> {
  const hit = await sharedCache.get<T>(key);
  if (hit !== null) return hit;
  const value = await loader();
  await sharedCache.set(key, value, ttlMs, tags);
  return value;
}

export async function invalidateCacheTag(tag: string): Promise<void> {
  await sharedCache.invalidateTag(tag);
}

export type { CacheStore };
