import { EmbedBuilder } from 'discord.js';
import { Command, CommandContext, CommandResult } from '../../commands/interfaces/ICommandHandler';
import { BroadcastService } from '../broadcast.service';

// !divulgacoes — Lists all broadcasts (active, paused, completed)
export function createDivulgacoesCommand(broadcastService: BroadcastService): Command {
  return {
    name: 'divulgacoes',
    description: 'Listar divulgações automáticas (Admin)',
    aliases: ['broadcasts', 'listdivulgar', 'ads'],
    parameters: [],
    permissions: [{ resource: 'broadcast', action: 'manage' }],
    rateLimit: { maxRequests: 3, windowMs: 15000, perUser: true },
    execute: async (context: CommandContext): Promise<CommandResult> => {
      const startTime = Date.now();

      if (!context.message.member?.permissions.has('Administrator')) {
        return { success: false, error: 'Apenas administradores.', executionTime: Date.now() - startTime };
      }

      try {
        const broadcasts = await broadcastService.listBroadcasts(context.tenantId);

        if (broadcasts.length === 0) {
          await context.message.reply('📢 Nenhuma divulgação criada. Use `!divulgar` para criar.');
          return { success: true, executionTime: Date.now() - startTime };
        }

        const statusEmoji: Record<string, string> = {
          active: '🟢', paused: '🟡', completed: '✅', failed: '🔴',
        };

        const lines = broadcasts.map((b, i) => {
          const emoji = statusEmoji[b.status] || '⚪';
          const channels = b.channelIds.map((c) => `<#${c}>`).join(', ');
          const lastExec = b.lastExecutedAt
            ? new Date(b.lastExecutedAt).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' })
            : 'Nunca';
          return [
            `${emoji} **${i + 1}. ${b.name}** — \`${b.id.substring(0, 8)}\``,
            `   📺 ${channels} | ⏰ \`${b.cronExpression}\` | 📊 ${b.executionCount}x | Último: ${lastExec}`,
          ].join('\n');
        });

        const embed = new EmbedBuilder()
          .setTitle('📢 Divulgações Automáticas')
          .setDescription(lines.join('\n\n'))
          .addFields(
            { name: '🟢 Ativas', value: broadcasts.filter((b) => b.status === 'active').length.toString(), inline: true },
            { name: '🟡 Pausadas', value: broadcasts.filter((b) => b.status === 'paused').length.toString(), inline: true },
            { name: '📊 Total', value: broadcasts.length.toString(), inline: true },
          )
          .setColor(0x00bfff)
          .setTimestamp()
          .setFooter({ text: '!pausar <id> • !retomar <id> • !divulgar para criar' });

        await context.message.reply({ embeds: [embed] });
        return { success: true, executionTime: Date.now() - startTime };
      } catch (error) {
        return { success: false, error: error instanceof Error ? error.message : 'Erro.', executionTime: Date.now() - startTime };
      }
    },
  };
}
