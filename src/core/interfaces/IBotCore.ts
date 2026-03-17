import { TenantId, TenantConfig, HealthStatus } from '../../types';
import { Client as DiscordClient } from 'discord.js';

/**
 * Discord event types that can be handled by the bot
 */
export enum DiscordEvent {
  MESSAGE_CREATE = 'messageCreate',
  MESSAGE_UPDATE = 'messageUpdate',
  MESSAGE_DELETE = 'messageDelete',
  GUILD_MEMBER_ADD = 'guildMemberAdd',
  GUILD_MEMBER_REMOVE = 'guildMemberRemove',
  INTERACTION_CREATE = 'interactionCreate',
  READY = 'ready',
  ERROR = 'error',
}

/**
 * Event handler function type
 */
export type EventHandler = (tenantId: TenantId, ...args: unknown[]) => Promise<void> | void;

/**
 * Core bot interface that manages lifecycle and coordinates all modules
 *
 * Responsibilities:
 * - Manage Discord connections per tenant
 * - Route events to appropriate handlers
 * - Coordinate module initialization and shutdown
 * - Implement circuit breakers for external services
 * - Manage automatic reconnection
 */
export interface IBotCore {
  /**
   * Initialize bot instance for a tenant
   * @param tenantId - Unique tenant identifier
   * @param config - Tenant configuration
   */
  initialize(tenantId: TenantId, config: TenantConfig): Promise<void>;

  /**
   * Shutdown bot instance for a tenant
   * @param tenantId - Unique tenant identifier
   */
  shutdown(tenantId: TenantId): Promise<void>;

  /**
   * Register an event handler for a specific Discord event
   * @param event - Discord event type
   * @param handler - Event handler function
   */
  registerEventHandler(event: DiscordEvent, handler: EventHandler): void;

  /**
   * Emit an event to all registered handlers
   * @param tenantId - Tenant identifier
   * @param event - Discord event type
   * @param data - Event data
   */
  emitEvent(tenantId: TenantId, event: DiscordEvent, data: unknown): Promise<void>;

  /**
   * Load a module for a specific tenant
   * @param tenantId - Tenant identifier
   * @param moduleId - Module identifier
   */
  loadModule(tenantId: TenantId, moduleId: string): Promise<void>;

  /**
   * Unload a module for a specific tenant
   * @param tenantId - Tenant identifier
   * @param moduleId - Module identifier
   */
  unloadModule(tenantId: TenantId, moduleId: string): Promise<void>;

  /**
   * Get health status for a tenant's bot instance
   * @param tenantId - Tenant identifier
   * @returns Health status
   */
  getHealth(tenantId: TenantId): HealthStatus;

  /**
   * Get Discord client for a tenant
   * @param tenantId - Tenant identifier
   * @returns Discord client instance or undefined
   */
  getClient(tenantId: TenantId): DiscordClient | undefined;
}
