import { Command, CommandContext, CommandResult } from '../../interfaces/ICommandHandler';

export const NickCommand: Command = {
  name: 'nick',
  description: 'Change a user\'s nickname',
  aliases: ['nickname', 'setnick'],
  parameters: [
    { name: 'user', description: 'User mention or ID', type: 'user', required: true },
    { name: 'nickname', description: 'New nickname (or "reset" to remove)', type: 'string', required: true },
  ],
  permissions: [{ resource: 'members', action: 'manage' }],
  execute: async (context: CommandContext): Promise<CommandResult> => {
    const guild = context.message.guild;
    if (!guild) return { success: false, error: 'Server only command', executionTime: 0 };

    const userId = context.args[0]?.replace(/[<@!>]/g, '');
    const nickname = context.args.slice(1).join(' ');

    if (!nickname) return { success: false, error: 'Please provide a nickname or "reset"', executionTime: 0 };

    try {
      const member = await guild.members.fetch(userId).catch(() => null);
      if (!member) return { success: false, error: 'User not found', executionTime: 0 };

      const newNick = nickname.toLowerCase() === 'reset' ? null : nickname;
      await member.setNickname(newNick);

      const response = newNick
        ? `✏️ **${member.user.tag}**'s nickname changed to **${newNick}**`
        : `✏️ **${member.user.tag}**'s nickname has been reset`;

      return { success: true, response, executionTime: 0 };
    } catch {
      return { success: false, error: 'Failed to change nickname. Check bot permissions.', executionTime: 0 };
    }
  },
};
