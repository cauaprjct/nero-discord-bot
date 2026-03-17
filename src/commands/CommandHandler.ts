import { Message } from 'discord.js';
import { TenantId } from '../types';
import {
  ICommandHandler,
  Command,
  CommandContext,
  CommandResult,
} from './interfaces/ICommandHandler';
import { IRateLimiter } from './interfaces/IRateLimiter';
import logger from '../utils/logger';

/**
 * Tenant command registry
 */
interface TenantCommands {
  prefix: string;
  commands: Map<string, Command>;
  aliases: Map<string, string>; // alias -> command name
}

/**
 * Command Handler implementation
 *
 * Implements:
 * - Command parsing with customizable prefix
 * - Command registration and execution
 * - Syntax and parameter validation
 * - Execution timeout (500ms default)
 *
 * Requirements: 2.1, 2.2, 2.4, 2.5
 */
export class CommandHandler implements ICommandHandler {
  private tenantCommands: Map<TenantId, TenantCommands> = new Map();
  private readonly DEFAULT_TIMEOUT = 500; // 500ms as per requirements
  private rateLimiter?: IRateLimiter;

  /**
   * Set rate limiter instance
   * @param rateLimiter - Rate limiter instance
   */
  setRateLimiter(rateLimiter: IRateLimiter): void {
    this.rateLimiter = rateLimiter;
  }

  /**
   * Initialize command handler for a tenant
   * @param tenantId - Tenant identifier
   * @param prefix - Command prefix
   */
  initialize(tenantId: TenantId, prefix: string): void {
    if (this.tenantCommands.has(tenantId)) {
      logger.warn('Command handler already initialized for tenant', { tenantId });
      return;
    }

    this.tenantCommands.set(tenantId, {
      prefix,
      commands: new Map(),
      aliases: new Map(),
    });

    logger.debug('Command handler initialized', { tenantId, prefix });
  }

  /**
   * Register a command for a tenant
   */
  registerCommand(tenantId: TenantId, command: Command): void {
    const tenantData = this.tenantCommands.get(tenantId);
    if (!tenantData) {
      throw new Error(`Command handler not initialized for tenant ${tenantId}`);
    }

    // Check if command already exists
    if (tenantData.commands.has(command.name)) {
      throw new Error(`Command ${command.name} already registered for tenant ${tenantId}`);
    }

    // Register command
    tenantData.commands.set(command.name, command);

    // Register aliases
    if (command.aliases) {
      for (const alias of command.aliases) {
        if (tenantData.aliases.has(alias)) {
          throw new Error(`Alias ${alias} already registered for tenant ${tenantId}`);
        }
        tenantData.aliases.set(alias, command.name);
      }
    }

    logger.debug('Command registered', {
      tenantId,
      commandName: command.name,
      aliases: command.aliases,
    });
  }

  /**
   * Unregister a command for a tenant
   */
  unregisterCommand(tenantId: TenantId, commandName: string): void {
    const tenantData = this.tenantCommands.get(tenantId);
    if (!tenantData) {
      throw new Error(`Command handler not initialized for tenant ${tenantId}`);
    }

    const command = tenantData.commands.get(commandName);
    if (!command) {
      logger.warn('Command not found', { tenantId, commandName });
      return;
    }

    // Remove aliases
    if (command.aliases) {
      for (const alias of command.aliases) {
        tenantData.aliases.delete(alias);
      }
    }

    // Remove command
    tenantData.commands.delete(commandName);

    logger.info('Command unregistered', { tenantId, commandName });
  }

  /**
   * Parse a message to extract command and arguments
   */
  parseMessage(tenantId: TenantId, message: Message): { command: string; args: string[] } | null {
    const tenantData = this.tenantCommands.get(tenantId);
    if (!tenantData) {
      return null;
    }

    const content = message.content.trim();

    // Check if message starts with prefix
    if (!content.startsWith(tenantData.prefix)) {
      return null;
    }

    // Remove prefix and split into parts
    const withoutPrefix = content.slice(tenantData.prefix.length).trim();
    if (!withoutPrefix) {
      return null;
    }

    const parts = withoutPrefix.split(/\s+/);
    const commandName = parts[0].toLowerCase();
    const args = parts.slice(1);

    return { command: commandName, args };
  }

  /**
   * Execute a command
   */
  async executeCommand(
    tenantId: TenantId,
    message: Message,
    commandName: string,
    args: string[]
  ): Promise<CommandResult> {
    const startTime = Date.now();

    try {
      const tenantData = this.tenantCommands.get(tenantId);
      if (!tenantData) {
        return {
          success: false,
          error: 'Command handler not initialized',
          executionTime: Date.now() - startTime,
        };
      }

      // Resolve alias to command name
      const resolvedName = tenantData.aliases.get(commandName) || commandName;

      // Get command
      const command = tenantData.commands.get(resolvedName);
      if (!command) {
        return {
          success: false,
          error: `Command '${commandName}' not found. Use ${tenantData.prefix}help to see available commands.`,
          executionTime: Date.now() - startTime,
        };
      }

      // Check rate limit
      if (this.rateLimiter) {
        const userRoles = message.member?.roles.cache.map((r) => r.id) || [];
        const rateLimitResult = await this.rateLimiter.checkLimit(
          tenantId,
          message.author.id,
          resolvedName,
          message.channelId,
          userRoles
        );

        if (!rateLimitResult.allowed) {
          const retryAfter = rateLimitResult.retryAfter || 0;
          return {
            success: false,
            error: `You're using commands too quickly. Please wait ${retryAfter} second(s) before trying again.`,
            executionTime: Date.now() - startTime,
          };
        }
      }

      // Validate parameters
      const validationError = this.validateParameters(command, args);
      if (validationError) {
        return {
          success: false,
          error: validationError,
          executionTime: Date.now() - startTime,
        };
      }

      // Create command context
      const context: CommandContext = {
        tenantId,
        message,
        command: resolvedName,
        args,
        userId: message.author.id,
        channelId: message.channelId,
        guildId: message.guildId || undefined,
      };

      // Execute command with timeout
      const timeout = command.timeout || this.DEFAULT_TIMEOUT;
      const result = await this.executeWithTimeout(command.execute(context), timeout);

      // Record request for rate limiting
      if (this.rateLimiter && result.success) {
        await this.rateLimiter.recordRequest(
          tenantId,
          message.author.id,
          resolvedName,
          message.channelId
        );
      }

      logger.info('Command executed', {
        tenantId,
        commandName: resolvedName,
        userId: message.author.id,
        success: result.success,
        executionTime: Date.now() - startTime,
      });

      return {
        ...result,
        executionTime: Date.now() - startTime,
      };
    } catch (error) {
      logger.error('Command execution failed', {
        tenantId,
        commandName,
        error,
      });

      return {
        success: false,
        error: 'An error occurred while executing the command. Please try again later.',
        executionTime: Date.now() - startTime,
      };
    }
  }

  /**
   * Check if user has hit rate limit
   */
  async checkRateLimit(tenantId: TenantId, userId: string, commandName: string): Promise<boolean> {
    if (!this.rateLimiter) {
      return false;
    }

    try {
      const remaining = await this.rateLimiter.getRemaining(tenantId, userId, commandName);
      return remaining === 0;
    } catch (error) {
      logger.error('Rate limit check failed', { tenantId, userId, commandName, error });
      return false;
    }
  }

  /**
   * Get command help text
   */
  getCommandHelp(tenantId: TenantId, commandName?: string): string {
    const tenantData = this.tenantCommands.get(tenantId);
    if (!tenantData) {
      return 'Command handler not initialized.';
    }

    // Help for specific command
    if (commandName) {
      const resolvedName = tenantData.aliases.get(commandName) || commandName;
      const command = tenantData.commands.get(resolvedName);

      if (!command) {
        return `Command '${commandName}' not found.`;
      }

      return this.formatCommandHelp(tenantData.prefix, command);
    }

    // Help for all commands
    const lines: string[] = [
      '**Available Commands**',
      '',
      `Use ${tenantData.prefix}help <command> for detailed information about a specific command.`,
      '',
    ];

    for (const command of tenantData.commands.values()) {
      const aliases = command.aliases?.length ? ` (${command.aliases.join(', ')})` : '';
      lines.push(`**${tenantData.prefix}${command.name}${aliases}** - ${command.description}`);
    }

    return lines.join('\n');
  }

  /**
   * Validate command parameters
   */
  private validateParameters(command: Command, args: string[]): string | null {
    const requiredParams = command.parameters.filter((p) => p.required);

    // Check if all required parameters are provided
    if (args.length < requiredParams.length) {
      const missing = requiredParams.slice(args.length);
      return `Missing required parameter(s): ${missing.map((p) => p.name).join(', ')}`;
    }

    // Validate parameter types
    for (let i = 0; i < Math.min(args.length, command.parameters.length); i++) {
      const param = command.parameters[i];
      const value = args[i];

      const typeError = this.validateParameterType(param, value);
      if (typeError) {
        return typeError;
      }
    }

    return null;
  }

  /**
   * Validate parameter type
   */
  private validateParameterType(
    param: { name: string; type: string },
    value: string
  ): string | null {
    switch (param.type) {
      case 'number':
        if (isNaN(Number(value))) {
          return `Parameter '${param.name}' must be a number`;
        }
        break;
      case 'boolean':
        if (!['true', 'false', 'yes', 'no', '1', '0'].includes(value.toLowerCase())) {
          return `Parameter '${param.name}' must be a boolean (true/false)`;
        }
        break;
      case 'user':
        if (!value.match(/^<@!?\d+>$/) && !value.match(/^\d+$/)) {
          return `Parameter '${param.name}' must be a user mention or ID`;
        }
        break;
      case 'channel':
        if (!value.match(/^<#\d+>$/) && !value.match(/^\d+$/)) {
          return `Parameter '${param.name}' must be a channel mention or ID`;
        }
        break;
      case 'role':
        if (!value.match(/^<@&\d+>$/) && !value.match(/^\d+$/)) {
          return `Parameter '${param.name}' must be a role mention or ID`;
        }
        break;
      // 'string' type accepts any value
    }

    return null;
  }

  /**
   * Execute a promise with timeout
   */
  private async executeWithTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
    return Promise.race([
      promise,
      new Promise<T>((_, reject) =>
        setTimeout(
          () => reject(new Error(`Command execution timeout after ${timeoutMs}ms`)),
          timeoutMs
        )
      ),
    ]);
  }

  /**
   * Format help text for a specific command
   */
  private formatCommandHelp(prefix: string, command: Command): string {
    const lines: string[] = [`**${prefix}${command.name}**`, '', command.description, ''];

    if (command.aliases && command.aliases.length > 0) {
      lines.push(`**Aliases:** ${command.aliases.join(', ')}`);
      lines.push('');
    }

    if (command.parameters.length > 0) {
      lines.push('**Parameters:**');
      for (const param of command.parameters) {
        const required = param.required ? '(required)' : '(optional)';
        const defaultValue = param.default !== undefined ? ` [default: ${param.default}]` : '';
        lines.push(`  • **${param.name}** ${required}${defaultValue} - ${param.description}`);
      }
      lines.push('');
    }

    // Usage example
    const paramNames = command.parameters.map((p) => (p.required ? `<${p.name}>` : `[${p.name}]`));
    lines.push(`**Usage:** ${prefix}${command.name} ${paramNames.join(' ')}`);

    return lines.join('\n');
  }
}
