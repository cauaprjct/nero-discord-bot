import { Message } from 'discord.js';
import { IModule, ModuleContext } from '../core/interfaces/IModule';
import { DiscordEvent } from '../core/interfaces/IBotCore';
import { TenantId } from '../types';
import { CommandHandler } from './CommandHandler';
import { RateLimiter } from './RateLimiter';
import cache from '../database/redis';
import logger from '../utils/logger';

/**
 * Command Module
 *
 * Integrates CommandHandler and RateLimiter with BotCore
 * Handles MESSAGE_CREATE events to process commands
 */
export class CommandModule implements IModule {
  readonly id = 'command-handler';
  readonly name = 'Command Handler';
  readonly version = '1.0.0';

  private commandHandler: CommandHandler;
  private rateLimiter: RateLimiter;
  private contexts: Map<TenantId, ModuleContext> = new Map();

  constructor() {
    this.commandHandler = new CommandHandler();
    this.rateLimiter = new RateLimiter(cache);
    this.commandHandler.setRateLimiter(this.rateLimiter);
  }

  /**
   * Get command handler instance
   */
  getCommandHandler(): CommandHandler {
    return this.commandHandler;
  }

  /**
   * Get rate limiter instance
   */
  getRateLimiter(): RateLimiter {
    return this.rateLimiter;
  }

  /**
   * Called when module is loaded for a tenant
   */
  async onLoad(context: ModuleContext): Promise<void> {
    try {
      logger.info('Loading command module', { tenantId: context.tenantId });

      // Store context
      this.contexts.set(context.tenantId, context);

      // Get command prefix from config
      const prefix = (context.config.commandPrefix as string) || '!';

      // Initialize command handler for this tenant
      this.commandHandler.initialize(context.tenantId, prefix);

      // Register event handler for message creation
      context.botCore.registerEventHandler(
        DiscordEvent.MESSAGE_CREATE,
        this.handleMessage.bind(this)
      );

      // Set up default rate limits if configured
      if (context.config.rateLimits) {
        await this.configureRateLimits(context.tenantId, context.config.rateLimits);
      }

      logger.info('Command module loaded', { tenantId: context.tenantId, prefix });
    } catch (error) {
      logger.error('Failed to load command module', { tenantId: context.tenantId, error });
      throw error;
    }
  }

  /**
   * Called when module is unloaded for a tenant
   */
  async onUnload(context: ModuleContext): Promise<void> {
    try {
      logger.info('Unloading command module', { tenantId: context.tenantId });

      // Remove context
      this.contexts.delete(context.tenantId);

      logger.info('Command module unloaded', { tenantId: context.tenantId });
    } catch (error) {
      logger.error('Failed to unload command module', { tenantId: context.tenantId, error });
      throw error;
    }
  }

  /**
   * Check if module is healthy
   */
  isHealthy(tenantId: TenantId): boolean {
    return this.contexts.has(tenantId);
  }

  /**
   * Handle incoming messages
   */
  private async handleMessage(tenantId: TenantId, data: unknown): Promise<void> {
    try {
      const message = data as Message;

      // Ignore bot messages
      if (message.author.bot) {
        return;
      }

      // Parse message to check if it's a command
      const parsed = this.commandHandler.parseMessage(tenantId, message);
      if (!parsed) {
        return;
      }

      const { command, args } = parsed;

      // Execute command
      const result = await this.commandHandler.executeCommand(tenantId, message, command, args);

      // Send response
      if (result.response) {
        await message.reply(result.response);
      } else if (result.error) {
        await message.reply(`❌ ${result.error}`);
      }
    } catch (error) {
      logger.error('Error handling message', { tenantId, error });
      // Don't throw - isolate message handling errors
    }
  }

  /**
   * Configure rate limits from config
   */
  private async configureRateLimits(tenantId: TenantId, rateLimitsConfig: unknown): Promise<void> {
    try {
      const config = rateLimitsConfig as {
        globalCooldown?: number;
        commands?: Record<
          string,
          {
            maxRequests: number;
            windowMs: number;
            scope: string[];
          }
        >;
        roles?: Record<
          string,
          {
            roleId: string;
            maxRequests: number;
            windowMs: number;
          }[]
        >;
      };

      // Set global cooldown
      if (config.globalCooldown) {
        await this.rateLimiter.setGlobalCooldown(tenantId, config.globalCooldown);
      }

      // Set command-specific limits
      if (config.commands) {
        for (const [commandName, limit] of Object.entries(config.commands)) {
          await this.rateLimiter.setCommandLimit(tenantId, commandName, {
            maxRequests: limit.maxRequests,
            windowMs: limit.windowMs,
            scope: limit.scope as ('user' | 'channel' | 'command' | 'global')[],
          });
        }
      }

      // Set role-based limits
      if (config.roles) {
        for (const [commandName, roleLimits] of Object.entries(config.roles)) {
          for (const roleLimit of roleLimits) {
            await this.rateLimiter.setRoleLimit(tenantId, commandName, roleLimit);
          }
        }
      }

      logger.info('Rate limits configured', { tenantId });
    } catch (error) {
      logger.error('Failed to configure rate limits', { tenantId, error });
      // Don't throw - rate limit configuration failure shouldn't prevent module load
    }
  }
}
