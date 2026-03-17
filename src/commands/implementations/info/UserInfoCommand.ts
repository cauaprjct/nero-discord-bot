import { Command, CommandContext, CommandResult } from '../../interfaces/ICommandHandler';

export const UserInfoCommand: Command = {
  name: 'userinfo',
  description: 'Display information about a user',
  aliases: ['user', 'whois'],
  parameters: [
    { name: 'user', description: 'User mention or ID (default: yourself)', type: 'user', required: false },
  ],
  permissions: [],
  execute: async (context: CommandContext): Promise<CommandResult> => {
    const guild = context.message.guild;
    if (!guild) return { success: false, error: 'Server only command', executionTime: 0 };

    const userId = context.args[0]?.replace(/[<@!>]/g, '') || context.userId;
    const member = await guild.members.fetch(userId).catch(() => null);

    if (!member) return { success: false, error: 'User not found', executionTime: 0 };

    const user = member.user;
    const joined = `<t:${Math.floor((member.joinedTimestamp || 0) / 1000)}:R>`;
    const created = `<t:${Math.floor(user.createdTimestamp / 1000)}:R>`;
    const roles = member.roles.cache.filter((r) => r.id !== guild.id).map((r) => `<@&${r.id}>`).slice(0, 15);
    const isOwner = guild.ownerId === user.id;

    const response = [
      `👤 **${user.tag}**${isOwner ? ' 👑' : ''}`,
      '',
      `🆔 **ID:** ${user.id}`,
      `📅 **Account created:** ${created}`,
      `📥 **Joined server:** ${joined}`,
      `🎨 **Display color:** ${member.displayHexColor}`,
      `🤖 **Bot:** ${user.bot ? 'Yes' : 'No'}`,
      `🎭 **Roles (${roles.length}):** ${roles.join(', ') || 'None'}`,
      member.premiumSince ? `🚀 **Boosting since:** <t:${Math.floor(member.premiumSinceTimestamp! / 1000)}:R>` : '',
    ].filter(Boolean).join('\n');

    return { success: true, response, executionTime: 0 };
  },
};
