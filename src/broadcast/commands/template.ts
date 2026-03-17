import { EmbedBuilder } from 'discord.js';
import { Command, CommandContext, CommandResult } from '../../commands/interfaces/ICommandHandler';
import { TemplateEngine } from '../template.engine';

// !template Command (Admin)
// Manage broadcast templates: list, view, create, delete
export function createTemplateCommand(templateEngine: TemplateEngine): Command {
  return {
    name: 'template',
    description: 'Gerenciar templates de divulgação (Admin)',
    aliases: ['templates', 'modelo'],
    parameters: [
      { name: 'ação', description: 'list, view, delete', type: 'string', required: false },
      { name: 'nome', description: 'Nome do template', type: 'string', required: false },
    ],
    permissions: [{ resource: 'broadcast', action: 'manage' }],
    rateLimit: { maxRequests: 5, windowMs: 15000, perUser: true },
    execute: async (context: CommandContext): Promise<CommandResult> => {
      const startTime = Date.now();

      if (!context.message.member?.permissions.has('Administrator')) {
        return { success: false, error: 'Apenas administradores.', executionTime: Date.now() - startTime };
      }

      const action = context.args[0]?.toLowerCase() || 'list';

      try {
        switch (action) {
          case 'list':
          case 'listar':
            return await handleList(context, templateEngine, startTime);

          case 'view':
          case 'ver':
            return await handleView(context, templateEngine, startTime);

          case 'delete':
          case 'deletar':
          case 'remover':
            return await handleDelete(context, templateEngine, startTime);

          case 'preview':
          case 'prever':
            return await handlePreview(context, templateEngine, startTime);

          default:
            return {
              success: false,
              error: [
                '**Uso:**',
                '`!template list` — listar todos os templates',
                '`!template view <nome>` — ver detalhes de um template',
                '`!template preview <nome>` — pré-visualizar template',
                '`!template delete <nome>` — deletar template personalizado',
              ].join('\n'),
              executionTime: Date.now() - startTime,
            };
        }
      } catch (error) {
        return { success: false, error: error instanceof Error ? error.message : 'Erro.', executionTime: Date.now() - startTime };
      }
    },
  };
}

async function handleList(
  context: CommandContext,
  templateEngine: TemplateEngine,
  startTime: number
): Promise<CommandResult> {
  // Seed built-in templates if needed
  await templateEngine.seedBuiltInTemplates(context.tenantId);

  const templates = await templateEngine.listTemplates(context.tenantId);

  if (templates.length === 0) {
    await context.message.reply('📄 Nenhum template encontrado.');
    return { success: true, executionTime: Date.now() - startTime };
  }

  const lines = templates.map((t) => {
    const icon = t.builtIn ? '📦' : '✏️';
    const vars = t.variables.length > 0
      ? ` | Variáveis: ${t.variables.map((v) => `\`{{${v}}}\``).join(', ')}`
      : '';
    return `${icon} **${t.name}** — ${t.description}${vars}`;
  });

  const embed = new EmbedBuilder()
    .setTitle('📄 Templates de Divulgação')
    .setDescription(lines.join('\n\n'))
    .addFields(
      { name: '📦 Pré-definidos', value: templates.filter((t) => t.builtIn).length.toString(), inline: true },
      { name: '✏️ Personalizados', value: templates.filter((t) => !t.builtIn).length.toString(), inline: true },
    )
    .setColor(0x9966ff)
    .setTimestamp()
    .setFooter({ text: 'Use !template view <nome> para detalhes' });

  await context.message.reply({ embeds: [embed] });
  return { success: true, executionTime: Date.now() - startTime };
}

async function handleView(
  context: CommandContext,
  templateEngine: TemplateEngine,
  startTime: number
): Promise<CommandResult> {
  const name = context.args[1];
  if (!name) {
    return { success: false, error: 'Use: `!template view <nome>`', executionTime: Date.now() - startTime };
  }

  const template = await templateEngine.getTemplateByName(context.tenantId, name);
  if (!template) {
    return { success: false, error: `Template "${name}" não encontrado.`, executionTime: Date.now() - startTime };
  }

  const embed = new EmbedBuilder()
    .setTitle(`📄 Template: ${template.name}`)
    .setDescription(template.description)
    .addFields(
      { name: 'Tipo', value: template.builtIn ? '📦 Pré-definido' : '✏️ Personalizado', inline: true },
      { name: 'ID', value: `\`${template.id.substring(0, 8)}\``, inline: true },
    )
    .setColor(0x9966ff)
    .setTimestamp();

  if (template.variables.length > 0) {
    embed.addFields({
      name: 'Variáveis',
      value: template.variables.map((v) => `\`{{${v}}}\``).join(', '),
    });
  }

  if (template.content.title) {
    embed.addFields({ name: 'Título', value: template.content.title });
  }
  if (template.content.description) {
    const desc = template.content.description.length > 500
      ? template.content.description.substring(0, 497) + '...'
      : template.content.description;
    embed.addFields({ name: 'Conteúdo', value: desc });
  }

  await context.message.reply({ embeds: [embed] });
  return { success: true, executionTime: Date.now() - startTime };
}

async function handlePreview(
  context: CommandContext,
  templateEngine: TemplateEngine,
  startTime: number
): Promise<CommandResult> {
  const name = context.args[1];
  if (!name) {
    return { success: false, error: 'Use: `!template preview <nome>`', executionTime: Date.now() - startTime };
  }

  const template = await templateEngine.getTemplateByName(context.tenantId, name);
  if (!template) {
    return { success: false, error: `Template "${name}" não encontrado.`, executionTime: Date.now() - startTime };
  }

  // Build sample variables
  const sampleVars: Record<string, string> = {};
  for (const v of template.variables) {
    sampleVars[v] = `[${v}]`;
  }

  const rendered = templateEngine.render(template.content, sampleVars);

  await context.message.reply({
    content: '👁️ **Preview do template** (variáveis mostradas como placeholders):',
    embeds: rendered.embeds,
    components: rendered.components,
  });

  return { success: true, executionTime: Date.now() - startTime };
}

async function handleDelete(
  context: CommandContext,
  templateEngine: TemplateEngine,
  startTime: number
): Promise<CommandResult> {
  const name = context.args[1];
  if (!name) {
    return { success: false, error: 'Use: `!template delete <nome>`', executionTime: Date.now() - startTime };
  }

  const template = await templateEngine.getTemplateByName(context.tenantId, name);
  if (!template) {
    return { success: false, error: `Template "${name}" não encontrado.`, executionTime: Date.now() - startTime };
  }

  if (template.builtIn) {
    return { success: false, error: 'Templates pré-definidos não podem ser deletados.', executionTime: Date.now() - startTime };
  }

  await templateEngine.deleteTemplate(context.tenantId, template.id);
  await context.message.reply(`🗑️ Template **${template.name}** deletado.`);
  return { success: true, executionTime: Date.now() - startTime };
}
