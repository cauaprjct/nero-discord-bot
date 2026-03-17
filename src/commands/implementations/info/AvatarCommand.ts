import { Command, CommandContext, CommandResult } from '../../interfaces/ICommandHandler';

export const AvatarCommand: Command = {
  name: 'avatar',
  description: 'Display a user\'s avatar in full size',
  aliases: ['av', 'pfp'],
  parameters: [
    { name: 'user', description: 'User mention or ID (default: yourself)', type: 'user', required: false },
  ],
  permissions: [],
  execute: async (context: CommandContext): Promise<CommandResult> => {
    const guild = context.message.guild;
    const userId = context.args[0]?.replace(/[<@!>]/g, '') || context.userId;

    let user = context.message.author;
    if (userId !== context.userId) {
      const fetched = await context.message.client.users.fetch(userId).catch(() => null);
      if (!fetched) return { success: false, error: 'User not found', executionTime: 0 };
      user = fetched;
    }

    const avatarUrl = user.displayAvatarURL({ size: 1024, extension: 'png' });
    const member = guild ? await guild.members.fetch(userId).catch(() => null) : null;
    const serverAvatar = member?.displayAvatarURL({ size: 1024, extension: 'png' });

    const lines = [`🖼️ **Avatar de ${user.tag}**`, '', `🌐 **Global:** ${avatarUrl}`];
    if (serverAvatar && serverAvatar !== avatarUrl) {
      lines.push(`🏠 **Server:** ${serverAvatar}`);
    }

    return { success: true, response: lines.join('\n'), executionTime: 0 };
  },
};
