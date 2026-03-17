import { EmbedBuilder } from 'discord.js';
import { Command, CommandContext, CommandResult } from '../../commands/interfaces/ICommandHandler';
import { BroadcastService } from '../broadcast.service';
import { TemplateEngine } from '../template.engine';
import { BroadcastType } from '../types';

// !divulgar Command (Admin)
// Creates a new automated broadcast/divulgação.
// Usage: !divulgar <canal> <cron> <mensagem ou template>
export function createDivulgarCommand(
  broadcastService: BroadcastService,
  templateEngine: TemplateEngine
): Command {
  return {
    name: 'divulgar',
    description: 'Criar divulgação automática (Admin)',
    aliases: ['broadcast', 'anunciar', 'autoad'],
    parameters: [
      { name: 'canal', description: 'Canal de destino (#canal)', type: 'channel', required: true },
      { name: 'cron', description: 'Intervalo cron (ex: "0 */2 * * *" = a cada 2h)', type: 'string', required: true },
      { name: 'conteudo', description: 'Mensagem ou template:nome', type: 'string', required: true },
    ],
    permissions: [{ resource: 'broadcast', action: 'manage' }],
    rateLimit: { maxRequests: 5, windowMs: 60000, perUser: true },
    execute: async (context: CommandContext): Promise<CommandResult> => {
      const startTime = Date.now();

      if (!context.message.member?.permissions.has('Administrator')) {
        return {
          success: false,
          error: 'Apenas administradores podem criar divulgações.',
          executionTime: Date.now() - startTime,
        };
      }

      if (context.args.length < 3) {
        return {
          success: false,
          error: [
            '**Uso:** `!divulgar <#canal> <cron> <mensagem ou template>`',
            '',
            '**Exemplos de cron:**',
            '• `*/30 * * * *` — a cada 30 minutos',
            '• `0 */2 * * *` — a cada 2 horas',
            '• `0 9,15,21 * * *` — às 9h, 15h e 21h',
            '• `0 12 * * 1-5` — meio-dia, seg a sex',
            '',
            '**Com template:**',
            '`!divulgar #vendas "0 */3 * * *" template:loja`',
            '`!divulgar #vendas "0 12 * * *" template:promocao discount=50`',
            '',
            '**Mensagem personalizada:**',
            '`!divulgar #vendas "0 */4 * * *" 🛒 Confira nossa loja! Use !loja`',
            '',
            '**Templates disponíveis:** `!template list`',
          ].join('\n'),
          executionTime: Date.now() - startTime,
        };
      }

      // Parse channel
      const channelMention = context.args[0];
      const channelId = channelMention.replace(/[<#>]/g, '');

      if (!channelId) {
        return {
          success: false,
          error: 'Mencione um canal válido. Exemplo: `#vendas`',
          executionTime: Date.now() - startTime,
        };
      }

      // Parse cron — may be in quotes
      let cronExpr: string;

      const fullArgs = context.args.slice(1).join(' ');
      if (fullArgs.startsWith('"')) {
        const closeQuote = fullArgs.indexOf('"', 1);
        if (closeQuote === -1) {
          return { success: false, error: 'Feche as aspas da expressão cron.', executionTime: Date.now() - startTime };
        }
        cronExpr = fullArgs.substring(1, closeQuote);
        const remaining = fullArgs.substring(closeQuote + 1).trim();
        return await createBroadcastFromContent(
          context, broadcastService, templateEngine,
          channelId, cronExpr, remaining, startTime
        );
      } else {
        // Cron without quotes — take next 5 space-separated tokens as cron parts
        const parts = context.args.slice(1);
        // Try to detect if it's a valid 5-part cron
        cronExpr = parts[0];
        const contentParts = parts.slice(1);
        const content = contentParts.join(' ');

        return await createBroadcastFromContent(
          context, broadcastService, templateEngine,
          channelId, cronExpr, content, startTime
        );
      }
    },
  };
}

async function createBroadcastFromContent(
  context: CommandContext,
  broadcastService: BroadcastService,
  templateEngine: TemplateEngine,
  channelId: string,
  cronExpr: string,
  contentStr: string,
  startTime: number
): Promise<CommandResult> {
  const tenantId = context.tenantId;

  try {
    let templateId: string | undefined;
    let customContent: { title?: string; description: string; color?: number } | undefined;
    let productRotation = false;
    let broadcastName = `divulgação-${Date.now().toString(36)}`;

    // Check if using a template
    if (contentStr.startsWith('template:')) {
      const templateParts = contentStr.split(' ');
      const templateName = templateParts[0].replace('template:', '');

      const template = await templateEngine.getTemplateByName(tenantId, templateName);
      if (!template) {
        return {
          success: false,
          error: `Template "${templateName}" não encontrado. Use \`!template list\` para ver disponíveis.`,
          executionTime: Date.now() - startTime,
        };
      }

      templateId = template.id;
      broadcastName = `${templateName}-${channelId.substring(0, 6)}`;

      if (templateName === 'loja' || templateName === 'novo_produto') {
        productRotation = true;
      }
    } else if (contentStr.trim()) {
      // Custom message
      customContent = {
        description: contentStr,
        color: 0x00bfff,
      };
    } else {
      return {
        success: false,
        error: 'Forneça uma mensagem ou template. Use `!divulgar` sem argumentos para ver exemplos.',
        executionTime: Date.now() - startTime,
      };
    }

    const broadcast = await broadcastService.createBroadcast(tenantId, {
      name: broadcastName,
      type: productRotation ? BroadcastType.PRODUCT_ROTATION : BroadcastType.RECURRING,
      channelIds: [channelId],
      templateId,
      customContent: customContent as never,
      cronExpression: cronExpr,
      timezone: 'America/Sao_Paulo',
      productRotation,
      createdBy: context.userId,
    });

    const embed = new EmbedBuilder()
      .setTitle('✅ Divulgação Criada!')
      .addFields(
        { name: '📋 Nome', value: broadcast.name, inline: true },
        { name: '📺 Canal', value: `<#${channelId}>`, inline: true },
        { name: '⏰ Horário', value: `\`${cronExpr}\``, inline: true },
        { name: '🔄 Rotação de Produtos', value: productRotation ? 'Sim' : 'Não', inline: true },
        { name: '🆔 ID', value: `\`${broadcast.id.substring(0, 8)}\``, inline: true },
      )
      .setColor(0x00ff00)
      .setTimestamp()
      .setFooter({ text: 'Use !divulgacoes para ver todas • !pausar <id> para pausar' });

    await context.message.reply({ embeds: [embed] });

    return { success: true, executionTime: Date.now() - startTime };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Erro ao criar divulgação.',
      executionTime: Date.now() - startTime,
    };
  }
}
