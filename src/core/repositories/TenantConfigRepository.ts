import { TenantId, TenantConfig } from '../../types';
import db from '../../database/client';
import redis from '../../database/redis';
import logger from '../../utils/logger';

/**
 * Repository for managing tenant configurations
 *
 * Implements:
 * - CRUD operations for tenant configs
 * - Redis caching for performance
 * - Configuration validation
 */
export class TenantConfigRepository {
  private readonly CACHE_PREFIX = 'tenant_config:';
  private readonly CACHE_TTL = 3600; // 1 hour

  /**
   * Get configuration for a tenant
   * @param tenantId - Tenant identifier
   * @returns Tenant configuration or null if not found
   */
  async get(tenantId: TenantId): Promise<TenantConfig | null> {
    try {
      // Try cache first
      const cached = await this.getFromCache(tenantId);
      if (cached) {
        logger.debug('Tenant config loaded from cache', { tenantId });
        return cached;
      }

      // Load from database
      const rows = await db.query<{ key: string; value: unknown }>(
        'SELECT key, value FROM tenant_configs WHERE tenant_id = $1',
        [tenantId]
      );

      if (rows.length === 0) {
        return null;
      }

      // Reconstruct config object
      const config = this.reconstructConfig(rows);

      // Validate config
      this.validateConfig(config);

      // Cache it
      await this.setCache(tenantId, config);

      logger.debug('Tenant config loaded from database', { tenantId });
      return config;
    } catch (error) {
      logger.error('Failed to get tenant config', { tenantId, error });
      throw error;
    }
  }

  /**
   * Create or update tenant configuration
   * @param tenantId - Tenant identifier
   * @param config - Tenant configuration
   */
  async set(tenantId: TenantId, config: TenantConfig): Promise<void> {
    try {
      // Validate config
      this.validateConfig(config);

      // Flatten config for storage
      const entries = this.flattenConfig(config);

      // Use transaction to ensure atomicity
      await db.transaction(async (client) => {
        // Delete existing config
        await client.query('DELETE FROM tenant_configs WHERE tenant_id = $1', [tenantId]);

        // Insert new config
        for (const [key, value] of entries) {
          await client.query(
            'INSERT INTO tenant_configs (tenant_id, key, value, updated_at) VALUES ($1, $2, $3, NOW())',
            [tenantId, key, JSON.stringify(value)]
          );
        }
      });

      // Update cache
      await this.setCache(tenantId, config);

      logger.info('Tenant config saved', { tenantId });
    } catch (error) {
      logger.error('Failed to set tenant config', { tenantId, error });
      throw error;
    }
  }

  /**
   * Update specific configuration key
   * @param tenantId - Tenant identifier
   * @param key - Configuration key
   * @param value - Configuration value
   */
  async update(tenantId: TenantId, key: string, value: unknown): Promise<void> {
    try {
      await db.query(
        `INSERT INTO tenant_configs (tenant_id, key, value, updated_at)
         VALUES ($1, $2, $3, NOW())
         ON CONFLICT (tenant_id, key)
         DO UPDATE SET value = $3, updated_at = NOW()`,
        [tenantId, key, JSON.stringify(value)]
      );

      // Invalidate cache
      await this.invalidateCache(tenantId);

      logger.info('Tenant config key updated', { tenantId, key });
    } catch (error) {
      logger.error('Failed to update tenant config key', { tenantId, key, error });
      throw error;
    }
  }

  /**
   * Delete tenant configuration
   * @param tenantId - Tenant identifier
   */
  async delete(tenantId: TenantId): Promise<void> {
    try {
      await db.query('DELETE FROM tenant_configs WHERE tenant_id = $1', [tenantId]);

      // Invalidate cache
      await this.invalidateCache(tenantId);

      logger.info('Tenant config deleted', { tenantId });
    } catch (error) {
      logger.error('Failed to delete tenant config', { tenantId, error });
      throw error;
    }
  }

  /**
   * Validate tenant configuration
   * @param config - Configuration to validate
   * @throws Error if configuration is invalid
   */
  private validateConfig(config: TenantConfig): void {
    if (!config.commandPrefix || typeof config.commandPrefix !== 'string') {
      throw new Error('Invalid commandPrefix: must be a non-empty string');
    }

    if (!Array.isArray(config.modules)) {
      throw new Error('Invalid modules: must be an array');
    }

    if (!config.moderation || typeof config.moderation !== 'object') {
      throw new Error('Invalid moderation config: must be an object');
    }

    if (!config.ai || typeof config.ai !== 'object') {
      throw new Error('Invalid AI config: must be an object');
    }

    if (!config.permissions || typeof config.permissions !== 'object') {
      throw new Error('Invalid permissions config: must be an object');
    }

    if (!Array.isArray(config.webhooks)) {
      throw new Error('Invalid webhooks: must be an array');
    }

    if (!config.analytics || typeof config.analytics !== 'object') {
      throw new Error('Invalid analytics config: must be an object');
    }
  }

  /**
   * Flatten configuration object for storage
   */
  private flattenConfig(config: TenantConfig): Map<string, unknown> {
    const entries = new Map<string, unknown>();
    entries.set('commandPrefix', config.commandPrefix);
    entries.set('modules', config.modules);
    entries.set('moderation', config.moderation);
    entries.set('ai', config.ai);
    entries.set('permissions', config.permissions);
    entries.set('webhooks', config.webhooks);
    entries.set('analytics', config.analytics);
    return entries;
  }

  /**
   * Reconstruct configuration from database rows
   */
  private reconstructConfig(rows: Array<{ key: string; value: unknown }>): TenantConfig {
    const configMap = new Map<string, unknown>();
    for (const row of rows) {
      configMap.set(row.key, row.value);
    }

    return {
      commandPrefix: configMap.get('commandPrefix') as string,
      modules: configMap.get('modules') as TenantConfig['modules'],
      moderation: configMap.get('moderation') as TenantConfig['moderation'],
      ai: configMap.get('ai') as TenantConfig['ai'],
      permissions: configMap.get('permissions') as TenantConfig['permissions'],
      webhooks: configMap.get('webhooks') as TenantConfig['webhooks'],
      analytics: configMap.get('analytics') as TenantConfig['analytics'],
    };
  }

  /**
   * Get configuration from Redis cache
   */
  private async getFromCache(tenantId: TenantId): Promise<TenantConfig | null> {
    try {
      const key = this.CACHE_PREFIX + tenantId;
      const cached = await redis.get(key);
      if (cached) {
        return JSON.parse(cached) as TenantConfig;
      }
      return null;
    } catch (error) {
      logger.warn('Failed to get config from cache', { tenantId, error });
      return null;
    }
  }

  /**
   * Set configuration in Redis cache
   */
  private async setCache(tenantId: TenantId, config: TenantConfig): Promise<void> {
    try {
      const key = this.CACHE_PREFIX + tenantId;
      await redis.set(key, JSON.stringify(config), this.CACHE_TTL);
    } catch (error) {
      logger.warn('Failed to set config in cache', { tenantId, error });
    }
  }

  /**
   * Invalidate cache for a tenant
   */
  private async invalidateCache(tenantId: TenantId): Promise<void> {
    try {
      const key = this.CACHE_PREFIX + tenantId;
      await redis.del(key);
    } catch (error) {
      logger.warn('Failed to invalidate config cache', { tenantId, error });
    }
  }
}

export default new TenantConfigRepository();
