import { Command, CommandContext, CommandResult } from '../../interfaces/ICommandHandler';

/**
 * Ban Command
 * Bans a user from the server
 *
 * Requirements: 7.2
 */
export const BanCommand: Command = {
  name: 'ban',
  description: 'Ban a user from the server',
  aliases: ['banish'],
  parameters: [
    {
      name: 'user',
      description: 'User to ban (mention or ID)',
      type: 'user',
      required: true,
    },
    {
      name: 'reason',
      description: 'Reason for the ban',
      type: 'string',
      required: false,
      default: 'No reason provided',
    },
  ],
  permissions: [
    {
      resource: 'moderation',
      action: 'ban',
    },
  ],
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
    const userId = userArg.replace(/[<@!>]/g, '');
    const reason = context.args.slice(1).join(' ') || 'No reason provided';

    try {
      const guild = context.message.guild;
      if (!guild) {
        return {
          success: false,
          error: 'Could not access server information',
          executionTime: Date.now() - startTime,
        };
      }

      const member = await guild.members.fetch(userId).catch(() => null);

      // Check if member exists and has protected permissions
      if (member) {
        if (member.permissions.has('Administrator') || member.permissions.has('BanMembers')) {
          return {
            success: false,
            error: 'Cannot ban moderators or administrators',
            executionTime: Date.now() - startTime,
          };
        }

        if (!member.bannable) {
          return {
            success: false,
            error: 'Cannot ban this user. They may have a higher role than the bot.',
            executionTime: Date.now() - startTime,
          };
        }

        // Send DM before banning
        try {
          await member.send(
            `🔨 **You have been banned**\n\nServer: **${guild.name}**\nReason: **${reason}**\n\nThis ban is permanent unless appealed.`
          );
        } catch (error) {
          // User has DMs disabled
        }
      }

      // Ban the user (works even if they're not in the server)
      await guild.members.ban(userId, { reason, deleteMessageSeconds: 86400 }); // Delete 1 day of messages

      const response = [
        '✅ **User Banned**',
        '',
        `**User ID:** ${userId}`,
        `**Reason:** ${reason}`,
        `**Moderator:** ${context.message.author.tag}`,
        '',
        '🗑️ Messages from the last 24 hours have been deleted',
      ].join('\n');

      return {
        success: true,
        response,
        executionTime: Date.now() - startTime,
      };
    } catch (error) {
      return {
        success: false,
        error: 'Failed to ban user. Please check permissions and try again.',
        executionTime: Date.now() - startTime,
      };
    }
  },
};
