import { ICacheClient } from './interfaces';
import logger from '../utils/logger';

/**
 * In-memory cache that implements ICacheClient.
 * Used as a fallback when Redis is not available (no Docker needed).
 *
 * Limitations vs Redis:
 * - Data is lost on restart
 * - Not shared across processes
 * - No persistence
 *
 * This is perfectly fine for single-process bots.
 */
class MemoryCache implements ICacheClient {
  private store: Map<string, { value: string; expiresAt?: number }> = new Map();
  private sets: Map<string, Set<string>> = new Map();
  private sortedSets: Map<string, Map<string, number>> = new Map(); // key -> (member -> score)
  private cleanupInterval: ReturnType<typeof setInterval>;

  constructor() {
    this.cleanupInterval = setInterval(() => this.cleanup(), 60000);
    this.cleanupInterval.unref();
    logger.debug('In-memory cache initialized (Redis fallback)');
  }

  async connect(): Promise<void> {}

  async get(key: string): Promise<string | null> {
    const entry = this.store.get(key);
    if (!entry) return null;
    if (entry.expiresAt && Date.now() > entry.expiresAt) {
      this.store.delete(key);
      return null;
    }
    return entry.value;
  }

  async set(key: string, value: string, ttl?: number): Promise<void> {
    this.store.set(key, {
      value,
      expiresAt: ttl ? Date.now() + ttl * 1000 : undefined,
    });
  }

  async setEx(key: string, seconds: number, value: string): Promise<void> {
    this.store.set(key, {
      value,
      expiresAt: Date.now() + seconds * 1000,
    });
  }

  async del(key: string | string[]): Promise<void> {
    const keys = Array.isArray(key) ? key : [key];
    for (const k of keys) {
      this.store.delete(k);
      this.sets.delete(k);
      this.sortedSets.delete(k);
    }
  }

  async exists(key: string): Promise<boolean> {
    const entry = this.store.get(key);
    if (!entry) return false;
    if (entry.expiresAt && Date.now() > entry.expiresAt) {
      this.store.delete(key);
      return false;
    }
    return true;
  }

  async incr(key: string): Promise<number> {
    const current = parseInt((await this.get(key)) || '0', 10);
    const next = current + 1;
    const expiresAt = this.store.get(key)?.expiresAt;
    this.store.set(key, { value: String(next), expiresAt });
    return next;
  }

  async incrBy(key: string, increment: number): Promise<number> {
    const current = parseInt((await this.get(key)) || '0', 10);
    const next = current + increment;
    const expiresAt = this.store.get(key)?.expiresAt;
    this.store.set(key, { value: String(next), expiresAt });
    return next;
  }

  async expire(key: string, seconds: number): Promise<void> {
    const entry = this.store.get(key);
    if (entry) {
      entry.expiresAt = Date.now() + seconds * 1000;
    }
  }

  async keys(pattern: string): Promise<string[]> {
    const regex = new RegExp('^' + pattern.replace(/\*/g, '.*').replace(/\?/g, '.') + '$');
    const result: string[] = [];
    for (const key of this.store.keys()) {
      if (regex.test(key)) result.push(key);
    }
    return result;
  }

  // --- Set operations ---

  async sAdd(key: string, ...members: string[]): Promise<number> {
    if (!this.sets.has(key)) this.sets.set(key, new Set());
    const set = this.sets.get(key)!;
    let added = 0;
    for (const m of members) {
      if (!set.has(m)) { set.add(m); added++; }
    }
    return added;
  }

  async sRem(key: string, ...members: string[]): Promise<number> {
    const set = this.sets.get(key);
    if (!set) return 0;
    let removed = 0;
    for (const m of members) {
      if (set.delete(m)) removed++;
    }
    return removed;
  }

  async sMembers(key: string): Promise<string[]> {
    const set = this.sets.get(key);
    return set ? Array.from(set) : [];
  }

  // --- Sorted set operations ---

  async zAdd(key: string, entry: { score: number; value: string }): Promise<void> {
    if (!this.sortedSets.has(key)) this.sortedSets.set(key, new Map());
    this.sortedSets.get(key)!.set(entry.value, entry.score);
  }

  async zCount(key: string, min: number, max: number): Promise<number> {
    const ss = this.sortedSets.get(key);
    if (!ss) return 0;
    let count = 0;
    for (const score of ss.values()) {
      if (score >= min && score <= max) count++;
    }
    return count;
  }

  async zCard(key: string): Promise<number> {
    return this.sortedSets.get(key)?.size ?? 0;
  }

  async zRange(key: string, start: number, stop: number): Promise<string[]> {
    const ss = this.sortedSets.get(key);
    if (!ss) return [];
    const sorted = Array.from(ss.entries()).sort((a, b) => a[1] - b[1]);
    const end = stop < 0 ? sorted.length + stop + 1 : stop + 1;
    return sorted.slice(start, end).map(([member]) => member);
  }

  async zScore(key: string, member: string): Promise<number | null> {
    return this.sortedSets.get(key)?.get(member) ?? null;
  }

  async zRemRangeByScore(key: string, min: number, max: number): Promise<number> {
    const ss = this.sortedSets.get(key);
    if (!ss) return 0;
    let removed = 0;
    for (const [member, score] of ss) {
      if (score >= min && score <= max) {
        ss.delete(member);
        removed++;
      }
    }
    return removed;
  }

  // --- Lifecycle ---

  async healthCheck(): Promise<boolean> {
    return true;
  }

  async close(): Promise<void> {
    clearInterval(this.cleanupInterval);
    this.store.clear();
    this.sets.clear();
    this.sortedSets.clear();
    logger.info('In-memory cache closed');
  }

  private cleanup(): void {
    const now = Date.now();
    for (const [key, entry] of this.store) {
      if (entry.expiresAt && now > entry.expiresAt) {
        this.store.delete(key);
      }
    }
  }
}

export default MemoryCache;
