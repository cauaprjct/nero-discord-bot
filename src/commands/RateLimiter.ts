import { ICacheClient } from '../database/interfaces';
import { TenantId, UserId, ChannelId } from '../types';
import {
  IRateLimiter,
  RateLimitConfig,
  RateLimitResult,
  RoleRateLimit,
} from './interfaces/IRateLimiter';
import logger from '../utils/logger';

/**
 * Rate Limiter implementation using cache with sliding window algorithm
 *
 * Implements:
 * - Sliding window rate limiting using sorted sets
 * - Multi-level rate limits (user, channel, command)
 * - Role-based rate limit overrides
 * - Global cooldown between commands
 *
 * Requirements: 18.1, 18.2, 18.3, 18.5
 */
export class RateLimiter implements IRateLimiter {
  private redis: ICacheClient;
  private commandLimits: Map<string, Map<string, RateLimitConfig>> = new Map(); // tenantId -> commandName -> config
  private roleLimits: Map<string, Map<string, RoleRateLimit[]>> = new Map(); // tenantId -> commandName -> role limits
  private globalCooldowns: Map<string, number> = new Map(); // tenantId -> cooldown ms

  // Default rate limits
  private readonly DEFAULT_USER_LIMIT = { maxRequests: 5, windowMs: 60000 }; // 5 per minute

  constructor(redis: ICacheClient) {
    this.redis = redis;
  }

  /**
   * Check if a request is allowed
   */
  async checkLimit(
    tenantId: TenantId,
    userId: UserId,
    commandName: string,
    channelId: ChannelId,
    userRoles: string[]
  ): Promise<RateLimitResult> {
    try {
      // Check global cooldown first
      const cooldownResult = await this.checkGlobalCooldown(tenantId, userId);
      if (!cooldownResult.allowed) {
        return cooldownResult;
      }

      // Get rate limit config for this command
      const config = this.getCommandConfig(tenantId, commandName);

      // Check role-based limits (highest priority)
      const roleLimit = this.getRoleLimitForUser(tenantId, commandName, userRoles);
      if (roleLimit) {
        return this.checkSlidingWindow(
          this.getUserKey(tenantId, userId, commandName),
          roleLimit.maxRequests,
          roleLimit.windowMs
        );
      }

      // Check each scope defined in config
      for (const scope of config.scope) {
        let key: string;
        const limit = config;

        switch (scope) {
          case 'user':
            key = this.getUserKey(tenantId, userId, commandName);
            break;
          case 'channel':
            key = this.getChannelKey(tenantId, channelId, commandName);
            break;
          case 'command':
            key = this.getCommandKey(tenantId, commandName);
            break;
          case 'global':
            key = this.getGlobalKey(tenantId);
            break;
          default:
            continue;
        }

        const result = await this.checkSlidingWindow(key, limit.maxRequests, limit.windowMs);
        if (!result.allowed) {
          return result;
        }
      }

      // All checks passed
      return {
        allowed: true,
        remaining: config.maxRequests - 1,
        resetAt: new Date(Date.now() + config.windowMs),
      };
    } catch (error) {
      logger.error('Rate limit check failed', { tenantId, userId, commandName, error });
      // Fail open - allow request if rate limiter fails
      return {
        allowed: true,
        remaining: 0,
        resetAt: new Date(),
      };
    }
  }

  /**
   * Record a request
   */
  async recordRequest(
    tenantId: TenantId,
    userId: UserId,
    commandName: string,
    channelId: ChannelId
  ): Promise<void> {
    try {
      const now = Date.now();
      const config = this.getCommandConfig(tenantId, commandName);

      // Record in all applicable scopes
      const keys: string[] = [];

      if (config.scope.includes('user')) {
        keys.push(this.getUserKey(tenantId, userId, commandName));
      }
      if (config.scope.includes('channel')) {
        keys.push(this.getChannelKey(tenantId, channelId, commandName));
      }
      if (config.scope.includes('command')) {
        keys.push(this.getCommandKey(tenantId, commandName));
      }
      if (config.scope.includes('global')) {
        keys.push(this.getGlobalKey(tenantId));
      }

      // Add timestamp to all keys
      for (const key of keys) {
        await this.redis.zAdd(key, { score: now, value: `${now}-${Math.random()}` });
        await this.redis.expire(key, Math.ceil(config.windowMs / 1000) + 1);
      }

      // Record global cooldown
      const cooldown = this.globalCooldowns.get(tenantId);
      if (cooldown) {
        const cooldownKey = this.getCooldownKey(tenantId, userId);
        await this.redis.setEx(cooldownKey, Math.ceil(cooldown / 1000), now.toString());
      }
    } catch (error) {
      logger.error('Failed to record request', { tenantId, userId, commandName, error });
      // Don't throw - recording failure shouldn't block command execution
    }
  }

  /**
   * Set rate limit for a command
   */
  async setCommandLimit(
    tenantId: TenantId,
    commandName: string,
    config: RateLimitConfig
  ): Promise<void> {
    if (!this.commandLimits.has(tenantId)) {
      this.commandLimits.set(tenantId, new Map());
    }
    this.commandLimits.get(tenantId)!.set(commandName, config);
    logger.info('Command rate limit set', { tenantId, commandName, config });
  }

  /**
   * Set role-based rate limit override
   */
  async setRoleLimit(
    tenantId: TenantId,
    commandName: string,
    roleLimit: RoleRateLimit
  ): Promise<void> {
    if (!this.roleLimits.has(tenantId)) {
      this.roleLimits.set(tenantId, new Map());
    }
    if (!this.roleLimits.get(tenantId)!.has(commandName)) {
      this.roleLimits.get(tenantId)!.set(commandName, []);
    }
    this.roleLimits.get(tenantId)!.get(commandName)!.push(roleLimit);
    logger.info('Role rate limit set', { tenantId, commandName, roleLimit });
  }

  /**
   * Set global cooldown between commands
   */
  async setGlobalCooldown(tenantId: TenantId, cooldownMs: number): Promise<void> {
    this.globalCooldowns.set(tenantId, cooldownMs);
    logger.info('Global cooldown set', { tenantId, cooldownMs });
  }

  /**
   * Clear rate limit data for a user
   */
  async clearUserLimits(tenantId: TenantId, userId: UserId): Promise<void> {
    try {
      const pattern = `ratelimit:${tenantId}:user:${userId}:*`;
      const keys = await this.redis.keys(pattern);
      if (keys.length > 0) {
        await this.redis.del(keys);
      }
      logger.info('User rate limits cleared', { tenantId, userId });
    } catch (error) {
      logger.error('Failed to clear user limits', { tenantId, userId, error });
      throw error;
    }
  }

  /**
   * Get remaining requests for a user
   */
  async getRemaining(tenantId: TenantId, userId: UserId, commandName: string): Promise<number> {
    try {
      const config = this.getCommandConfig(tenantId, commandName);
      const key = this.getUserKey(tenantId, userId, commandName);
      const now = Date.now();
      const windowStart = now - config.windowMs;

      const count = await this.redis.zCount(key, windowStart, now);
      return Math.max(0, config.maxRequests - count);
    } catch (error) {
      logger.error('Failed to get remaining requests', { tenantId, userId, commandName, error });
      return 0;
    }
  }

  /**
   * Check sliding window rate limit
   */
  private async checkSlidingWindow(
    key: string,
    maxRequests: number,
    windowMs: number
  ): Promise<RateLimitResult> {
    const now = Date.now();
    const windowStart = now - windowMs;

    // Remove old entries and count current requests
    await this.redis.zRemRangeByScore(key, 0, windowStart);
    const count = await this.redis.zCard(key);

    const allowed = count < maxRequests;
    const remaining = Math.max(0, maxRequests - count);

    // Calculate reset time (when oldest entry expires)
    let resetAt = new Date(now + windowMs);
    if (count > 0) {
      const oldest = await this.redis.zRange(key, 0, 0);
      if (oldest.length > 0) {
        const oldestScore = await this.redis.zScore(key, oldest[0]);
        if (oldestScore) {
          resetAt = new Date(oldestScore + windowMs);
        }
      }
    }

    const result: RateLimitResult = {
      allowed,
      remaining,
      resetAt,
    };

    if (!allowed) {
      result.retryAfter = Math.ceil((resetAt.getTime() - now) / 1000);
    }

    return result;
  }

  /**
   * Check global cooldown
   */
  private async checkGlobalCooldown(tenantId: TenantId, userId: UserId): Promise<RateLimitResult> {
    const cooldown = this.globalCooldowns.get(tenantId);
    if (!cooldown) {
      return { allowed: true, remaining: 0, resetAt: new Date() };
    }

    const key = this.getCooldownKey(tenantId, userId);
    const lastRequest = await this.redis.get(key);

    if (!lastRequest) {
      return { allowed: true, remaining: 0, resetAt: new Date() };
    }

    const lastRequestTime = parseInt(lastRequest);
    const now = Date.now();
    const timeSinceLastRequest = now - lastRequestTime;

    if (timeSinceLastRequest < cooldown) {
      const retryAfter = Math.ceil((cooldown - timeSinceLastRequest) / 1000);
      return {
        allowed: false,
        remaining: 0,
        resetAt: new Date(lastRequestTime + cooldown),
        retryAfter,
      };
    }

    return { allowed: true, remaining: 0, resetAt: new Date() };
  }

  /**
   * Get command configuration
   */
  private getCommandConfig(tenantId: TenantId, commandName: string): RateLimitConfig {
    const tenantLimits = this.commandLimits.get(tenantId);
    if (tenantLimits?.has(commandName)) {
      return tenantLimits.get(commandName)!;
    }

    // Return default config
    return {
      maxRequests: this.DEFAULT_USER_LIMIT.maxRequests,
      windowMs: this.DEFAULT_USER_LIMIT.windowMs,
      scope: ['user', 'channel'],
    };
  }

  /**
   * Get role limit for user (returns highest limit)
   */
  private getRoleLimitForUser(
    tenantId: TenantId,
    commandName: string,
    userRoles: string[]
  ): RoleRateLimit | null {
    const tenantRoleLimits = this.roleLimits.get(tenantId);
    if (!tenantRoleLimits) {
      return null;
    }

    const commandRoleLimits = tenantRoleLimits.get(commandName);
    if (!commandRoleLimits) {
      return null;
    }

    // Find the most permissive limit for user's roles
    let bestLimit: RoleRateLimit | null = null;
    for (const roleLimit of commandRoleLimits) {
      if (userRoles.includes(roleLimit.roleId)) {
        if (!bestLimit || roleLimit.maxRequests > bestLimit.maxRequests) {
          bestLimit = roleLimit;
        }
      }
    }

    return bestLimit;
  }

  /**
   * Generate Redis keys
   */
  private getUserKey(tenantId: TenantId, userId: UserId, commandName: string): string {
    return `ratelimit:${tenantId}:user:${userId}:${commandName}`;
  }

  private getChannelKey(tenantId: TenantId, channelId: ChannelId, commandName: string): string {
    return `ratelimit:${tenantId}:channel:${channelId}:${commandName}`;
  }

  private getCommandKey(tenantId: TenantId, commandName: string): string {
    return `ratelimit:${tenantId}:command:${commandName}`;
  }

  private getGlobalKey(tenantId: TenantId): string {
    return `ratelimit:${tenantId}:global`;
  }

  private getCooldownKey(tenantId: TenantId, userId: UserId): string {
    return `cooldown:${tenantId}:${userId}`;
  }
}
