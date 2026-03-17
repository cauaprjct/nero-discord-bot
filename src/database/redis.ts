import { createClient, RedisClientType } from 'redis';
import config from '../config';
import logger from '../utils/logger';
import MemoryCache from './memory-cache';
import { ICacheClient } from './interfaces';

// Re-export for convenience
export type { ICacheClient } from './interfaces';

class RedisClient implements ICacheClient {
  private client: RedisClientType;
  private isConnected: boolean = false;

  constructor() {
    this.client = createClient({
      socket: {
        host: config.redis.host,
        port: config.redis.port,
      },
      password: config.redis.password,
    });

    this.client.on('error', (err) => {
      logger.error('Redis client error', { error: err });
    });

    this.client.on('connect', () => {
      logger.info('Redis client connected');
      this.isConnected = true;
    });

    this.client.on('disconnect', () => {
      logger.warn('Redis client disconnected');
      this.isConnected = false;
    });
  }

  async connect(): Promise<void> {
    if (!this.isConnected) {
      await this.client.connect();
    }
  }

  async get(key: string): Promise<string | null> {
    return this.client.get(key);
  }

  async set(key: string, value: string, ttl?: number): Promise<void> {
    if (ttl) {
      await this.client.setEx(key, ttl, value);
    } else {
      await this.client.set(key, value);
    }
  }

  async setEx(key: string, seconds: number, value: string): Promise<void> {
    await this.client.setEx(key, seconds, value);
  }

  async del(key: string | string[]): Promise<void> {
    await this.client.del(key);
  }

  async exists(key: string): Promise<boolean> {
    const result = await this.client.exists(key);
    return result === 1;
  }

  async incr(key: string): Promise<number> {
    return this.client.incr(key);
  }

  async incrBy(key: string, increment: number): Promise<number> {
    return this.client.incrBy(key, increment);
  }

  async expire(key: string, seconds: number): Promise<void> {
    await this.client.expire(key, seconds);
  }

  async keys(pattern: string): Promise<string[]> {
    return this.client.keys(pattern);
  }

  async sAdd(key: string, ...members: string[]): Promise<number> {
    return this.client.sAdd(key, members);
  }

  async sRem(key: string, ...members: string[]): Promise<number> {
    return this.client.sRem(key, members);
  }

  async sMembers(key: string): Promise<string[]> {
    return this.client.sMembers(key);
  }

  async zAdd(key: string, entry: { score: number; value: string }): Promise<void> {
    await this.client.zAdd(key, { score: entry.score, value: entry.value });
  }

  async zCount(key: string, min: number, max: number): Promise<number> {
    return this.client.zCount(key, min, max);
  }

  async zCard(key: string): Promise<number> {
    return this.client.zCard(key);
  }

  async zRange(key: string, start: number, stop: number): Promise<string[]> {
    return this.client.zRange(key, start, stop);
  }

  async zScore(key: string, member: string): Promise<number | null> {
    return this.client.zScore(key, member);
  }

  async zRemRangeByScore(key: string, min: number, max: number): Promise<number> {
    return this.client.zRemRangeByScore(key, min, max);
  }

  async healthCheck(): Promise<boolean> {
    try {
      await this.client.ping();
      return true;
    } catch (error) {
      logger.error('Redis health check failed', { error });
      return false;
    }
  }

  async close(): Promise<void> {
    await this.client.quit();
    logger.info('Redis client closed');
  }
}

/**
 * Create the appropriate cache client based on config.
 * If REDIS_ENABLED=false, uses in-memory cache (no Docker/Redis needed).
 * Otherwise uses real Redis.
 */
function createCacheClient(): ICacheClient {
  if (!config.redis.enabled) {
    logger.debug('Redis disabled - using in-memory cache');
    return new MemoryCache();
  }
  return new RedisClient();
}

const cacheClient: ICacheClient = createCacheClient();

export default cacheClient;
