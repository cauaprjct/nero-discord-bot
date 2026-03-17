import { Command, CommandContext, CommandResult } from '../../interfaces/ICommandHandler';

export const RoleInfoCommand: Command = {
  name: 'roleinfo',
  description: 'Display information about a role',
  aliases: ['role'],
  parameters: [
    { name: 'role', description: 'Role mention or ID', type: 'role', required: true },
  ],
  permissions: [],
  execute: async (context: CommandContext): Promise<CommandResult> => {
    const guild = context.message.guild;
    if (!guild) return { success: false, error: 'Server only command', executionTime: 0 };

    const roleId = context.args[0]?.replace(/[<@&>]/g, '');
    const role = guild.roles.cache.get(roleId);

    if (!role) return { success: false, error: 'Role not found', executionTime: 0 };

    const members = role.members.size;
    const created = `<t:${Math.floor(role.createdTimestamp / 1000)}:R>`;
    const perms = role.permissions.toArray().slice(0, 10).join(', ') || 'None';

    const response = [
      `🎭 **${role.name}**`,
      '',
      `🆔 **ID:** ${role.id}`,
      `🎨 **Color:** ${role.hexColor}`,
      `👥 **Members:** ${members}`,
      `📅 **Created:** ${created}`,
      `📌 **Position:** ${role.position}`,
      `🔔 **Mentionable:** ${role.mentionable ? 'Yes' : 'No'}`,
      `📊 **Hoisted:** ${role.hoist ? 'Yes' : 'No'}`,
      `🤖 **Managed:** ${role.managed ? 'Yes' : 'No'}`,
      `🔑 **Permissions:** ${perms}`,
    ].join('\n');

    return { success: true, response, executionTime: 0 };
  },
};
