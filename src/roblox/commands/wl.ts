import { EmbedBuilder } from 'discord.js';
import { Command, CommandContext, CommandResult } from '../../commands/interfaces/ICommandHandler';
import { WhitelistService } from '../whitelist.service';

/**
 * !wl Command (Admin)
 *
 * Force-whitelists a user with a Roblox account, bypassing anti-alt checks.
 *
 * Usage: !wl @user <roblox_username>
 */
export function createWlCommand(whitelistService: WhitelistService): Command {
  return {
    name: 'wl',
    description: 'Adicionar usuário à whitelist Roblox (Admin)',
    aliases: ['whitelist', 'forcelink'],
    parameters: [
      { name: 'usuario', description: 'Menção do usuário Discord', type: 'user', required: true },
      { name: 'roblox_username', description: 'Nome de usuário no Roblox', type: 'string', required: true },
    ],
    permissions: [{ resource: 'roblox', action: 'manage' }],
    rateLimit: { maxRequests: 5, windowMs: 30000, perUser: true },
    execute: async (context: CommandContext): Promise<CommandResult> => {
      const startTime = Date.now();

      if (!context.message.member?.permissions.has('Administrator')) {
        return {
          success: false,
          error: 'Apenas administradores podem usar este comando.',
          executionTime: Date.now() - startTime,
        };
      }

      if (context.args.length < 2) {
        return {
          success: false,
          error: 'Use: `!wl @usuario <roblox_username>`',
          executionTime: Date.now() - startTime,
        };
      }

      const mentionedUser = context.message.mentions.members?.first();
      if (!mentionedUser) {
        return {
          success: false,
          error: 'Mencione o usuário Discord. Exemplo: `!wl @user RobloxName`',
          executionTime: Date.now() - startTime,
        };
      }

      const robloxUsername = context.args[1];

      try {
        const result = await whitelistService.forceWhitelist(
          context.tenantId,
          mentionedUser,
          robloxUsername
        );

        if (!result.success) {
          return {
            success: false,
            error: result.error || 'Falha ao adicionar à whitelist.',
            executionTime: Date.now() - startTime,
          };
        }

        const embed = new EmbedBuilder()
          .setTitle('✅ Whitelist Adicionada')
          .setDescription(`<@${mentionedUser.id}> foi vinculado à conta Roblox **${result.verification!.robloxUsername}**.`)
          .addFields(
            { name: 'Discord', value: mentionedUser.user.tag, inline: true },
            { name: 'Roblox', value: result.verification!.robloxUsername, inline: true },
            { name: 'Roblox ID', value: result.verification!.robloxUserId.toString(), inline: true },
          )
          .setColor(0x00ff00)
          .setTimestamp()
          .setFooter({ text: 'Nero Bot • Whitelist Roblox' });

        await context.message.reply({ embeds: [embed] });

        return { success: true, executionTime: Date.now() - startTime };
      } catch (error) {
        return {
          success: false,
          error: error instanceof Error ? error.message : 'Erro ao adicionar whitelist.',
          executionTime: Date.now() - startTime,
        };
      }
    },
  };
}
