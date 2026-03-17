import { Message } from 'discord.js';
import { TenantId, UserId, ChannelId } from '../../types';

/**
 * Command execution context
 */
export interface CommandContext {
  tenantId: TenantId;
  message: Message;
  command: string;
  args: string[];
  userId: UserId;
  channelId: ChannelId;
  guildId?: string;
}

/**
 * Command execution result
 */
export interface CommandResult {
  success: boolean;
  response?: string;
  error?: string;
  executionTime: number;
}

/**
 * Command parameter definition
 */
export interface Parameter {
  name: string;
  description: string;
  type: 'string' | 'number' | 'boolean' | 'user' | 'channel' | 'role';
  required: boolean;
  default?: unknown;
}

/**
 * Permission definition
 */
export interface Permission {
  resource: string;
  action: string;
  scope?: string;
}

/**
 * Rate limit configuration
 */
export interface RateLimit {
  maxRequests: number;
  windowMs: number;
  perUser?: boolean;
  perChannel?: boolean;
  perGuild?: boolean;
}

/**
 * Command definition
 */
export interface Command {
  name: string;
  description: string;
  aliases?: string[];
  parameters: Parameter[];
  permissions: Permission[];
  rateLimit?: RateLimit;
  timeout?: number; // Execution timeout in ms (default 500ms)
  execute: (context: CommandContext) => Promise<CommandResult>;
}

/**
 * Command Handler interface
 *
 * Responsibilities:
 * - Parse messages to identify commands
 * - Validate syntax and parameters
 * - Execute commands with timeout
 * - Manage rate limiting per user/channel
 * - Provide help and autocomplete
 */
export interface ICommandHandler {
  /**
   * Register a command for a tenant
   * @param tenantId - Tenant identifier
   * @param command - Command definition
   */
  registerCommand(tenantId: TenantId, command: Command): void;

  /**
   * Unregister a command for a tenant
   * @param tenantId - Tenant identifier
   * @param commandName - Command name
   */
  unregisterCommand(tenantId: TenantId, commandName: string): void;

  /**
   * Execute a command
   * @param tenantId - Tenant identifier
   * @param message - Discord message
   * @param commandName - Command name
   * @param args - Command arguments
   * @returns Command execution result
   */
  executeCommand(
    tenantId: TenantId,
    message: Message,
    commandName: string,
    args: string[]
  ): Promise<CommandResult>;

  /**
   * Check if user has hit rate limit
   * @param tenantId - Tenant identifier
   * @param userId - User identifier
   * @param commandName - Command name
   * @returns true if rate limited
   */
  checkRateLimit(tenantId: TenantId, userId: string, commandName: string): Promise<boolean>;

  /**
   * Get command help text
   * @param tenantId - Tenant identifier
   * @param commandName - Optional specific command name
   * @returns Help text
   */
  getCommandHelp(tenantId: TenantId, commandName?: string): string;

  /**
   * Parse a message to extract command and arguments
   * @param tenantId - Tenant identifier
   * @param message - Discord message
   * @returns Parsed command and args, or null if not a command
   */
  parseMessage(tenantId: TenantId, message: Message): { command: string; args: string[] } | null;
}
