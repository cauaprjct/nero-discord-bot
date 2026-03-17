import { TenantConfigRepository } from '../../../src/core/repositories/TenantConfigRepository';
import { TenantConfig } from '../../../src/types';
import db from '../../../src/database/client';
import redis from '../../../src/database/redis';

// Mock dependencies
jest.mock('../../../src/database/client');
jest.mock('../../../src/database/redis');
jest.mock('../../../src/utils/logger');

describe('TenantConfigRepository', () => {
  let repository: TenantConfigRepository;
  const mockTenantId = 'test-tenant-123';

  const mockConfig: TenantConfig = {
    commandPrefix: '!',
    modules: [
      { moduleId: 'test-module', enabled: true, config: {} },
    ],
    moderation: {
      enabled: true,
      sensitivity: 'medium',
      autoActions: {
        spam: 'delete',
        toxicity: 'warn',
        nsfw: 'delete',
      },
      whitelist: [],
      blacklist: [],
      monitoredChannels: [],
    },
    ai: {
      model: 'gemini-2.5',
      personality: 'helpful',
      maxContextMessages: 10,
      temperature: 0.7,
      maxTokens: 1000,
    },
    permissions: {
      roles: {},
      hierarchy: [],
    },
    webhooks: [],
    analytics: {
      enabled: true,
      retentionDays: 30,
    },
  };

  beforeEach(() => {
    repository = new TenantConfigRepository();
    jest.clearAllMocks();
  });

  describe('get', () => {
    it('should return config from cache if available', async () => {
      const cachedConfig = JSON.stringify(mockConfig);
      (redis.get as jest.Mock).mockResolvedValue(cachedConfig);

      const result = await repository.get(mockTenantId);

      expect(result).toEqual(mockConfig);
      expect(redis.get).toHaveBeenCalledWith(`tenant_config:${mockTenantId}`);
      expect(db.query).not.toHaveBeenCalled();
    });

    it('should load from database if not in cache', async () => {
      (redis.get as jest.Mock).mockResolvedValue(null);
      (db.query as jest.Mock).mockResolvedValue([
        { key: 'commandPrefix', value: '!' },
        { key: 'modules', value: mockConfig.modules },
        { key: 'moderation', value: mockConfig.moderation },
        { key: 'ai', value: mockConfig.ai },
        { key: 'permissions', value: mockConfig.permissions },
        { key: 'webhooks', value: mockConfig.webhooks },
        { key: 'analytics', value: mockConfig.analytics },
      ]);

      const result = await repository.get(mockTenantId);

      expect(result).toEqual(mockConfig);
      expect(db.query).toHaveBeenCalled();
      expect(redis.set).toHaveBeenCalled();
    });

    it('should return null if config not found', async () => {
      (redis.get as jest.Mock).mockResolvedValue(null);
      (db.query as jest.Mock).mockResolvedValue([]);

      const result = await repository.get(mockTenantId);

      expect(result).toBeNull();
    });

    it('should handle cache errors gracefully', async () => {
      (redis.get as jest.Mock).mockRejectedValue(new Error('Redis error'));
      (db.query as jest.Mock).mockResolvedValue([
        { key: 'commandPrefix', value: '!' },
        { key: 'modules', value: mockConfig.modules },
        { key: 'moderation', value: mockConfig.moderation },
        { key: 'ai', value: mockConfig.ai },
        { key: 'permissions', value: mockConfig.permissions },
        { key: 'webhooks', value: mockConfig.webhooks },
        { key: 'analytics', value: mockConfig.analytics },
      ]);

      const result = await repository.get(mockTenantId);

      expect(result).toEqual(mockConfig);
      expect(db.query).toHaveBeenCalled();
    });
  });

  describe('set', () => {
    it('should save config to database and cache', async () => {
      const mockClient = {
        query: jest.fn().mockResolvedValue({}),
      };
      (db.transaction as jest.Mock).mockImplementation(async (callback) => {
        return callback(mockClient);
      });

      await repository.set(mockTenantId, mockConfig);

      expect(db.transaction).toHaveBeenCalled();
      expect(mockClient.query).toHaveBeenCalledWith(
        'DELETE FROM tenant_configs WHERE tenant_id = $1',
        [mockTenantId]
      );
      expect(redis.set).toHaveBeenCalled();
    });

    it('should validate config before saving', async () => {
      const invalidConfig = { ...mockConfig, commandPrefix: '' };

      await expect(repository.set(mockTenantId, invalidConfig as TenantConfig)).rejects.toThrow(
        'Invalid commandPrefix'
      );
    });

    it('should reject invalid modules config', async () => {
      const invalidConfig = { ...mockConfig, modules: 'not-an-array' as unknown };

      await expect(repository.set(mockTenantId, invalidConfig as TenantConfig)).rejects.toThrow(
        'Invalid modules'
      );
    });
  });

  describe('update', () => {
    it('should update specific config key', async () => {
      (db.query as jest.Mock).mockResolvedValue({});

      await repository.update(mockTenantId, 'commandPrefix', '?');

      expect(db.query).toHaveBeenCalledWith(
        expect.stringContaining('INSERT INTO tenant_configs'),
        [mockTenantId, 'commandPrefix', JSON.stringify('?')]
      );
      expect(redis.del).toHaveBeenCalledWith(`tenant_config:${mockTenantId}`);
    });
  });

  describe('delete', () => {
    it('should delete config from database and cache', async () => {
      (db.query as jest.Mock).mockResolvedValue({});

      await repository.delete(mockTenantId);

      expect(db.query).toHaveBeenCalledWith(
        'DELETE FROM tenant_configs WHERE tenant_id = $1',
        [mockTenantId]
      );
      expect(redis.del).toHaveBeenCalledWith(`tenant_config:${mockTenantId}`);
    });
  });

  describe('validation', () => {
    it('should reject config without commandPrefix', async () => {
      const invalidConfig = { ...mockConfig, commandPrefix: undefined as unknown as string };

      await expect(repository.set(mockTenantId, invalidConfig)).rejects.toThrow(
        'Invalid commandPrefix'
      );
    });

    it('should reject config with invalid moderation', async () => {
      const invalidConfig = { ...mockConfig, moderation: null as unknown };

      await expect(repository.set(mockTenantId, invalidConfig as TenantConfig)).rejects.toThrow(
        'Invalid moderation config'
      );
    });

    it('should reject config with invalid AI config', async () => {
      const invalidConfig = { ...mockConfig, ai: 'invalid' as unknown };

      await expect(repository.set(mockTenantId, invalidConfig as TenantConfig)).rejects.toThrow(
        'Invalid AI config'
      );
    });

    it('should reject config with invalid permissions', async () => {
      const invalidConfig = { ...mockConfig, permissions: null as unknown };

      await expect(repository.set(mockTenantId, invalidConfig as TenantConfig)).rejects.toThrow(
        'Invalid permissions config'
      );
    });

    it('should reject config with invalid webhooks', async () => {
      const invalidConfig = { ...mockConfig, webhooks: 'not-array' as unknown };

      await expect(repository.set(mockTenantId, invalidConfig as TenantConfig)).rejects.toThrow(
        'Invalid webhooks'
      );
    });

    it('should reject config with invalid analytics', async () => {
      const invalidConfig = { ...mockConfig, analytics: null as unknown };

      await expect(repository.set(mockTenantId, invalidConfig as TenantConfig)).rejects.toThrow(
        'Invalid analytics config'
      );
    });
  });
});
