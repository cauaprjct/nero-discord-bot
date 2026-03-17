import { Command, CommandContext, CommandResult } from '../../interfaces/ICommandHandler';

/**
 * Mute Command
 * Temporarily mutes a user (timeout)
 *
 * Requirements: 7.2
 */
export const MuteCommand: Command = {
  name: 'mute',
  description: 'Mute a user for a specified duration',
  aliases: ['timeout', 'silence'],
  parameters: [
    {
      name: 'user',
      description: 'User to mute (mention or ID)',
      type: 'user',
      required: true,
    },
    {
      name: 'duration',
      description: 'Duration in minutes (default: 10)',
      type: 'number',
      required: false,
      default: 10,
    },
    {
      name: 'reason',
      description: 'Reason for the mute',
      type: 'string',
      required: false,
      default: 'No reason provided',
    },
  ],
  permissions: [
    {
      resource: 'moderation',
      action: 'mute',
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
    const duration = context.args[1] ? parseInt(context.args[1]) : 10;
    const reason = context.args.slice(2).join(' ') || 'No reason provided';

    // Validate duration
    if (isNaN(duration) || duration < 1 || duration > 40320) {
      // Max 28 days
      return {
        success: false,
        error: 'Duration must be between 1 and 40320 minutes (28 days)',
        executionTime: Date.now() - startTime,
      };
    }

    try {
      const guild = context.message.guild;
      if (!guild) {
        return {
          success: false,
          error: 'Could not access server information',
          executionTime: Date.now() - startTime,
        };
      }

      const member = await guild.members.fetch(userId);
      if (!member) {
        return {
          success: false,
          error: 'User not found in this server',
          executionTime: Date.now() - startTime,
        };
      }

      // Check if target is a moderator/admin
      if (member.permissions.has('Administrator') || member.permissions.has('ModerateMembers')) {
        return {
          success: false,
          error: 'Cannot mute moderators or administrators',
          executionTime: Date.now() - startTime,
        };
      }

      // Apply timeout
      await member.timeout(duration * 60 * 1000, reason);

      // Send DM to user
      try {
        await member.send(
          `🔇 **You have been muted**\n\nServer: **${guild.name}**\nDuration: **${duration} minutes**\nReason: **${reason}**`
        );
      } catch (error) {
        // User has DMs disabled
      }

      const response = [
        '✅ **User Muted**',
        '',
        `**User:** ${member.user.tag}`,
        `**Duration:** ${duration} minutes`,
        `**Reason:** ${reason}`,
        `**Moderator:** ${context.message.author.tag}`,
      ].join('\n');

      return {
        success: true,
        response,
        executionTime: Date.now() - startTime,
      };
    } catch (error) {
      return {
        success: false,
        error: 'Failed to mute user. Please check permissions and try again.',
        executionTime: Date.now() - startTime,
      };
    }
  },
};
