import { EmbedBuilder } from 'discord.js';
import { Command, CommandContext, CommandResult } from '../../commands/interfaces/ICommandHandler';
import { WhitelistService } from '../whitelist.service';

/**
 * !listwl Command (Admin)
 *
 * Lists all verified users in the server.
 *
 * Usage:
 *   !listwl             — lista os 20 primeiros
 *   !listwl <página>    — lista com paginação
 */
export function createListWlCommand(whitelistService: WhitelistService): Command {
  return {
    name: 'listwl',
    description: 'Listar usuários verificados (Admin)',
    aliases: ['listwhitelist', 'verificados', 'wllist'],
    parameters: [
      { name: 'pagina', description: 'Número da página (padrão: 1)', type: 'number', required: false },
    ],
    permissions: [{ resource: 'roblox', action: 'manage' }],
    rateLimit: { maxRequests: 3, windowMs: 15000, perUser: true },
    execute: async (context: CommandContext): Promise<CommandResult> => {
      const startTime = Date.now();

      if (!context.message.member?.permissions.has('Administrator')) {
        return {
          success: false,
          error: 'Apenas administradores podem listar verificações.',
          executionTime: Date.now() - startTime,
        };
      }

      try {
        const page = Math.max(1, parseInt(context.args[0] || '1', 10));
        const perPage = 20;
        const offset = (page - 1) * perPage;

        const { verifications, total } = await whitelistService.listVerifications(
          context.tenantId,
          perPage,
          offset
        );

        if (total === 0) {
          await context.message.reply('📋 Nenhum usuário verificado ainda.');
          return { success: true, executionTime: Date.now() - startTime };
        }

        const totalPages = Math.ceil(total / perPage);

        const lines = verifications.map((v, i) => {
          const num = offset + i + 1;
          const date = v.verifiedAt
            ? new Date(v.verifiedAt).toLocaleDateString('pt-BR')
            : '—';
          return `**${num}.** <@${v.discordUserId}> → \`${v.robloxUsername}\` (ID: ${v.robloxUserId}) | ${date}`;
        });

        const embed = new EmbedBuilder()
          .setTitle('📋 Usuários Verificados')
          .setDescription(lines.join('\n'))
          .addFields(
            { name: 'Total', value: total.toString(), inline: true },
            { name: 'Página', value: `${page}/${totalPages}`, inline: true },
          )
          .setColor(0x00bfff)
          .setTimestamp()
          .setFooter({ text: `Nero Bot • Use !listwl <página> para navegar` });

        await context.message.reply({ embeds: [embed] });

        return { success: true, executionTime: Date.now() - startTime };
      } catch (error) {
        return {
          success: false,
          error: error instanceof Error ? error.message : 'Erro ao listar verificações.',
          executionTime: Date.now() - startTime,
        };
      }
    },
  };
}
