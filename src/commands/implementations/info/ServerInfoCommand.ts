import { Command, CommandContext, CommandResult } from '../../interfaces/ICommandHandler';

export const ServerInfoCommand: Command = {
  name: 'serverinfo',
  description: 'Display detailed server information',
  aliases: ['server', 'guild'],
  parameters: [],
  permissions: [],
  execute: async (context: CommandContext): Promise<CommandResult> => {
    const guild = context.message.guild;
    if (!guild) {
      return { success: false, error: 'This command can only be used in a server', executionTime: 0 };
    }

    const owner = await guild.fetchOwner().catch(() => null);
    const channels = guild.channels.cache;
    const textChannels = channels.filter((c) => c.type === 0).size;
    const voiceChannels = channels.filter((c) => c.type === 2).size;
    const categories = channels.filter((c) => c.type === 4).size;
    const roles = guild.roles.cache.size - 1; // exclude @everyone
    const emojis = guild.emojis.cache.size;
    const boosts = guild.premiumSubscriptionCount || 0;
    const created = `<t:${Math.floor(guild.createdTimestamp / 1000)}:R>`;

    const response = [
      `🏠 **${guild.name}**`,
      '',
      `👑 **Owner:** ${owner?.user.tag || 'Unknown'}`,
      `🆔 **ID:** ${guild.id}`,
      `📅 **Created:** ${created}`,
      `👥 **Members:** ${guild.memberCount}`,
      `💬 **Text Channels:** ${textChannels}`,
      `🔊 **Voice Channels:** ${voiceChannels}`,
      `📁 **Categories:** ${categories}`,
      `🎭 **Roles:** ${roles}`,
      `😀 **Emojis:** ${emojis}`,
      `🚀 **Boosts:** ${boosts} (Level ${guild.premiumTier})`,
      `🔒 **Verification:** ${guild.verificationLevel}`,
    ].join('\n');

    return { success: true, response, executionTime: 0 };
  },
};
