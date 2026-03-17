import { TenantId } from '../types';
import { IModule, ModuleContext } from './interfaces/IModule';
import logger from '../utils/logger';

/**
 * Module registration info
 */
interface ModuleRegistration {
  module: IModule;
  loadedTenants: Set<TenantId>;
}

/**
 * Module Manager handles registration, loading, and lifecycle of modules
 *
 * Implements:
 * - Module registration and discovery
 * - Per-tenant module activation/deactivation
 * - Failure isolation between modules
 * - Module health monitoring
 */
export class ModuleManager {
  private modules: Map<string, ModuleRegistration> = new Map();

  /**
   * Register a module
   * @param module - Module to register
   */
  registerModule(module: IModule): void {
    if (this.modules.has(module.id)) {
      logger.warn('Module already registered', { moduleId: module.id });
      return;
    }

    this.modules.set(module.id, {
      module,
      loadedTenants: new Set(),
    });

    logger.info('Module registered', {
      moduleId: module.id,
      name: module.name,
      version: module.version,
    });
  }

  /**
   * Unregister a module
   * @param moduleId - Module identifier
   */
  unregisterModule(moduleId: string): void {
    const registration = this.modules.get(moduleId);
    if (!registration) {
      logger.warn('Module not registered', { moduleId });
      return;
    }

    if (registration.loadedTenants.size > 0) {
      logger.warn('Cannot unregister module with active tenants', {
        moduleId,
        activeTenants: registration.loadedTenants.size,
      });
      throw new Error(
        `Module ${moduleId} is still loaded for ${registration.loadedTenants.size} tenants`
      );
    }

    this.modules.delete(moduleId);
    logger.info('Module unregistered', { moduleId });
  }

  /**
   * Get a registered module
   * @param moduleId - Module identifier
   * @returns Module instance or undefined
   */
  getModule(moduleId: string): IModule | undefined {
    return this.modules.get(moduleId)?.module;
  }

  /**
   * Get all registered modules
   * @returns Array of module IDs
   */
  getRegisteredModules(): string[] {
    return Array.from(this.modules.keys());
  }

  /**
   * Load a module for a tenant with failure isolation
   * @param moduleId - Module identifier
   * @param context - Module context
   */
  async loadModuleForTenant(moduleId: string, context: ModuleContext): Promise<void> {
    const registration = this.modules.get(moduleId);
    if (!registration) {
      throw new Error(`Module not registered: ${moduleId}`);
    }

    if (registration.loadedTenants.has(context.tenantId)) {
      logger.warn('Module already loaded for tenant', {
        moduleId,
        tenantId: context.tenantId,
      });
      return;
    }

    try {
      logger.info('Loading module for tenant', {
        moduleId,
        tenantId: context.tenantId,
      });

      // Load module with timeout to prevent hanging
      await this.withTimeout(
        registration.module.onLoad(context),
        30000, // 30 second timeout
        `Module ${moduleId} load timeout`
      );

      registration.loadedTenants.add(context.tenantId);

      logger.info('Module loaded successfully for tenant', {
        moduleId,
        tenantId: context.tenantId,
      });
    } catch (error) {
      logger.error('Failed to load module for tenant', {
        moduleId,
        tenantId: context.tenantId,
        error,
      });

      // Isolate failure - don't let it propagate to other modules
      throw new Error(`Module ${moduleId} failed to load: ${(error as Error).message}`);
    }
  }

  /**
   * Unload a module for a tenant with failure isolation
   * @param moduleId - Module identifier
   * @param context - Module context
   */
  async unloadModuleForTenant(moduleId: string, context: ModuleContext): Promise<void> {
    const registration = this.modules.get(moduleId);
    if (!registration) {
      logger.warn('Module not registered', { moduleId });
      return;
    }

    if (!registration.loadedTenants.has(context.tenantId)) {
      logger.warn('Module not loaded for tenant', {
        moduleId,
        tenantId: context.tenantId,
      });
      return;
    }

    try {
      logger.info('Unloading module for tenant', {
        moduleId,
        tenantId: context.tenantId,
      });

      // Unload module with timeout
      await this.withTimeout(
        registration.module.onUnload(context),
        30000, // 30 second timeout
        `Module ${moduleId} unload timeout`
      );

      registration.loadedTenants.delete(context.tenantId);

      logger.info('Module unloaded successfully for tenant', {
        moduleId,
        tenantId: context.tenantId,
      });
    } catch (error) {
      logger.error('Failed to unload module for tenant', {
        moduleId,
        tenantId: context.tenantId,
        error,
      });

      // Remove from loaded tenants anyway to prevent stuck state
      registration.loadedTenants.delete(context.tenantId);

      // Don't throw - we want to continue unloading other modules
    }
  }

  /**
   * Check if a module is loaded for a tenant
   * @param moduleId - Module identifier
   * @param tenantId - Tenant identifier
   * @returns true if module is loaded
   */
  isModuleLoaded(moduleId: string, tenantId: TenantId): boolean {
    const registration = this.modules.get(moduleId);
    return registration?.loadedTenants.has(tenantId) ?? false;
  }

  /**
   * Get all loaded modules for a tenant
   * @param tenantId - Tenant identifier
   * @returns Array of module IDs
   */
  getLoadedModules(tenantId: TenantId): string[] {
    const loaded: string[] = [];
    for (const [moduleId, registration] of this.modules) {
      if (registration.loadedTenants.has(tenantId)) {
        loaded.push(moduleId);
      }
    }
    return loaded;
  }

  /**
   * Check health of a module for a tenant
   * @param moduleId - Module identifier
   * @param tenantId - Tenant identifier
   * @returns true if module is healthy
   */
  isModuleHealthy(moduleId: string, tenantId: TenantId): boolean {
    const registration = this.modules.get(moduleId);
    if (!registration) {
      return false;
    }

    if (!registration.loadedTenants.has(tenantId)) {
      return false;
    }

    try {
      return registration.module.isHealthy(tenantId);
    } catch (error) {
      logger.error('Module health check failed', { moduleId, tenantId, error });
      return false;
    }
  }

  /**
   * Get module statistics
   * @returns Module statistics
   */
  getStatistics(): {
    totalModules: number;
    moduleStats: Array<{
      moduleId: string;
      name: string;
      version: string;
      loadedTenants: number;
    }>;
  } {
    const moduleStats = Array.from(this.modules.entries()).map(([moduleId, registration]) => ({
      moduleId,
      name: registration.module.name,
      version: registration.module.version,
      loadedTenants: registration.loadedTenants.size,
    }));

    return {
      totalModules: this.modules.size,
      moduleStats,
    };
  }

  /**
   * Execute a promise with timeout
   */
  private async withTimeout<T>(
    promise: Promise<T>,
    timeoutMs: number,
    errorMessage: string
  ): Promise<T> {
    return Promise.race([
      promise,
      new Promise<T>((_, reject) => setTimeout(() => reject(new Error(errorMessage)), timeoutMs)),
    ]);
  }
}

export default new ModuleManager();
