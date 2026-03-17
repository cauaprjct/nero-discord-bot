import { Command, CommandContext, CommandResult } from '../../interfaces/ICommandHandler';
import { ITicketSystem } from '../../../tickets/interfaces/ITicketSystem';

/**
 * Close Command
 * Close a support ticket
 *
 * Requirements: 15.1, 15.2
 */
export class CloseCommand {
  constructor(private ticketSystem: ITicketSystem) {}

  getCommand(): Command {
    return {
      name: 'close',
      description: 'Close the current support ticket',
      aliases: ['close-ticket', 'resolve'],
      parameters: [
        {
          name: 'reason',
          description: 'Reason for closing the ticket',
          type: 'string',
          required: false,
          default: 'Resolved',
        },
      ],
      permissions: [],
      execute: async (context: CommandContext): Promise<CommandResult> => {
        const startTime = Date.now();

        if (!context.guildId) {
          return {
            success: false,
            error: 'This command can only be used in a server',
            executionTime: Date.now() - startTime,
          };
        }

        const reason = context.args.join(' ') || 'Resolved';

        try {
          // Get all tickets for this tenant
          const tickets = await this.ticketSystem.listTickets(context.tenantId, {
            status: 'open',
          });

          // Find ticket for current channel
          const ticket = tickets.find((t) => t.channelId === context.channelId);

          if (!ticket) {
            return {
              success: false,
              error: 'This is not a ticket channel',
              executionTime: Date.now() - startTime,
            };
          }

          // Check if user has permission to close (creator or support role)
          const member = context.message.member;
          const canClose =
            ticket.creator === context.userId ||
            member?.permissions.has('ManageChannels') ||
            false;

          if (!canClose) {
            return {
              success: false,
              error: 'Only the ticket creator or support staff can close this ticket',
              executionTime: Date.now() - startTime,
            };
          }

          // Close the ticket
          await this.ticketSystem.closeTicket(
            context.tenantId,
            ticket.id,
            context.userId,
            reason
          );

          const response = [
            '✅ **Ticket Closed**',
            '',
            `**Ticket #${ticket.ticketNumber}**`,
            `**Reason:** ${reason}`,
            `**Closed by:** ${context.message.author.tag}`,
            '',
            'This channel will be archived and deleted in 10 seconds.',
            'Thank you for using our support system!',
          ].join('\n');

          return {
            success: true,
            response,
            executionTime: Date.now() - startTime,
          };
        } catch (error) {
          return {
            success: false,
            error: 'Failed to close ticket. Please try again later.',
            executionTime: Date.now() - startTime,
          };
        }
      },
    };
  }
}
