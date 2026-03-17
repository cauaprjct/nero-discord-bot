import { Command, CommandContext, CommandResult } from '../../interfaces/ICommandHandler';

export const BannerCommand: Command = {
  name: 'banner',
  description: 'Display a user\'s profile banner',
  aliases: ['userbanner'],
  parameters: [
    { name: 'user', description: 'User mention or ID (default: yourself)', type: 'user', required: false },
  ],
  permissions: [],
  execute: async (context: CommandContext): Promise<CommandResult> => {
    const userId = context.args[0]?.replace(/[<@!>]/g, '') || context.userId;
    const user = await context.message.client.users.fetch(userId, { force: true }).catch(() => null);

    if (!user) return { success: false, error: 'User not found', executionTime: 0 };

    const bannerUrl = user.bannerURL({ size: 1024, extension: 'png' });

    if (!bannerUrl) {
      return { success: true, response: `🖼️ **${user.tag}** does not have a banner set.`, executionTime: 0 };
    }

    return {
      success: true,
      response: `🖼️ **Banner de ${user.tag}**\n\n${bannerUrl}`,
      executionTime: 0,
    };
  },
};
