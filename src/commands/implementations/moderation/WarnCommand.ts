import { Command, CommandContext, CommandResult } from '../../interfaces/ICommandHandler';

/**
 * Warn Command
 * Issues a warning to a user
 *
 * Requirements: 7.2
 */
export const WarnCommand: Command = {
  name: 'warn',
  description: 'Issue a warning to a user',
  aliases: ['warning'],
  parameters: [
    {
      name: 'user',
      description: 'User to warn (mention or ID)',
      type: 'user',
      required: true,
    },
    {
      name: 'reason',
      description: 'Reason for the warning',
      type: 'string',
      required: true,
    },
  ],
  permissions: [
    {
      resource: 'moderation',
      action: 'warn',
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

    // Extract user ID from mention or direct ID
    const userArg = context.args[0];
    const userId = userArg.replace(/[<@!>]/g, '');
    const reason = context.args.slice(1).join(' ');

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
          error: 'Cannot warn moderators or administrators',
          executionTime: Date.now() - startTime,
        };
      }

      // Send DM to user
      try {
        await member.send(
          `⚠️ **Warning**\n\nYou have been warned in **${guild.name}**\n**Reason:** ${reason}\n\nPlease review the server rules to avoid further action.`
        );
      } catch (error) {
        // User has DMs disabled, continue anyway
      }

      // Log the warning (in real implementation, this would use AuditLogger)
      const response = [
        '✅ **Warning Issued**',
        '',
        `**User:** ${member.user.tag}`,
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
        error: 'Failed to warn user. Please check permissions and try again.',
        executionTime: Date.now() - startTime,
      };
    }
  },
};
