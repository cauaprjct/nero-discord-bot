/**
 * Cache interface shared by RedisClient and MemoryCache.
 * Extracted to its own file to avoid circular imports.
 */
export interface ICacheClient {
  connect(): Promise<void>;
  get(key: string): Promise<string | null>;
  set(key: string, value: string, ttl?: number): Promise<void>;
  setEx(key: string, seconds: number, value: string): Promise<void>;
  del(key: string | string[]): Promise<void>;
  exists(key: string): Promise<boolean>;
  incr(key: string): Promise<number>;
  incrBy(key: string, increment: number): Promise<number>;
  expire(key: string, seconds: number): Promise<void>;
  keys(pattern: string): Promise<string[]>;
  // Set operations
  sAdd(key: string, ...members: string[]): Promise<number>;
  sRem(key: string, ...members: string[]): Promise<number>;
  sMembers(key: string): Promise<string[]>;
  // Sorted set operations
  zAdd(key: string, entry: { score: number; value: string }): Promise<void>;
  zCount(key: string, min: number, max: number): Promise<number>;
  zCard(key: string): Promise<number>;
  zRange(key: string, start: number, stop: number): Promise<string[]>;
  zScore(key: string, member: string): Promise<number | null>;
  zRemRangeByScore(key: string, min: number, max: number): Promise<number>;
  // Lifecycle
  healthCheck(): Promise<boolean>;
  close(): Promise<void>;
}
