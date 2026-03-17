import { Command, CommandContext, CommandResult } from '../../interfaces/ICommandHandler';
import { ITicketSystem } from '../../../tickets/interfaces/ITicketSystem';

/**
 * Remove Command
 * Remove a user from the current ticket
 *
 * Requirements: 15.1, 15.2
 */
export class RemoveCommand {
  constructor(private ticketSystem: ITicketSystem) {}

  getCommand(): Command {
    return {
      name: 'remove',
      description: 'Remove a user from the current ticket',
      aliases: ['remove-user', 'kick-user'],
      parameters: [
        {
          name: 'user',
          description: 'User to remove from the ticket (mention or ID)',
          type: 'user',
          required: true,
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

        const userArg = context.args[0];
        if (!userArg) {
          return {
            success: false,
            error: 'Please mention a user to remove',
            executionTime: Date.now() - startTime,
          };
        }

        const userId = userArg.replace(/[<@!>]/g, '');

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

          // Check if user has permission (creator or support role)
          const member = context.message.member;
          const canRemove =
            ticket.creator === context.userId ||
            member?.permissions.has('ManageChannels') ||
            false;

          if (!canRemove) {
            return {
              success: false,
              error: 'Only the ticket creator or support staff can remove users',
              executionTime: Date.now() - startTime,
            };
          }

          // Cannot remove the ticket creator
          if (userId === ticket.creator) {
            return {
              success: false,
              error: 'Cannot remove the ticket creator',
              executionTime: Date.now() - startTime,
            };
          }

          // Check if user is in the ticket
          if (!ticket.participants.includes(userId)) {
            return {
              success: false,
              error: 'This user is not in the ticket',
              executionTime: Date.now() - startTime,
            };
          }

          // Remove user from ticket
          await this.ticketSystem.removeParticipant(context.tenantId, ticket.id, userId);

          const response = [
            '✅ **User Removed**',
            '',
            `<@${userId}> has been removed from this ticket.`,
          ].join('\n');

          return {
            success: true,
            response,
            executionTime: Date.now() - startTime,
          };
        } catch (error) {
          return {
            success: false,
            error: 'Failed to remove user from ticket. Please try again later.',
            executionTime: Date.now() - startTime,
          };
        }
      },
    };
  }
}
