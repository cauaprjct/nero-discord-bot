import { TenantId } from '../../types';
import { IBotCore } from './IBotCore';

/**
 * Module context provided to modules during lifecycle
 */
export interface ModuleContext {
  tenantId: TenantId;
  botCore: IBotCore;
  config: Record<string, unknown>;
}

/**
 * Base interface for all bot modules
 *
 * Modules are isolated components that provide specific functionality
 * and can be enabled/disabled per tenant
 */
export interface IModule {
  /**
   * Unique module identifier
   */
  readonly id: string;

  /**
   * Human-readable module name
   */
  readonly name: string;

  /**
   * Module version
   */
  readonly version: string;

  /**
   * Called when module is loaded for a tenant
   * @param context - Module context
   */
  onLoad(context: ModuleContext): Promise<void>;

  /**
   * Called when module is unloaded for a tenant
   * @param context - Module context
   */
  onUnload(context: ModuleContext): Promise<void>;

  /**
   * Check if module is healthy
   * @param tenantId - Tenant identifier
   * @returns true if module is healthy
   */
  isHealthy(tenantId: TenantId): boolean;
}
