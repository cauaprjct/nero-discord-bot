import { EmbedBuilder } from 'discord.js';
import { Command, CommandContext, CommandResult } from '../../commands/interfaces/ICommandHandler';
import { SaleService } from '../sale.service';

/**
 * !vendas Command (Admin)
 *
 * Displays sales reports and statistics.
 *
 * Usage:
 *   !vendas              — relatório do mês
 *   !vendas dia          — relatório do dia
 *   !vendas semana       — relatório da semana
 *   !vendas mes          — relatório do mês
 *   !vendas ano          — relatório do ano
 *   !vendas total        — relatório total
 */
export function createVendasCommand(saleService: SaleService): Command {
  return {
    name: 'vendas',
    description: 'Relatório de vendas (Admin)',
    aliases: ['sales', 'relatorio', 'faturamento'],
    parameters: [
      {
        name: 'periodo',
        description: 'Período: dia, semana, mes, ano, total (padrão: mes)',
        type: 'string',
        required: false,
      },
    ],
    permissions: [{ resource: 'store', action: 'manage' }],
    rateLimit: { maxRequests: 3, windowMs: 15000, perUser: true },
    timeout: 10000,
    execute: async (context: CommandContext): Promise<CommandResult> => {
      const startTime = Date.now();
      const tenantId = context.tenantId;

      if (!context.message.member?.permissions.has('Administrator')) {
        return {
          success: false,
          error: 'Apenas administradores podem ver relatórios de vendas.',
          executionTime: Date.now() - startTime,
        };
      }

      try {
        const periodArg = context.args[0]?.toLowerCase() || 'mes';
        const periodMap: Record<string, 'day' | 'week' | 'month' | 'year' | 'all'> = {
          dia: 'day',
          day: 'day',
          hoje: 'day',
          semana: 'week',
          week: 'week',
          mes: 'month',
          month: 'month',
          ano: 'year',
          year: 'year',
          total: 'all',
          all: 'all',
          tudo: 'all',
        };

        const period = periodMap[periodArg] || 'month';
        const periodLabel = getPeriodLabel(period);

        const stats = await saleService.getStatistics(tenantId, { period });

        // Main stats embed
        const mainEmbed = new EmbedBuilder()
          .setTitle(`📊 Relatório de Vendas — ${periodLabel}`)
          .setColor(0x00bfff)
          .setTimestamp()
          .setFooter({ text: 'Nero Bot • Relatório de Vendas' });

        // Revenue section
        mainEmbed.addFields(
          {
            name: '💰 Faturamento Total',
            value: `**R$ ${stats.totalRevenue.toFixed(2)}**`,
            inline: true,
          },
          {
            name: '🛒 Total de Vendas',
            value: stats.totalSales.toString(),
            inline: true,
          },
          {
            name: '💵 Ticket Médio',
            value: `R$ ${stats.averageOrderValue.toFixed(2)}`,
            inline: true,
          },
        );

        // Status breakdown
        mainEmbed.addFields(
          {
            name: '✅ Entregues',
            value: stats.completedSales.toString(),
            inline: true,
          },
          {
            name: '⏳ Pendentes',
            value: stats.pendingSales.toString(),
            inline: true,
          },
          {
            name: '❌ Canceladas',
            value: stats.cancelledSales.toString(),
            inline: true,
          },
        );

        // Conversion rate
        if (stats.totalSales > 0) {
          const conversionRate = ((stats.completedSales / stats.totalSales) * 100).toFixed(1);
          mainEmbed.addFields({
            name: '📈 Taxa de Conversão',
            value: `${conversionRate}%`,
            inline: true,
          });
        }

        const embeds = [mainEmbed];

        // Top products embed
        if (stats.topProducts.length > 0) {
          const topProductsEmbed = new EmbedBuilder()
            .setTitle('🏆 Produtos Mais Vendidos')
            .setColor(0xffd700);

          const topLines = stats.topProducts.slice(0, 10).map((p, i) => {
            const medal = i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : `${i + 1}.`;
            return `${medal} **${p.productName}** — ${p.count} venda(s) | R$ ${p.revenue.toFixed(2)}`;
          });

          topProductsEmbed.setDescription(topLines.join('\n'));
          embeds.push(topProductsEmbed);
        }

        // Sales by day chart (text-based) for last 7 days
        if (stats.salesByDay.length > 0) {
          const dayEmbed = new EmbedBuilder()
            .setTitle('📅 Vendas por Dia (últimos 7 dias)')
            .setColor(0x9966ff);

          const maxRevenue = Math.max(...stats.salesByDay.map((d) => d.revenue));
          const dayLines = stats.salesByDay.slice(0, 7).map((d) => {
            const barLength = maxRevenue > 0
              ? Math.round((d.revenue / maxRevenue) * 10)
              : 0;
            const bar = '█'.repeat(barLength) + '░'.repeat(10 - barLength);
            const dateStr = new Date(d.date).toLocaleDateString('pt-BR', {
              day: '2-digit',
              month: '2-digit',
            });
            return `\`${dateStr}\` ${bar} ${d.count} venda(s) • R$ ${d.revenue.toFixed(2)}`;
          });

          dayEmbed.setDescription(dayLines.join('\n'));
          embeds.push(dayEmbed);
        }

        await context.message.reply({ embeds: embeds.slice(0, 10) });

        return {
          success: true,
          executionTime: Date.now() - startTime,
        };
      } catch (error) {
        const errorMsg = error instanceof Error ? error.message : 'Erro ao gerar relatório';
        return {
          success: false,
          error: errorMsg,
          executionTime: Date.now() - startTime,
        };
      }
    },
  };
}

function getPeriodLabel(period: string): string {
  switch (period) {
    case 'day': return 'Hoje';
    case 'week': return 'Esta Semana';
    case 'month': return 'Este Mês';
    case 'year': return 'Este Ano';
    case 'all': return 'Total';
    default: return 'Este Mês';
  }
}
