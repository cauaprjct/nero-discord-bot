import { TenantId, UserId, ChannelId } from '../../types';

/**
 * Rate limit scope
 */
export type RateLimitScope = 'user' | 'channel' | 'command' | 'global';

/**
 * Rate limit configuration
 */
export interface RateLimitConfig {
  maxRequests: number;
  windowMs: number;
  scope: RateLimitScope[];
}

/**
 * Rate limit result
 */
export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  resetAt: Date;
  retryAfter?: number; // seconds until next request allowed
}

/**
 * Role-based rate limit override
 */
export interface RoleRateLimit {
  roleId: string;
  maxRequests: number;
  windowMs: number;
}

/**
 * Rate Limiter interface
 *
 * Responsibilities:
 * - Track request counts using Redis with sliding window
 * - Implement rate limits per user, channel, and command
 * - Support different rate limits per role
 * - Implement cooldown between commands
 *
 * Requirements: 18.1, 18.2, 18.3, 18.5
 */
export interface IRateLimiter {
  /**
   * Check if a request is allowed
   * @param tenantId - Tenant identifier
   * @param userId - User identifier
   * @param commandName - Command name
   * @param channelId - Channel identifier
   * @param userRoles - User's role IDs
   * @returns Rate limit result
   */
  checkLimit(
    tenantId: TenantId,
    userId: UserId,
    commandName: string,
    channelId: ChannelId,
    userRoles: string[]
  ): Promise<RateLimitResult>;

  /**
   * Record a request
   * @param tenantId - Tenant identifier
   * @param userId - User identifier
   * @param commandName - Command name
   * @param channelId - Channel identifier
   */
  recordRequest(
    tenantId: TenantId,
    userId: UserId,
    commandName: string,
    channelId: ChannelId
  ): Promise<void>;

  /**
   * Set rate limit for a command
   * @param tenantId - Tenant identifier
   * @param commandName - Command name
   * @param config - Rate limit configuration
   */
  setCommandLimit(tenantId: TenantId, commandName: string, config: RateLimitConfig): Promise<void>;

  /**
   * Set role-based rate limit override
   * @param tenantId - Tenant identifier
   * @param commandName - Command name
   * @param roleLimit - Role rate limit configuration
   */
  setRoleLimit(tenantId: TenantId, commandName: string, roleLimit: RoleRateLimit): Promise<void>;

  /**
   * Set global cooldown between commands for a user
   * @param tenantId - Tenant identifier
   * @param cooldownMs - Cooldown in milliseconds
   */
  setGlobalCooldown(tenantId: TenantId, cooldownMs: number): Promise<void>;

  /**
   * Clear rate limit data for a user
   * @param tenantId - Tenant identifier
   * @param userId - User identifier
   */
  clearUserLimits(tenantId: TenantId, userId: UserId): Promise<void>;

  /**
   * Get remaining requests for a user
   * @param tenantId - Tenant identifier
   * @param userId - User identifier
   * @param commandName - Command name
   * @returns Remaining requests
   */
  getRemaining(tenantId: TenantId, userId: UserId, commandName: string): Promise<number>;
}
