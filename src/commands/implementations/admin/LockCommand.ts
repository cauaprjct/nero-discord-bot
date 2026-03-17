import { TextChannel } from 'discord.js';
import { Command, CommandContext, CommandResult } from '../../interfaces/ICommandHandler';

export const LockCommand: Command = {
  name: 'lock',
  description: 'Lock a channel — prevents members from sending messages',
  aliases: ['lockdown'],
  parameters: [
    { name: 'reason', description: 'Reason for locking', type: 'string', required: false },
  ],
  permissions: [{ resource: 'channel', action: 'manage' }],
  execute: async (context: CommandContext): Promise<CommandResult> => {
    if (!context.guildId) return { success: false, error: 'Server only command', executionTime: 0 };

    const reason = context.args.join(' ') || 'No reason provided';

    try {
      const channel = context.message.channel as TextChannel;
      await channel.permissionOverwrites.edit(context.guildId, {
        SendMessages: false,
      });

      return {
        success: true,
        response: `🔒 **Channel locked**\n\nReason: ${reason}\nBy: ${context.message.author.tag}`,
        executionTime: 0,
      };
    } catch {
      return { success: false, error: 'Failed to lock channel. Check bot permissions.', executionTime: 0 };
    }
  },
};
