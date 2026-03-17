import { TextChannel } from 'discord.js';
import { Command, CommandContext, CommandResult } from '../../interfaces/ICommandHandler';

export const AnnounceCommand: Command = {
  name: 'announce',
  description: 'Send an announcement embed to a channel',
  aliases: ['anuncio', 'say'],
  parameters: [
    { name: 'channel', description: 'Target channel', type: 'channel', required: true },
    { name: 'message', description: 'Announcement message', type: 'string', required: true },
  ],
  permissions: [{ resource: 'channel', action: 'manage' }],
  execute: async (context: CommandContext): Promise<CommandResult> => {
    if (!context.guildId) return { success: false, error: 'Server only command', executionTime: 0 };

    const channelId = context.args[0]?.replace(/[<#>]/g, '');
    const text = context.args.slice(1).join(' ');

    if (!text) return { success: false, error: 'Please provide a message', executionTime: 0 };

    try {
      const channel = context.message.guild?.channels.cache.get(channelId) as TextChannel | undefined;
      if (!channel || !('send' in channel)) {
        return { success: false, error: 'Invalid text channel', executionTime: 0 };
      }

      await channel.send({
        embeds: [{
          title: '📢 Announcement',
          description: text,
          color: 0x5865F2,
          footer: { text: `By ${context.message.author.tag}` },
          timestamp: new Date().toISOString(),
        }],
      });

      return { success: true, response: `✅ Announcement sent to <#${channelId}>`, executionTime: 0 };
    } catch {
      return { success: false, error: 'Failed to send announcement', executionTime: 0 };
    }
  },
};
