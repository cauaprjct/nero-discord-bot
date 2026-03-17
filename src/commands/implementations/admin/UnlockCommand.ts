import { TextChannel } from 'discord.js';
import { Command, CommandContext, CommandResult } from '../../interfaces/ICommandHandler';

export const UnlockCommand: Command = {
  name: 'unlock',
  description: 'Unlock a channel — allows members to send messages again',
  aliases: [],
  parameters: [],
  permissions: [{ resource: 'channel', action: 'manage' }],
  execute: async (context: CommandContext): Promise<CommandResult> => {
    if (!context.guildId) return { success: false, error: 'Server only command', executionTime: 0 };

    try {
      const channel = context.message.channel as TextChannel;
      await channel.permissionOverwrites.edit(context.guildId, {
        SendMessages: null,
      });

      return {
        success: true,
        response: `🔓 **Channel unlocked** by ${context.message.author.tag}`,
        executionTime: 0,
      };
    } catch {
      return { success: false, error: 'Failed to unlock channel. Check bot permissions.', executionTime: 0 };
    }
  },
};
