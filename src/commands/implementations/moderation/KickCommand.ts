import { Command, CommandContext, CommandResult } from '../../interfaces/ICommandHandler';

/**
 * Kick Command
 * Kicks a user from the server
 *
 * Requirements: 7.2
 */
export const KickCommand: Command = {
  name: 'kick',
  description: 'Kick a user from the server',
  aliases: ['remove'],
  parameters: [
    {
      name: 'user',
      description: 'User to kick (mention or ID)',
      type: 'user',
      required: true,
    },
    {
      name: 'reason',
      description: 'Reason for the kick',
      type: 'string',
      required: false,
      default: 'No reason provided',
    },
  ],
  permissions: [
    {
      resource: 'moderation',
      action: 'kick',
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

      const member = await guild.members.fetch(userId);
      if (!member) {
        return {
          success: false,
          error: 'User not found in this server',
          executionTime: Date.now() - startTime,
        };
      }

      // Check if target is a moderator/admin
      if (member.permissions.has('Administrator') || member.permissions.has('KickMembers')) {
        return {
          success: false,
          error: 'Cannot kick moderators or administrators',
          executionTime: Date.now() - startTime,
        };
      }

      // Check if bot can kick this member
      if (!member.kickable) {
        return {
          success: false,
          error: 'Cannot kick this user. They may have a higher role than the bot.',
          executionTime: Date.now() - startTime,
        };
      }

      const userTag = member.user.tag;

      // Send DM before kicking
      try {
        await member.send(
          `👢 **You have been kicked**\n\nServer: **${guild.name}**\nReason: **${reason}**\n\nYou can rejoin using an invite link.`
        );
      } catch (error) {
        // User has DMs disabled
      }

      // Kick the member
      await member.kick(reason);

      const response = [
        '✅ **User Kicked**',
        '',
        `**User:** ${userTag}`,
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
        error: 'Failed to kick user. Please check permissions and try again.',
        executionTime: Date.now() - startTime,
      };
    }
  },
};
