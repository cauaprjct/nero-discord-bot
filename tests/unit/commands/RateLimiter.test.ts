import { RateLimiter } from '../../../src/commands/RateLimiter';
import { RateLimitConfig } from '../../../src/commands/interfaces/IRateLimiter';

// Mock Redis
const mockRedis = {
  zAdd: jest.fn(),
  expire: jest.fn(),
  zRemRangeByScore: jest.fn(),
  zCard: jest.fn(),
  zRange: jest.fn(),
  zScore: jest.fn(),
  zCount: jest.fn(),
  get: jest.fn(),
  setEx: jest.fn(),
  del: jest.fn(),
  keys: jest.fn(),
};

describe('RateLimiter', () => {
  let rateLimiter: RateLimiter;
  const tenantId = 'test-tenant';
  const userId = 'user123';
  const commandName = 'test';
  const channelId = 'channel123';

  beforeEach(() => {
    jest.clearAllMocks();
    rateLimiter = new RateLimiter(mockRedis as any);
  });

  describe('Rate Limit Checking', () => {
    it('should allow request when under limit', async () => {
      mockRedis.get.mockResolvedValue(null); // No cooldown
      mockRedis.zRemRangeByScore.mockResolvedValue(0);
      mockRedis.zCard.mockResolvedValue(2); // 2 requests in window
      mockRedis.zRange.mockResolvedValue([]);

      const result = await rateLimiter.checkLimit(
        tenantId,
        userId,
        commandName,
        channelId,
        []
      );

      expect(result.allowed).toBe(true);
      expect(result.remaining).toBeGreaterThanOrEqual(0);
    });

    it('should block request when at limit', async () => {
      mockRedis.get.mockResolvedValue(null);
      mockRedis.zRemRangeByScore.mockResolvedValue(0);
      mockRedis.zCard.mockResolvedValue(5); // At default limit of 5
      mockRedis.zRange.mockResolvedValue(['entry1']);
      mockRedis.zScore.mockResolvedValue(Date.now() - 30000);

      const result = await rateLimiter.checkLimit(
        tenantId,
        userId,
        commandName,
        channelId,
        []
      );

      expect(result.allowed).toBe(false);
      expect(result.retryAfter).toBeDefined();
    });

    it('should respect role-based rate limits', async () => {
      const roleId = 'admin-role';
      const roleLimit = {
        roleId,
        maxRequests: 100,
        windowMs: 60000,
      };

      await rateLimiter.setRoleLimit(tenantId, commandName, roleLimit);

      mockRedis.get.mockResolvedValue(null);
      mockRedis.zRemRangeByScore.mockResolvedValue(0);
      mockRedis.zCard.mockResolvedValue(50); // 50 requests
      mockRedis.zRange.mockResolvedValue([]);

      const result = await rateLimiter.checkLimit(
        tenantId,
        userId,
        commandName,
        channelId,
        [roleId]
      );

      expect(result.allowed).toBe(true);
    });

    it('should enforce global cooldown', async () => {
      const cooldownMs = 5000;
      await rateLimiter.setGlobalCooldown(tenantId, cooldownMs);

      const now = Date.now();
      mockRedis.get.mockResolvedValue((now - 1000).toString()); // Last request 1 second ago

      const result = await rateLimiter.checkLimit(
        tenantId,
        userId,
        commandName,
        channelId,
        []
      );

      expect(result.allowed).toBe(false);
      expect(result.retryAfter).toBeGreaterThan(0);
    });

    it('should allow request after cooldown expires', async () => {
      const cooldownMs = 5000;
      await rateLimiter.setGlobalCooldown(tenantId, cooldownMs);

      const now = Date.now();
      mockRedis.get.mockResolvedValue((now - 6000).toString()); // Last request 6 seconds ago
      mockRedis.zRemRangeByScore.mockResolvedValue(0);
      mockRedis.zCard.mockResolvedValue(0);
      mockRedis.zRange.mockResolvedValue([]);

      const result = await rateLimiter.checkLimit(
        tenantId,
        userId,
        commandName,
        channelId,
        []
      );

      expect(result.allowed).toBe(true);
    });
  });

  describe('Request Recording', () => {
    it('should record request in Redis', async () => {
      mockRedis.zAdd.mockResolvedValue(1);
      mockRedis.expire.mockResolvedValue(true);

      await rateLimiter.recordRequest(tenantId, userId, commandName, channelId);

      expect(mockRedis.zAdd).toHaveBeenCalled();
      expect(mockRedis.expire).toHaveBeenCalled();
    });

    it('should record cooldown timestamp', async () => {
      const cooldownMs = 5000;
      await rateLimiter.setGlobalCooldown(tenantId, cooldownMs);

      mockRedis.zAdd.mockResolvedValue(1);
      mockRedis.expire.mockResolvedValue(true);
      mockRedis.setEx.mockResolvedValue('OK');

      await rateLimiter.recordRequest(tenantId, userId, commandName, channelId);

      expect(mockRedis.setEx).toHaveBeenCalled();
    });
  });

  describe('Configuration', () => {
    it('should set command-specific rate limit', async () => {
      const config: RateLimitConfig = {
        maxRequests: 10,
        windowMs: 60000,
        scope: ['user', 'channel'],
      };

      await expect(
        rateLimiter.setCommandLimit(tenantId, commandName, config)
      ).resolves.not.toThrow();
    });

    it('should set role-based rate limit', async () => {
      const roleLimit = {
        roleId: 'admin',
        maxRequests: 100,
        windowMs: 60000,
      };

      await expect(
        rateLimiter.setRoleLimit(tenantId, commandName, roleLimit)
      ).resolves.not.toThrow();
    });

    it('should set global cooldown', async () => {
      await expect(
        rateLimiter.setGlobalCooldown(tenantId, 5000)
      ).resolves.not.toThrow();
    });
  });

  describe('User Limit Management', () => {
    it('should clear user limits', async () => {
      mockRedis.keys.mockResolvedValue(['key1', 'key2']);
      mockRedis.del.mockResolvedValue(2);

      await rateLimiter.clearUserLimits(tenantId, userId);

      expect(mockRedis.keys).toHaveBeenCalled();
      expect(mockRedis.del).toHaveBeenCalledWith(['key1', 'key2']);
    });

    it('should get remaining requests', async () => {
      mockRedis.zCount.mockResolvedValue(3);

      const remaining = await rateLimiter.getRemaining(tenantId, userId, commandName);

      expect(remaining).toBeGreaterThanOrEqual(0);
      expect(mockRedis.zCount).toHaveBeenCalled();
    });
  });

  describe('Error Handling', () => {
    it('should fail open on Redis error', async () => {
      mockRedis.get.mockRejectedValue(new Error('Redis connection error'));

      const result = await rateLimiter.checkLimit(
        tenantId,
        userId,
        commandName,
        channelId,
        []
      );

      // Should allow request when rate limiter fails
      expect(result.allowed).toBe(true);
    });

    it('should not throw on record failure', async () => {
      mockRedis.zAdd.mockRejectedValue(new Error('Redis error'));

      await expect(
        rateLimiter.recordRequest(tenantId, userId, commandName, channelId)
      ).resolves.not.toThrow();
    });
  });
});
