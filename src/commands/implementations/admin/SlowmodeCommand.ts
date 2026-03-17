import { TextChannel } from 'discord.js';
import { Command, CommandContext, CommandResult } from '../../interfaces/ICommandHandler';

export const SlowmodeCommand: Command = {
  name: 'slowmode',
  description: 'Set slowmode delay for a channel (in seconds, 0 to disable)',
  aliases: ['slow'],
  parameters: [
    { name: 'seconds', description: 'Slowmode delay in seconds (0-21600)', type: 'number', required: true },
  ],
  permissions: [{ resource: 'channel', action: 'manage' }],
  execute: async (context: CommandContext): Promise<CommandResult> => {
    if (!context.guildId) return { success: false, error: 'Server only command', executionTime: 0 };

    const seconds = parseInt(context.args[0], 10);
    if (isNaN(seconds) || seconds < 0 || seconds > 21600) {
      return { success: false, error: 'Slowmode must be between 0 and 21600 seconds', executionTime: 0 };
    }

    try {
      const channel = context.message.channel as TextChannel;
      await channel.setRateLimitPerUser(seconds);

      const response = seconds === 0
        ? '⏱️ **Slowmode disabled** for this channel'
        : `⏱️ **Slowmode set to ${seconds} seconds** for this channel`;

      return { success: true, response, executionTime: 0 };
    } catch {
      return { success: false, error: 'Failed to set slowmode. Check bot permissions.', executionTime: 0 };
    }
  },
};
