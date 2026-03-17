import { EmbedBuilder } from 'discord.js';
import { Command, CommandContext, CommandResult } from '../../commands/interfaces/ICommandHandler';
import { WhitelistService } from '../whitelist.service';

/**
 * !unwl Command
 *
 * Removes a user from the whitelist (unlinks Roblox account).
 * Users can unlink themselves; admins can unlink anyone.
 *
 * Usage:
 *   !unwl            — desvincula você mesmo
 *   !unwl @user      — desvincula outro usuário (admin)
 */
export function createUnwlCommand(whitelistService: WhitelistService): Command {
  return {
    name: 'unwl',
    description: 'Remover verificação Roblox',
    aliases: ['unwhitelist', 'unlink', 'desvincular'],
    parameters: [
      { name: 'usuario', description: 'Menção do usuário (opcional, admin)', type: 'user', required: false },
    ],
    permissions: [],
    rateLimit: { maxRequests: 3, windowMs: 30000, perUser: true },
    execute: async (context: CommandContext): Promise<CommandResult> => {
      const startTime = Date.now();

      // Determine target user
      let targetMember = context.message.member;
      const mentionedUser = context.message.mentions.members?.first();

      if (mentionedUser) {
        // Only admins can unlink others
        if (!context.message.member?.permissions.has('Administrator')) {
          return {
            success: false,
            error: 'Apenas administradores podem desvincular outros usuários.',
            executionTime: Date.now() - startTime,
          };
        }
        targetMember = mentionedUser;
      }

      if (!targetMember) {
        return {
          success: false,
          error: 'Não foi possível identificar o usuário.',
          executionTime: Date.now() - startTime,
        };
      }

      try {
        const removed = await whitelistService.unverifyUser(context.tenantId, targetMember);

        if (!removed) {
          return {
            success: false,
            error: `${targetMember.id === context.userId ? 'Você não está' : `<@${targetMember.id}> não está`} verificado(a).`,
            executionTime: Date.now() - startTime,
          };
        }

        const embed = new EmbedBuilder()
          .setTitle('🔓 Verificação Removida')
          .setDescription(
            targetMember.id === context.userId
              ? 'Sua conta Roblox foi desvinculada com sucesso.'
              : `A verificação de <@${targetMember.id}> foi removida.`
          )
          .setColor(0xff6600)
          .setTimestamp()
          .setFooter({ text: 'Nero Bot • Whitelist Roblox' });

        await context.message.reply({ embeds: [embed] });

        return { success: true, executionTime: Date.now() - startTime };
      } catch (error) {
        return {
          success: false,
          error: error instanceof Error ? error.message : 'Erro ao remover verificação.',
          executionTime: Date.now() - startTime,
        };
      }
    },
  };
}
