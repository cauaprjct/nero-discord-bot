import * as fs from 'fs/promises';
import * as path from 'path';
import { TenantId } from '../types';
import { ModuleContext } from '../core/interfaces/IModule';
import { CommandContext } from '../commands/interfaces/ICommandHandler';
import {
  IPluginManager,
  IPlugin,
  PluginInfo,
  PluginContext,
  PluginValidationResult,
} from './interfaces/IPluginManager';
import logger from '../utils/logger';

/**
 * Plugin execution timeout in milliseconds
 */
const PLUGIN_TIMEOUT_MS = 30000;

/**
 * Loaded plugin instance
 */
interface LoadedPlugin {
  info: PluginInfo;
  instance: IPlugin;
  context: PluginContext;
}

/**
 * Plugin Manager
 *
 * Manages loading, validation, and execution of plugins with:
 * - Plugin discovery from configured directories
 * - Structure and dependency validation
 * - Command and event handler registration
 * - Execution isolation with error boundaries
 * - Hot-reload support
 */
export class PluginManager implements IPluginManager {
  readonly id = 'plugin-manager';
  readonly name = 'Plugin Manager';
  readonly version = '1.0.0';

  private moduleContexts: Map<TenantId, ModuleContext> = new Map();
  private plugins: Map<TenantId, Map<string, LoadedPlugin>> = new Map();
  private pluginDirectories: Map<TenantId, string> = new Map();

  /**
   * Called when module is loaded for a tenant
   */
  async onLoad(context: ModuleContext): Promise<void> {
    try {
      logger.info('Loading plugin manager', { tenantId: context.tenantId });

      // Store context
      this.moduleContexts.set(context.tenantId, context);
      this.plugins.set(context.tenantId, new Map());

      // Get plugin directory from config
      const pluginDir = (context.config.pluginDirectory as string) || './plugins';
      this.pluginDirectories.set(context.tenantId, pluginDir);

      // Auto-load plugins if configured
      if (context.config.autoLoadPlugins) {
        await this.autoLoadPlugins(context.tenantId, pluginDir);
      }

      logger.info('Plugin manager loaded', { tenantId: context.tenantId });
    } catch (error) {
      logger.error('Failed to load plugin manager', { tenantId: context.tenantId, error });
      throw error;
    }
  }

  /**
   * Called when module is unloaded for a tenant
   */
  async onUnload(context: ModuleContext): Promise<void> {
    try {
      logger.info('Unloading plugin manager', { tenantId: context.tenantId });

      // Unload all plugins for this tenant
      const tenantPlugins = this.plugins.get(context.tenantId);
      if (tenantPlugins) {
        for (const pluginId of tenantPlugins.keys()) {
          await this.unloadPlugin(context.tenantId, pluginId);
        }
      }

      // Clean up
      this.plugins.delete(context.tenantId);
      this.moduleContexts.delete(context.tenantId);
      this.pluginDirectories.delete(context.tenantId);

      logger.info('Plugin manager unloaded', { tenantId: context.tenantId });
    } catch (error) {
      logger.error('Failed to unload plugin manager', { tenantId: context.tenantId, error });
      throw error;
    }
  }

  /**
   * Check if module is healthy
   */
  isHealthy(tenantId: TenantId): boolean {
    return this.moduleContexts.has(tenantId);
  }

  /**
   * Load a plugin from the specified path
   */
  async loadPlugin(tenantId: TenantId, pluginPath: string): Promise<PluginInfo> {
    try {
      logger.info('Loading plugin', { tenantId, pluginPath });

      // Resolve absolute path
      const absolutePath = path.resolve(pluginPath);

      // Check if file exists
      try {
        await fs.access(absolutePath);
      } catch {
        throw new Error(`Plugin file not found: ${pluginPath}`);
      }

      // Import plugin module
      // eslint-disable-next-line @typescript-eslint/no-require-imports, @typescript-eslint/no-unsafe-assignment
      const pluginModule = require(absolutePath) as
        | { default?: new () => IPlugin }
        | (new () => IPlugin);
      const PluginClass = (
        'default' in pluginModule ? pluginModule.default : pluginModule
      ) as new () => IPlugin;

      // Instantiate plugin
      // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-call
      const plugin: IPlugin = new PluginClass();

      // Validate plugin
      const validation = this.validatePlugin(plugin, tenantId);
      if (!validation.valid) {
        throw new Error(`Plugin validation failed: ${validation.errors.join(', ')}`);
      }

      // Check if plugin already loaded
      const tenantPlugins = this.plugins.get(tenantId);
      if (tenantPlugins?.has(plugin.id)) {
        throw new Error(`Plugin already loaded: ${plugin.id}`);
      }

      // Create plugin context
      const pluginContext: PluginContext = {
        tenantId,
        config: {},
        logger: {
          info: (message: string, meta?: unknown): void => {
            logger.info(message, {
              ...(meta as Record<string, unknown>),
              pluginId: plugin.id,
              tenantId,
            });
          },
          warn: (message: string, meta?: unknown): void => {
            logger.warn(message, {
              ...(meta as Record<string, unknown>),
              pluginId: plugin.id,
              tenantId,
            });
          },
          error: (message: string, meta?: unknown): void => {
            logger.error(message, {
              ...(meta as Record<string, unknown>),
              pluginId: plugin.id,
              tenantId,
            });
          },
        },
      };

      // Call plugin onLoad with error boundary
      if (plugin.onLoad) {
        await this.executeWithTimeout(
          () => plugin.onLoad!(pluginContext),
          PLUGIN_TIMEOUT_MS,
          `Plugin ${plugin.id} onLoad timeout`
        );
      }

      // Register plugin commands
      if (plugin.commands && plugin.commands.length > 0) {
        this.registerPluginCommands(tenantId, plugin);
      }

      // Register plugin event handlers
      if (plugin.eventHandlers && plugin.eventHandlers.size > 0) {
        this.registerPluginEventHandlers(tenantId, plugin);
      }

      // Store loaded plugin
      const pluginInfo: PluginInfo = {
        id: plugin.id,
        name: plugin.name,
        version: plugin.version,
        author: plugin.author,
        description: plugin.description,
        dependencies: plugin.dependencies,
        path: absolutePath,
        loaded: true,
      };

      const loadedPlugin: LoadedPlugin = {
        info: pluginInfo,
        instance: plugin,
        context: pluginContext,
      };

      tenantPlugins?.set(plugin.id, loadedPlugin);

      logger.info('Plugin loaded successfully', { tenantId, pluginId: plugin.id });

      return pluginInfo;
    } catch (error) {
      logger.error('Failed to load plugin', { tenantId, pluginPath, error });

      // Return error info
      return {
        id: path.basename(pluginPath, path.extname(pluginPath)),
        name: 'Unknown',
        version: '0.0.0',
        author: 'Unknown',
        path: pluginPath,
        loaded: false,
        error: error instanceof Error ? error.message : String(error),
      };
    }
  }

  /**
   * Unload a plugin
   */
  async unloadPlugin(tenantId: TenantId, pluginId: string): Promise<void> {
    try {
      logger.info('Unloading plugin', { tenantId, pluginId });

      const tenantPlugins = this.plugins.get(tenantId);
      const loadedPlugin = tenantPlugins?.get(pluginId);

      if (!loadedPlugin) {
        throw new Error(`Plugin not found: ${pluginId}`);
      }

      // Call plugin onUnload with error boundary
      if (loadedPlugin.instance.onUnload) {
        try {
          await this.executeWithTimeout(
            () => loadedPlugin.instance.onUnload!(loadedPlugin.context),
            PLUGIN_TIMEOUT_MS,
            `Plugin ${pluginId} onUnload timeout`
          );
        } catch (error) {
          logger.error('Plugin onUnload failed', { tenantId, pluginId, error });
          // Continue with unload even if onUnload fails
        }
      }

      // Unregister plugin commands
      if (loadedPlugin.instance.commands) {
        this.unregisterPluginCommands(tenantId, loadedPlugin.instance);
      }

      // Unregister plugin event handlers
      if (loadedPlugin.instance.eventHandlers) {
        this.unregisterPluginEventHandlers(tenantId, loadedPlugin.instance);
      }

      // Remove from loaded plugins
      tenantPlugins?.delete(pluginId);

      // Clear require cache to allow reload
      delete require.cache[require.resolve(loadedPlugin.info.path)];

      logger.info('Plugin unloaded successfully', { tenantId, pluginId });
    } catch (error) {
      logger.error('Failed to unload plugin', { tenantId, pluginId, error });
      throw error;
    }
  }

  /**
   * Reload a plugin
   */
  async reloadPlugin(tenantId: TenantId, pluginId: string): Promise<void> {
    try {
      logger.info('Reloading plugin', { tenantId, pluginId });

      const tenantPlugins = this.plugins.get(tenantId);
      const loadedPlugin = tenantPlugins?.get(pluginId);

      if (!loadedPlugin) {
        throw new Error(`Plugin not found: ${pluginId}`);
      }

      const pluginPath = loadedPlugin.info.path;

      // Unload plugin
      await this.unloadPlugin(tenantId, pluginId);

      // Load plugin again
      await this.loadPlugin(tenantId, pluginPath);

      logger.info('Plugin reloaded successfully', { tenantId, pluginId });
    } catch (error) {
      logger.error('Failed to reload plugin', { tenantId, pluginId, error });
      throw error;
    }
  }

  /**
   * Discover plugins in a directory
   */
  async discoverPlugins(directory: string): Promise<PluginInfo[]> {
    try {
      logger.info('Discovering plugins', { directory });

      const absolutePath = path.resolve(directory);
      const plugins: PluginInfo[] = [];

      // Check if directory exists
      try {
        await fs.access(absolutePath);
      } catch {
        logger.warn('Plugin directory not found', { directory });
        return plugins;
      }

      // Read directory
      const entries = await fs.readdir(absolutePath, { withFileTypes: true });

      for (const entry of entries) {
        const entryPath = path.join(absolutePath, entry.name);

        // Check if it's a JavaScript/TypeScript file
        if (entry.isFile() && (entry.name.endsWith('.js') || entry.name.endsWith('.ts'))) {
          try {
            // Try to load plugin metadata without fully loading it
            // eslint-disable-next-line @typescript-eslint/no-require-imports, @typescript-eslint/no-unsafe-assignment
            const pluginModule = require(entryPath) as
              | { default?: new () => IPlugin }
              | (new () => IPlugin);
            const PluginClass = (
              'default' in pluginModule ? pluginModule.default : pluginModule
            ) as new () => IPlugin;
            // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-call
            const plugin: IPlugin = new PluginClass();

            plugins.push({
              id: plugin.id,
              name: plugin.name,
              version: plugin.version,
              author: plugin.author,
              description: plugin.description,
              dependencies: plugin.dependencies,
              path: entryPath,
              loaded: false,
            });

            // Clear require cache
            delete require.cache[require.resolve(entryPath)];
          } catch (error) {
            logger.warn('Failed to discover plugin', { path: entryPath, error });
          }
        }
      }

      logger.info('Plugin discovery complete', { directory, count: plugins.length });

      return plugins;
    } catch (error) {
      logger.error('Failed to discover plugins', { directory, error });
      return [];
    }
  }

  /**
   * Execute a plugin command
   */
  async executePluginCommand(
    tenantId: TenantId,
    pluginId: string,
    commandName: string,
    context: unknown
  ): Promise<unknown> {
    try {
      const tenantPlugins = this.plugins.get(tenantId);
      const loadedPlugin = tenantPlugins?.get(pluginId);

      if (!loadedPlugin) {
        throw new Error(`Plugin not found: ${pluginId}`);
      }

      const command = loadedPlugin.instance.commands?.find((cmd) => cmd.name === commandName);

      if (!command) {
        throw new Error(`Command not found: ${commandName}`);
      }

      // Execute command with timeout and error boundary
      const result = await this.executeWithTimeout(
        () => command.execute(context as CommandContext),
        PLUGIN_TIMEOUT_MS,
        `Plugin command ${pluginId}.${commandName} timeout`
      );

      return result;
    } catch (error) {
      logger.error('Failed to execute plugin command', { tenantId, pluginId, commandName, error });

      // Disable plugin after failure
      await this.disablePluginAfterFailure(tenantId, pluginId, error);

      throw error;
    }
  }

  /**
   * Get all loaded plugins for a tenant
   */
  getLoadedPlugins(tenantId: TenantId): PluginInfo[] {
    const tenantPlugins = this.plugins.get(tenantId);
    if (!tenantPlugins) {
      return [];
    }

    return Array.from(tenantPlugins.values()).map((p) => p.info);
  }

  /**
   * Get plugin information
   */
  getPlugin(tenantId: TenantId, pluginId: string): PluginInfo | undefined {
    const tenantPlugins = this.plugins.get(tenantId);
    return tenantPlugins?.get(pluginId)?.info;
  }

  /**
   * Validate plugin structure and dependencies
   */
  validatePlugin(plugin: IPlugin, tenantId: TenantId): PluginValidationResult {
    const errors: string[] = [];

    // Check required fields
    if (!plugin.id || typeof plugin.id !== 'string') {
      errors.push('Plugin must have a valid id');
    }

    if (!plugin.name || typeof plugin.name !== 'string') {
      errors.push('Plugin must have a valid name');
    }

    if (!plugin.version || typeof plugin.version !== 'string') {
      errors.push('Plugin must have a valid version');
    }

    if (!plugin.author || typeof plugin.author !== 'string') {
      errors.push('Plugin must have a valid author');
    }

    // Validate version format (semver)
    if (plugin.version && !/^\d+\.\d+\.\d+/.test(plugin.version)) {
      errors.push('Plugin version must follow semver format (e.g., 1.0.0)');
    }

    // Check dependencies
    if (plugin.dependencies && Array.isArray(plugin.dependencies)) {
      const tenantPlugins = this.plugins.get(tenantId);
      for (const depId of plugin.dependencies) {
        if (!tenantPlugins?.has(depId)) {
          errors.push(`Missing dependency: ${depId}`);
        }
      }
    }

    // Validate commands if present
    if (plugin.commands) {
      if (!Array.isArray(plugin.commands)) {
        errors.push('Plugin commands must be an array');
      } else {
        for (const cmd of plugin.commands) {
          if (!cmd.name || typeof cmd.name !== 'string') {
            errors.push('Plugin command must have a valid name');
          }
          if (!cmd.execute || typeof cmd.execute !== 'function') {
            errors.push(`Plugin command ${cmd.name} must have an execute function`);
          }
        }
      }
    }

    // Validate event handlers if present
    if (plugin.eventHandlers) {
      if (!(plugin.eventHandlers instanceof Map)) {
        errors.push('Plugin eventHandlers must be a Map');
      }
    }

    return {
      valid: errors.length === 0,
      errors,
    };
  }

  /**
   * Auto-load plugins from directory
   */
  private async autoLoadPlugins(tenantId: TenantId, directory: string): Promise<void> {
    try {
      logger.info('Auto-loading plugins', { tenantId, directory });

      const discoveredPlugins = await this.discoverPlugins(directory);

      for (const pluginInfo of discoveredPlugins) {
        try {
          await this.loadPlugin(tenantId, pluginInfo.path);
        } catch (error) {
          logger.error('Failed to auto-load plugin', {
            tenantId,
            pluginId: pluginInfo.id,
            error,
          });
          // Continue loading other plugins
        }
      }

      logger.info('Auto-load complete', { tenantId, loaded: discoveredPlugins.length });
    } catch (error) {
      logger.error('Failed to auto-load plugins', { tenantId, directory, error });
    }
  }

  /**
   * Register plugin commands with command handler
   */
  private registerPluginCommands(tenantId: TenantId, plugin: IPlugin): void {
    try {
      const moduleContext = this.moduleContexts.get(tenantId);
      if (!moduleContext) {
        throw new Error('Module context not found');
      }

      // Get command handler from bot core
      // This would need to be implemented based on your bot core architecture
      logger.info('Registering plugin commands', {
        tenantId,
        pluginId: plugin.id,
        count: plugin.commands?.length || 0,
      });

      // TODO: Implement command registration with CommandHandler
      // This requires access to the CommandHandler instance
    } catch (error) {
      logger.error('Failed to register plugin commands', { tenantId, pluginId: plugin.id, error });
      throw error;
    }
  }

  /**
   * Unregister plugin commands
   */
  private unregisterPluginCommands(tenantId: TenantId, plugin: IPlugin): void {
    try {
      logger.info('Unregistering plugin commands', {
        tenantId,
        pluginId: plugin.id,
        count: plugin.commands?.length || 0,
      });

      // TODO: Implement command unregistration with CommandHandler
    } catch (error) {
      logger.error('Failed to unregister plugin commands', {
        tenantId,
        pluginId: plugin.id,
        error,
      });
    }
  }

  /**
   * Register plugin event handlers with bot core
   */
  private registerPluginEventHandlers(tenantId: TenantId, plugin: IPlugin): void {
    try {
      const moduleContext = this.moduleContexts.get(tenantId);
      if (!moduleContext) {
        throw new Error('Module context not found');
      }

      logger.info('Registering plugin event handlers', {
        tenantId,
        pluginId: plugin.id,
        count: plugin.eventHandlers?.size || 0,
      });

      if (plugin.eventHandlers) {
        for (const [event, handler] of plugin.eventHandlers.entries()) {
          // Wrap handler with error boundary
          const wrappedHandler = async (tid: TenantId, data: unknown): Promise<void> => {
            try {
              await this.executeWithTimeout(
                () => handler(tid, data),
                PLUGIN_TIMEOUT_MS,
                `Plugin ${plugin.id} event handler timeout`
              );
            } catch (error) {
              logger.error('Plugin event handler failed', {
                tenantId: tid,
                pluginId: plugin.id,
                event,
                error,
              });

              // Disable plugin after failure
              await this.disablePluginAfterFailure(tid, plugin.id, error);
            }
          };

          moduleContext.botCore.registerEventHandler(event, wrappedHandler);
        }
      }
    } catch (error) {
      logger.error('Failed to register plugin event handlers', {
        tenantId,
        pluginId: plugin.id,
        error,
      });
      throw error;
    }
  }

  /**
   * Unregister plugin event handlers
   */
  private unregisterPluginEventHandlers(tenantId: TenantId, plugin: IPlugin): void {
    try {
      logger.info('Unregistering plugin event handlers', {
        tenantId,
        pluginId: plugin.id,
        count: plugin.eventHandlers?.size || 0,
      });

      // TODO: Implement event handler unregistration
      // This requires the bot core to support unregistering handlers
    } catch (error) {
      logger.error('Failed to unregister plugin event handlers', {
        tenantId,
        pluginId: plugin.id,
        error,
      });
    }
  }

  /**
   * Execute function with timeout
   */
  private async executeWithTimeout<T>(
    fn: () => Promise<T>,
    timeoutMs: number,
    timeoutMessage: string
  ): Promise<T> {
    return Promise.race([
      fn(),
      new Promise<T>((_, reject) => setTimeout(() => reject(new Error(timeoutMessage)), timeoutMs)),
    ]);
  }

  /**
   * Disable plugin after failure
   */
  private async disablePluginAfterFailure(
    tenantId: TenantId,
    pluginId: string,
    error: unknown
  ): Promise<void> {
    try {
      logger.warn('Disabling plugin after failure', { tenantId, pluginId, error });

      await this.unloadPlugin(tenantId, pluginId);

      // Notify tenant administrators
      const moduleContext = this.moduleContexts.get(tenantId);
      if (moduleContext) {
        // TODO: Implement notification system
        logger.error('Plugin disabled due to failure', {
          tenantId,
          pluginId,
          error: error instanceof Error ? error.message : String(error),
        });
      }
    } catch (unloadError) {
      logger.error('Failed to disable plugin after failure', {
        tenantId,
        pluginId,
        error: unloadError,
      });
    }
  }
}
