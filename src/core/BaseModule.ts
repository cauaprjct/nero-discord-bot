import { TenantId } from '../types';
import { IModule, ModuleContext } from './interfaces/IModule';
import logger from '../utils/logger';

/**
 * Base module class that provides common functionality
 *
 * Modules can extend this class to inherit:
 * - Health tracking per tenant
 * - Error handling
 * - Logging
 */
export abstract class BaseModule implements IModule {
  abstract readonly id: string;
  abstract readonly name: string;
  abstract readonly version: string;

  protected healthStatus: Map<TenantId, boolean> = new Map();

  /**
   * Called when module is loaded for a tenant
   * Override this method to implement module-specific initialization
   */
  async onLoad(context: ModuleContext): Promise<void> {
    logger.info('Loading module', {
      moduleId: this.id,
      tenantId: context.tenantId,
    });

    try {
      await this.initialize(context);
      this.healthStatus.set(context.tenantId, true);
      logger.info('Module loaded successfully', {
        moduleId: this.id,
        tenantId: context.tenantId,
      });
    } catch (error) {
      this.healthStatus.set(context.tenantId, false);
      logger.error('Module initialization failed', {
        moduleId: this.id,
        tenantId: context.tenantId,
        error,
      });
      throw error;
    }
  }

  /**
   * Called when module is unloaded for a tenant
   * Override this method to implement module-specific cleanup
   */
  async onUnload(context: ModuleContext): Promise<void> {
    logger.info('Unloading module', {
      moduleId: this.id,
      tenantId: context.tenantId,
    });

    try {
      await this.cleanup(context);
      this.healthStatus.delete(context.tenantId);
      logger.info('Module unloaded successfully', {
        moduleId: this.id,
        tenantId: context.tenantId,
      });
    } catch (error) {
      logger.error('Module cleanup failed', {
        moduleId: this.id,
        tenantId: context.tenantId,
        error,
      });
      // Still remove health status
      this.healthStatus.delete(context.tenantId);
      throw error;
    }
  }

  /**
   * Check if module is healthy for a tenant
   */
  isHealthy(tenantId: TenantId): boolean {
    return this.healthStatus.get(tenantId) ?? false;
  }

  /**
   * Set health status for a tenant
   */
  protected setHealthy(tenantId: TenantId, healthy: boolean): void {
    this.healthStatus.set(tenantId, healthy);
    if (!healthy) {
      logger.warn('Module health degraded', {
        moduleId: this.id,
        tenantId,
      });
    }
  }

  /**
   * Initialize module for a tenant
   * Override this method to implement module-specific initialization logic
   */
  protected abstract initialize(context: ModuleContext): Promise<void>;

  /**
   * Cleanup module for a tenant
   * Override this method to implement module-specific cleanup logic
   */
  protected abstract cleanup(context: ModuleContext): Promise<void>;
}
