import { Command, CommandContext, CommandResult } from '../../interfaces/ICommandHandler';
import { ITicketSystem } from '../../../tickets/interfaces/ITicketSystem';

/**
 * Add Command
 * Add a user to the current ticket
 *
 * Requirements: 15.1, 15.2
 */
export class AddCommand {
  constructor(private ticketSystem: ITicketSystem) {}

  getCommand(): Command {
    return {
      name: 'add',
      description: 'Add a user to the current ticket',
      aliases: ['add-user', 'invite'],
      parameters: [
        {
          name: 'user',
          description: 'User to add to the ticket (mention or ID)',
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
            error: 'Please mention a user to add',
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
          const canAdd =
            ticket.creator === context.userId ||
            member?.permissions.has('ManageChannels') ||
            false;

          if (!canAdd) {
            return {
              success: false,
              error: 'Only the ticket creator or support staff can add users',
              executionTime: Date.now() - startTime,
            };
          }

          // Check if user is already in the ticket
          if (ticket.participants.includes(userId)) {
            return {
              success: false,
              error: 'This user is already in the ticket',
              executionTime: Date.now() - startTime,
            };
          }

          // Add user to ticket
          await this.ticketSystem.addParticipant(context.tenantId, ticket.id, userId);

          const response = [
            '✅ **User Added**',
            '',
            `<@${userId}> has been added to this ticket.`,
          ].join('\n');

          return {
            success: true,
            response,
            executionTime: Date.now() - startTime,
          };
        } catch (error) {
          return {
            success: false,
            error: 'Failed to add user to ticket. Please try again later.',
            executionTime: Date.now() - startTime,
          };
        }
      },
    };
  }
}
