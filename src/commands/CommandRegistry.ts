import { TenantId } from '../types';
import { ICommandHandler } from './interfaces/ICommandHandler';
import { IAIService } from '../ai/interfaces/IAIService';
import { IOCRProcessor } from '../ocr/interfaces/IOCRProcessor';
import { IDocumentAnalyzer } from '../documents/interfaces/IDocumentAnalyzer';
import { ITicketSystem } from '../tickets/interfaces/ITicketSystem';
import { IScheduler } from '../scheduler/interfaces/IScheduler';

// Import static commands
import {
  HelpCommand,
  PingCommand,
  InfoCommand,
  ConfigCommand,
  WarnCommand,
  MuteCommand,
  KickCommand,
  BanCommand,
  ClearCommand,
} from './implementations';

// Import command classes
import {
  AskCommand,
  AnalyzeCommand,
  OCRCommand,
  DocumentCommand,
  TicketCommand,
  CloseCommand,
  AddCommand,
  RemoveCommand,
  ScheduleCommand,
  SchedulesCommand,
  CancelCommand,
} from './implementations';

import logger from '../utils/logger';

/**
 * Command Registry
 *
 * Manages registration of all bot commands with the CommandHandler.
 * Handles dependency injection for commands that require services.
 *
 * Requirements: 2.1, 2.2, 3.1, 4.1, 5.1, 7.2, 14.1, 15.1
 */
export class CommandRegistry {
  constructor(
    private commandHandler: ICommandHandler,
    private aiService: IAIService,
    private ocrProcessor: IOCRProcessor,
    private documentAnalyzer: IDocumentAnalyzer,
    private ticketSystem: ITicketSystem,
    private scheduler: IScheduler
  ) {}

  /**
   * Register all commands for a tenant
   * @param tenantId - Tenant identifier
   */
  registerAllCommands(tenantId: TenantId): void {
    logger.info('Registering commands for tenant', { tenantId });

    try {
      // Register utility commands
      this.registerUtilityCommands(tenantId);

      // Register moderation commands
      this.registerModerationCommands(tenantId);

      // Register AI commands
      this.registerAICommands(tenantId);

      // Register ticket commands
      this.registerTicketCommands(tenantId);

      // Register scheduling commands
      this.registerSchedulingCommands(tenantId);

      logger.info('All commands registered successfully', { tenantId });
    } catch (error) {
      logger.error('Failed to register commands', { tenantId, error });
      throw error;
    }
  }

  /**
   * Register utility commands
   */
  private registerUtilityCommands(tenantId: TenantId): void {
    this.commandHandler.registerCommand(tenantId, HelpCommand);
    this.commandHandler.registerCommand(tenantId, PingCommand);
    this.commandHandler.registerCommand(tenantId, InfoCommand);
    this.commandHandler.registerCommand(tenantId, ConfigCommand);

    logger.debug('Utility commands registered', { tenantId });
  }

  /**
   * Register moderation commands
   */
  private registerModerationCommands(tenantId: TenantId): void {
    this.commandHandler.registerCommand(tenantId, WarnCommand);
    this.commandHandler.registerCommand(tenantId, MuteCommand);
    this.commandHandler.registerCommand(tenantId, KickCommand);
    this.commandHandler.registerCommand(tenantId, BanCommand);
    this.commandHandler.registerCommand(tenantId, ClearCommand);

    logger.debug('Moderation commands registered', { tenantId });
  }

  /**
   * Register AI commands (with service injection)
   */
  private registerAICommands(tenantId: TenantId): void {
    // Create command instances with injected services
    const askCommand = new AskCommand(this.aiService);
    const analyzeCommand = new AnalyzeCommand(this.aiService);
    const ocrCommand = new OCRCommand(this.ocrProcessor);
    const documentCommand = new DocumentCommand(this.documentAnalyzer);

    // Register commands
    this.commandHandler.registerCommand(tenantId, askCommand.getCommand());
    this.commandHandler.registerCommand(tenantId, analyzeCommand.getCommand());
    this.commandHandler.registerCommand(tenantId, ocrCommand.getCommand());
    this.commandHandler.registerCommand(tenantId, documentCommand.getCommand());

    logger.debug('AI commands registered', { tenantId });
  }

  /**
   * Register ticket commands (with service injection)
   */
  private registerTicketCommands(tenantId: TenantId): void {
    // Create command instances with injected services
    const ticketCommand = new TicketCommand(this.ticketSystem);
    const closeCommand = new CloseCommand(this.ticketSystem);
    const addCommand = new AddCommand(this.ticketSystem);
    const removeCommand = new RemoveCommand(this.ticketSystem);

    // Register commands
    this.commandHandler.registerCommand(tenantId, ticketCommand.getCommand());
    this.commandHandler.registerCommand(tenantId, closeCommand.getCommand());
    this.commandHandler.registerCommand(tenantId, addCommand.getCommand());
    this.commandHandler.registerCommand(tenantId, removeCommand.getCommand());

    logger.debug('Ticket commands registered', { tenantId });
  }

  /**
   * Register scheduling commands (with service injection)
   */
  private registerSchedulingCommands(tenantId: TenantId): void {
    // Create command instances with injected services
    const scheduleCommand = new ScheduleCommand(this.scheduler);
    const schedulesCommand = new SchedulesCommand(this.scheduler);
    const cancelCommand = new CancelCommand(this.scheduler);

    // Register commands
    this.commandHandler.registerCommand(tenantId, scheduleCommand.getCommand());
    this.commandHandler.registerCommand(tenantId, schedulesCommand.getCommand());
    this.commandHandler.registerCommand(tenantId, cancelCommand.getCommand());

    logger.debug('Scheduling commands registered', { tenantId });
  }

  /**
   * Unregister all commands for a tenant
   * @param tenantId - Tenant identifier
   */
  unregisterAllCommands(tenantId: TenantId): void {
    logger.info('Unregistering commands for tenant', { tenantId });

    // List of all command names to unregister
    const commandNames = [
      // Utility
      'help',
      'ping',
      'info',
      'config',
      // Moderation
      'warn',
      'mute',
      'kick',
      'ban',
      'clear',
      // AI
      'ask',
      'analyze',
      'ocr',
      'document',
      // Tickets
      'ticket',
      'close',
      'add',
      'remove',
      // Scheduling
      'schedule',
      'schedules',
      'cancel',
    ];

    for (const commandName of commandNames) {
      try {
        this.commandHandler.unregisterCommand(tenantId, commandName);
      } catch (error) {
        logger.warn('Failed to unregister command', { tenantId, commandName, error });
      }
    }

    logger.info('All commands unregistered', { tenantId });
  }
}
