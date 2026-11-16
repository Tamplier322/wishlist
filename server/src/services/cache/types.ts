export interface CacheStore {
  readonly kind: 'memory' | 'redis-rest';

  get<T>(key: string): Promise<T | null>;

  set<T>(key: string, value: T, ttlMs: number, tags?: readonly string[]): Promise<void>;

  delete(key: string): Promise<void>;

  invalidateTag(tag: string): Promise<void>;
}
