import { TenantId } from '../../types';
import { IModule } from '../../core/interfaces/IModule';
import { Command } from '../../commands/interfaces/ICommandHandler';
import { DiscordEvent } from '../../core/interfaces/IBotCore';

/**
 * Plugin information
 */
export interface PluginInfo {
  id: string;
  name: string;
  version: string;
  author: string;
  description?: string;
  dependencies?: string[];
  path: string;
  loaded: boolean;
  error?: string;
}

/**
 * Plugin context provided to plugins during lifecycle
 */
export interface PluginContext {
  tenantId: TenantId;
  config: Record<string, unknown>;
  logger: {
    info: (message: string, meta?: unknown) => void;
    warn: (message: string, meta?: unknown) => void;
    error: (message: string, meta?: unknown) => void;
  };
}

/**
 * Event handler function type
 */
export type EventHandler = (tenantId: TenantId, data: unknown) => Promise<void>;

/**
 * Plugin interface that all plugins must implement
 */
export interface IPlugin {
  /**
   * Unique plugin identifier
   */
  readonly id: string;

  /**
   * Human-readable plugin name
   */
  readonly name: string;

  /**
   * Plugin version (semver)
   */
  readonly version: string;

  /**
   * Plugin author
   */
  readonly author: string;

  /**
   * Plugin description
   */
  readonly description?: string;

  /**
   * Plugin dependencies (other plugin IDs)
   */
  readonly dependencies?: string[];

  /**
   * Called when plugin is loaded
   * @param context - Plugin context
   */
  onLoad?(context: PluginContext): Promise<void>;

  /**
   * Called when plugin is unloaded
   * @param context - Plugin context
   */
  onUnload?(context: PluginContext): Promise<void>;

  /**
   * Commands provided by this plugin
   */
  commands?: Command[];

  /**
   * Event handlers provided by this plugin
   */
  eventHandlers?: Map<DiscordEvent, EventHandler>;
}

/**
 * Plugin validation result
 */
export interface PluginValidationResult {
  valid: boolean;
  errors: string[];
}

/**
 * Plugin Manager interface
 *
 * Manages loading, validation, and execution of plugins
 */
export interface IPluginManager extends IModule {
  /**
   * Load a plugin from the specified path
   * @param tenantId - Tenant identifier
   * @param pluginPath - Path to plugin file or directory
   * @returns Plugin information
   */
  loadPlugin(tenantId: TenantId, pluginPath: string): Promise<PluginInfo>;

  /**
   * Unload a plugin
   * @param tenantId - Tenant identifier
   * @param pluginId - Plugin identifier
   */
  unloadPlugin(tenantId: TenantId, pluginId: string): Promise<void>;

  /**
   * Reload a plugin (unload and load again)
   * @param tenantId - Tenant identifier
   * @param pluginId - Plugin identifier
   */
  reloadPlugin(tenantId: TenantId, pluginId: string): Promise<void>;

  /**
   * Discover plugins in a directory
   * @param directory - Directory path to scan
   * @returns Array of plugin information
   */
  discoverPlugins(directory: string): Promise<PluginInfo[]>;

  /**
   * Execute a plugin command
   * @param tenantId - Tenant identifier
   * @param pluginId - Plugin identifier
   * @param commandName - Command name
   * @param context - Command context
   * @returns Command result
   */
  executePluginCommand(
    tenantId: TenantId,
    pluginId: string,
    commandName: string,
    context: unknown
  ): Promise<unknown>;

  /**
   * Get all loaded plugins for a tenant
   * @param tenantId - Tenant identifier
   * @returns Array of plugin information
   */
  getLoadedPlugins(tenantId: TenantId): PluginInfo[];

  /**
   * Get plugin information
   * @param tenantId - Tenant identifier
   * @param pluginId - Plugin identifier
   * @returns Plugin information or undefined
   */
  getPlugin(tenantId: TenantId, pluginId: string): PluginInfo | undefined;

  /**
   * Validate plugin structure and dependencies
   * @param plugin - Plugin to validate
   * @param tenantId - Tenant identifier
   * @returns Validation result
   */
  validatePlugin(plugin: IPlugin, tenantId: TenantId): PluginValidationResult;
}
