import { Command, CommandContext, CommandResult } from '../../interfaces/ICommandHandler';
import { ITicketSystem } from '../../../tickets/interfaces/ITicketSystem';

/**
 * Ticket Command
 * Open a new support ticket
 *
 * Requirements: 15.1, 15.2
 */
export class TicketCommand {
  constructor(private ticketSystem: ITicketSystem) {}

  getCommand(): Command {
    return {
      name: 'ticket',
      description: 'Open a new support ticket',
      aliases: ['support', 'help-ticket'],
      parameters: [
        {
          name: 'category',
          description: 'Ticket category (e.g., general, technical, billing)',
          type: 'string',
          required: true,
        },
        {
          name: 'message',
          description: 'Initial message describing your issue',
          type: 'string',
          required: true,
        },
      ],
      permissions: [],
      execute: async (context: CommandContext): Promise<CommandResult> => {
        const startTime = Date.now();

        if (!context.guildId) {
          return {
            success: false,
            error: 'Tickets can only be created in a server',
            executionTime: Date.now() - startTime,
          };
        }

        const category = context.args[0];
        const message = context.args.slice(1).join(' ');

        if (!message || message.trim().length === 0) {
          return {
            success: false,
            error: 'Please provide a message describing your issue',
            executionTime: Date.now() - startTime,
          };
        }

        try {
          // Create ticket
          const ticket = await this.ticketSystem.createTicket(
            context.tenantId,
            context.userId,
            category,
            message
          );

          const response = [
            '🎫 **Ticket Created**',
            '',
            `**Ticket #${ticket.ticketNumber}**`,
            `**Category:** ${ticket.category}`,
            `**Channel:** <#${ticket.channelId}>`,
            '',
            'A support team member will assist you shortly.',
            'Please check the ticket channel for updates.',
          ].join('\n');

          return {
            success: true,
            response,
            executionTime: Date.now() - startTime,
          };
        } catch (error) {
          return {
            success: false,
            error: 'Failed to create ticket. Please try again later or contact an administrator.',
            executionTime: Date.now() - startTime,
          };
        }
      },
    };
  }
}
