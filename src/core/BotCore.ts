import { Client as DiscordClient, GatewayIntentBits } from 'discord.js';
import { TenantId, TenantConfig, HealthStatus, ComponentHealth } from '../types';
import { IBotCore, DiscordEvent, EventHandler } from './interfaces/IBotCore';
import { IModule, ModuleContext } from './interfaces/IModule';
import logger from '../utils/logger';

/**
 * Tenant instance data
 */
interface TenantInstance {
  config: TenantConfig;
  client: DiscordClient;
  modules: Map<string, IModule>;
  isConnected: boolean;
  reconnectAttempts: number;
  lastError?: Error;
}

/**
 * Core bot service that manages multi-tenant Discord bot instances
 *
 * Implements:
 * - Lifecycle management (initialize, shutdown)
 * - Event routing system
 * - Connection management per tenant
 * - Automatic reconnection
 * - Module management
 */
export class BotCore implements IBotCore {
  private tenants: Map<TenantId, TenantInstance> = new Map();
  private eventHandlers: Map<DiscordEvent, EventHandler[]> = new Map();
  private readonly MAX_RECONNECT_ATTEMPTS = 5;
  private readonly RECONNECT_DELAY = 5000; // 5 seconds

  /**
   * Initialize bot instance for a tenant
   */
  async initialize(tenantId: TenantId, config: TenantConfig): Promise<void> {
    try {
      logger.info('Initializing bot for tenant', { tenantId });

      // Check if already initialized
      if (this.tenants.has(tenantId)) {
        throw new Error(`Bot already initialized for tenant ${tenantId}`);
      }

      // Create Discord client with required intents
      const client = new DiscordClient({
        intents: [
          GatewayIntentBits.Guilds,
          GatewayIntentBits.GuildMessages,
          GatewayIntentBits.GuildMembers,
          GatewayIntentBits.MessageContent,
          GatewayIntentBits.DirectMessages,
        ],
      });

      // Create tenant instance
      const instance: TenantInstance = {
        config,
        client,
        modules: new Map(),
        isConnected: false,
        reconnectAttempts: 0,
      };

      this.tenants.set(tenantId, instance);

      // Setup Discord event handlers
      this.setupDiscordEventHandlers(tenantId, client);

      // Setup reconnection handler
      this.setupReconnectionHandler(tenantId, client);

      // Load enabled modules
      await this.loadEnabledModules(tenantId, config);

      // Connect to Discord
      const token = await this.getTenantDiscordToken(tenantId);
      await client.login(token);

      logger.info('Bot initialized successfully', { tenantId });
    } catch (error) {
      logger.error('Failed to initialize bot', { tenantId, error });
      // Cleanup on failure
      await this.cleanup(tenantId);
      throw error;
    }
  }

  /**
   * Shutdown bot instance for a tenant
   */
  async shutdown(tenantId: TenantId): Promise<void> {
    try {
      logger.info('Shutting down bot for tenant', { tenantId });

      const instance = this.tenants.get(tenantId);
      if (!instance) {
        logger.warn('Bot not found for tenant', { tenantId });
        return;
      }

      // Unload all modules
      for (const moduleId of instance.modules.keys()) {
        await this.unloadModule(tenantId, moduleId);
      }

      // Disconnect Discord client
      if (instance.client) {
        instance.client.destroy();
      }

      // Remove tenant instance
      this.tenants.delete(tenantId);

      logger.info('Bot shutdown successfully', { tenantId });
    } catch (error) {
      logger.error('Failed to shutdown bot', { tenantId, error });
      throw error;
    }
  }

  /**
   * Register an event handler
   */
  registerEventHandler(event: DiscordEvent, handler: EventHandler): void {
    if (!this.eventHandlers.has(event)) {
      this.eventHandlers.set(event, []);
    }
    this.eventHandlers.get(event)!.push(handler);
    logger.debug('Event handler registered', { event });
  }

  /**
   * Emit an event to all registered handlers
   */
  async emitEvent(tenantId: TenantId, event: DiscordEvent, data: unknown): Promise<void> {
    const handlers = this.eventHandlers.get(event);
    if (!handlers || handlers.length === 0) {
      return;
    }

    logger.debug('Emitting event', { tenantId, event, handlerCount: handlers.length });

    // Execute handlers in parallel with error isolation
    const promises = handlers.map(async (handler) => {
      try {
        await handler(tenantId, data);
      } catch (error) {
        logger.error('Event handler failed', { tenantId, event, error });
        // Don't throw - isolate handler failures
      }
    });

    await Promise.all(promises);
  }

  /**
   * Load a module for a tenant
   */
  async loadModule(tenantId: TenantId, moduleId: string): Promise<void> {
    try {
      logger.info('Loading module', { tenantId, moduleId });

      const instance = this.tenants.get(tenantId);
      if (!instance) {
        throw new Error(`Tenant not found: ${tenantId}`);
      }

      // Check if module already loaded
      if (instance.modules.has(moduleId)) {
        logger.warn('Module already loaded', { tenantId, moduleId });
        return;
      }

      // Get module instance (would be from module registry in full implementation)
      const module = await this.getModuleInstance(moduleId);

      // Get module config
      const moduleConfig = instance.config.modules.find((m) => m.moduleId === moduleId);
      if (!moduleConfig || !moduleConfig.enabled) {
        throw new Error(`Module not enabled in config: ${moduleId}`);
      }

      // Create module context
      const context: ModuleContext = {
        tenantId,
        botCore: this,
        config: moduleConfig.config,
      };

      // Load module with error isolation
      try {
        await module.onLoad(context);
        instance.modules.set(moduleId, module);
        logger.info('Module loaded successfully', { tenantId, moduleId });
      } catch (error) {
        logger.error('Module load failed', { tenantId, moduleId, error });
        throw new Error(`Failed to load module ${moduleId}: ${(error as Error).message}`);
      }
    } catch (error) {
      logger.error('Failed to load module', { tenantId, moduleId, error });
      throw error;
    }
  }

  /**
   * Unload a module for a tenant
   */
  async unloadModule(tenantId: TenantId, moduleId: string): Promise<void> {
    try {
      logger.info('Unloading module', { tenantId, moduleId });

      const instance = this.tenants.get(tenantId);
      if (!instance) {
        throw new Error(`Tenant not found: ${tenantId}`);
      }

      const module = instance.modules.get(moduleId);
      if (!module) {
        logger.warn('Module not loaded', { tenantId, moduleId });
        return;
      }

      // Create module context
      const context: ModuleContext = {
        tenantId,
        botCore: this,
        config: {},
      };

      // Unload module with error isolation
      try {
        await module.onUnload(context);
      } catch (error) {
        logger.error('Module unload failed', { tenantId, moduleId, error });
        // Continue anyway to remove module
      }

      instance.modules.delete(moduleId);
      logger.info('Module unloaded successfully', { tenantId, moduleId });
    } catch (error) {
      logger.error('Failed to unload module', { tenantId, moduleId, error });
      throw error;
    }
  }

  /**
   * Get health status for a tenant
   */
  getHealth(tenantId: TenantId): HealthStatus {
    const instance = this.tenants.get(tenantId);
    if (!instance) {
      return {
        status: 'unhealthy',
        components: [
          {
            name: 'bot-core',
            status: 'down',
            error: 'Tenant not found',
          },
        ],
        timestamp: new Date(),
      };
    }

    const components: ComponentHealth[] = [];

    // Check Discord connection
    components.push({
      name: 'discord-connection',
      status: instance.isConnected ? 'up' : 'down',
      error: instance.lastError?.message,
    });

    // Check modules
    for (const [moduleId, module] of instance.modules) {
      const isHealthy = module.isHealthy(tenantId);
      components.push({
        name: `module-${moduleId}`,
        status: isHealthy ? 'up' : 'degraded',
      });
    }

    // Determine overall status
    const hasDown = components.some((c) => c.status === 'down');
    const hasDegraded = components.some((c) => c.status === 'degraded');

    let status: 'healthy' | 'degraded' | 'unhealthy';
    if (hasDown) {
      status = 'unhealthy';
    } else if (hasDegraded) {
      status = 'degraded';
    } else {
      status = 'healthy';
    }

    return {
      status,
      components,
      timestamp: new Date(),
    };
  }

  /**
   * Get Discord client for a tenant
   */
  getClient(tenantId: TenantId): DiscordClient | undefined {
    return this.tenants.get(tenantId)?.client;
  }

  /**
   * Setup Discord event handlers for a tenant
   */
  private setupDiscordEventHandlers(tenantId: TenantId, client: DiscordClient): void {
    client.on('ready', () => {
      logger.info('Discord client ready', { tenantId });
      const instance = this.tenants.get(tenantId);
      if (instance) {
        instance.isConnected = true;
        instance.reconnectAttempts = 0;
      }
      void this.emitEvent(tenantId, DiscordEvent.READY, null);
    });

    client.on('messageCreate', (message) => {
      void this.emitEvent(tenantId, DiscordEvent.MESSAGE_CREATE, message);
    });

    client.on('messageUpdate', (oldMessage, newMessage) => {
      void this.emitEvent(tenantId, DiscordEvent.MESSAGE_UPDATE, { oldMessage, newMessage });
    });

    client.on('messageDelete', (message) => {
      void this.emitEvent(tenantId, DiscordEvent.MESSAGE_DELETE, message);
    });

    client.on('guildMemberAdd', (member) => {
      void this.emitEvent(tenantId, DiscordEvent.GUILD_MEMBER_ADD, member);
    });

    client.on('guildMemberRemove', (member) => {
      void this.emitEvent(tenantId, DiscordEvent.GUILD_MEMBER_REMOVE, member);
    });

    client.on('interactionCreate', (interaction) => {
      void this.emitEvent(tenantId, DiscordEvent.INTERACTION_CREATE, interaction);
    });

    client.on('error', (error) => {
      logger.error('Discord client error', { tenantId, error });
      const instance = this.tenants.get(tenantId);
      if (instance) {
        instance.lastError = error;
      }
      void this.emitEvent(tenantId, DiscordEvent.ERROR, error);
    });
  }

  /**
   * Setup automatic reconnection handler
   */
  private setupReconnectionHandler(tenantId: TenantId, client: DiscordClient): void {
    client.on('disconnect', () => {
      logger.warn('Discord client disconnected', { tenantId });
      const instance = this.tenants.get(tenantId);
      if (instance) {
        instance.isConnected = false;
        void this.attemptReconnect(tenantId);
      }
    });
  }

  /**
   * Attempt to reconnect a disconnected client
   */
  private async attemptReconnect(tenantId: TenantId): Promise<void> {
    const instance = this.tenants.get(tenantId);
    if (!instance) {
      return;
    }

    if (instance.reconnectAttempts >= this.MAX_RECONNECT_ATTEMPTS) {
      logger.error('Max reconnect attempts reached', { tenantId });
      return;
    }

    instance.reconnectAttempts++;
    logger.info('Attempting reconnect', {
      tenantId,
      attempt: instance.reconnectAttempts,
      maxAttempts: this.MAX_RECONNECT_ATTEMPTS,
    });

    await new Promise((resolve) => setTimeout(resolve, this.RECONNECT_DELAY));

    try {
      const token = await this.getTenantDiscordToken(tenantId);
      await instance.client.login(token);
      logger.info('Reconnect successful', { tenantId });
    } catch (error) {
      logger.error('Reconnect failed', { tenantId, error });
      // Try again
      void this.attemptReconnect(tenantId);
    }
  }

  /**
   * Load all enabled modules for a tenant
   */
  private async loadEnabledModules(tenantId: TenantId, config: TenantConfig): Promise<void> {
    const enabledModules = config.modules.filter((m) => m.enabled);
    logger.info('Loading enabled modules', { tenantId, count: enabledModules.length });

    for (const moduleConfig of enabledModules) {
      try {
        await this.loadModule(tenantId, moduleConfig.moduleId);
      } catch (error) {
        logger.error('Failed to load module during initialization', {
          tenantId,
          moduleId: moduleConfig.moduleId,
          error,
        });
        // Continue loading other modules
      }
    }
  }

  /**
   * Get Discord token for a tenant from database
   */
  private async getTenantDiscordToken(tenantId: TenantId): Promise<string> {
    // In a real implementation, this would fetch from database
    // For now, return from environment variable
    const token = process.env[`DISCORD_TOKEN_${tenantId}`];
    if (!token) {
      throw new Error(`Discord token not found for tenant ${tenantId}`);
    }
    return token;
  }

  /**
   * Get module instance by ID
   * In a full implementation, this would use a module registry
   */
  private async getModuleInstance(moduleId: string): Promise<IModule> {
    // Placeholder - would load from module registry
    throw new Error(`Module registry not implemented: ${moduleId}`);
  }

  /**
   * Cleanup tenant instance on failure
   */
  private async cleanup(tenantId: TenantId): Promise<void> {
    const instance = this.tenants.get(tenantId);
    if (instance) {
      try {
        instance.client?.destroy();
      } catch (error) {
        logger.error('Error during cleanup', { tenantId, error });
      }
      this.tenants.delete(tenantId);
    }
  }
}

export default new BotCore();
