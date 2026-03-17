import {
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
} from 'discord.js';
import db from '../database/client';
import logger from '../utils/logger';
import { TenantId } from '../types';
import {
  BroadcastContent,
  BroadcastTemplate,
  CreateTemplateInput,
  TemplateId,
  BuiltInTemplate,
} from './types';

/**
 * Template Engine
 *
 * Manages broadcast templates with:
 * - Built-in templates (loja, promoção, novo produto, etc.)
 * - Custom user-created templates
 * - Variable interpolation ({{product_name}}, {{price}}, etc.)
 * - Discord embed + button component generation
 */
export class TemplateEngine {
  // ─── Render Template ───────────────────────────────────────────────────────

  /**
   * Renders a BroadcastContent into Discord message options (embeds + components).
   * Interpolates variables if provided.
   */
  render(
    content: BroadcastContent,
    variables?: Record<string, string>
  ): { embeds: EmbedBuilder[]; components: ActionRowBuilder<ButtonBuilder>[]; content?: string } {
    // Interpolate variables in all string fields
    const resolved = variables ? this.interpolate(content, variables) : content;

    const embed = new EmbedBuilder();

    if (resolved.title) embed.setTitle(resolved.title);
    if (resolved.description) embed.setDescription(resolved.description);
    if (resolved.color) embed.setColor(resolved.color);
    if (resolved.imageUrl) embed.setImage(resolved.imageUrl);
    if (resolved.thumbnailUrl) embed.setThumbnail(resolved.thumbnailUrl);
    if (resolved.footerText) embed.setFooter({ text: resolved.footerText });
    embed.setTimestamp();

    const components: ActionRowBuilder<ButtonBuilder>[] = [];
    if (resolved.buttons && resolved.buttons.length > 0) {
      const row = new ActionRowBuilder<ButtonBuilder>();
      for (const btn of resolved.buttons.slice(0, 5)) {
        const button = new ButtonBuilder()
          .setLabel(btn.label)
          .setStyle(this.mapButtonStyle(btn.style));

        if (btn.style === 'link' && btn.url) {
          button.setURL(btn.url);
        } else if (btn.customId) {
          button.setCustomId(btn.customId);
        }

        if (btn.emoji) button.setEmoji(btn.emoji);
        row.addComponents(button);
      }
      components.push(row);
    }

    return {
      embeds: [embed],
      components,
      content: resolved.plainText || undefined,
    };
  }

  // ─── Variable Interpolation ────────────────────────────────────────────────

  private interpolate(
    content: BroadcastContent,
    variables: Record<string, string>
  ): BroadcastContent {
    const replaceVars = (text: string): string => {
      let result = text;
      for (const [key, value] of Object.entries(variables)) {
        result = result.replace(new RegExp(`\\{\\{${key}\\}\\}`, 'g'), value);
      }
      return result;
    };

    return {
      ...content,
      title: content.title ? replaceVars(content.title) : undefined,
      description: replaceVars(content.description),
      footerText: content.footerText ? replaceVars(content.footerText) : undefined,
      plainText: content.plainText ? replaceVars(content.plainText) : undefined,
      buttons: content.buttons?.map((btn) => ({
        ...btn,
        label: replaceVars(btn.label),
      })),
    };
  }

  private mapButtonStyle(style: string): ButtonStyle {
    switch (style) {
      case 'primary': return ButtonStyle.Primary;
      case 'secondary': return ButtonStyle.Secondary;
      case 'success': return ButtonStyle.Success;
      case 'danger': return ButtonStyle.Danger;
      case 'link': return ButtonStyle.Link;
      default: return ButtonStyle.Primary;
    }
  }

  // ─── Template CRUD ─────────────────────────────────────────────────────────

  async createTemplate(tenantId: TenantId, input: CreateTemplateInput): Promise<BroadcastTemplate> {
    const result = await db.query<Record<string, unknown>>(
      `INSERT INTO broadcast_templates (tenant_id, name, description, content, variables)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [tenantId, input.name, input.description, JSON.stringify(input.content), input.variables || []]
    );

    logger.info('Template created', { tenantId, name: input.name });
    return this.mapTemplateRow(result[0]);
  }

  async getTemplate(tenantId: TenantId, templateId: TemplateId): Promise<BroadcastTemplate | null> {
    const result = await db.query<Record<string, unknown>>(
      `SELECT * FROM broadcast_templates WHERE tenant_id = $1 AND id = $2`,
      [tenantId, templateId]
    );
    if (result.length === 0) return null;
    return this.mapTemplateRow(result[0]);
  }

  async getTemplateByName(tenantId: TenantId, name: string): Promise<BroadcastTemplate | null> {
    const result = await db.query<Record<string, unknown>>(
      `SELECT * FROM broadcast_templates WHERE tenant_id = $1 AND LOWER(name) = LOWER($2)`,
      [tenantId, name]
    );
    if (result.length === 0) return null;
    return this.mapTemplateRow(result[0]);
  }

  async listTemplates(tenantId: TenantId): Promise<BroadcastTemplate[]> {
    const result = await db.query<Record<string, unknown>>(
      `SELECT * FROM broadcast_templates WHERE tenant_id = $1 ORDER BY built_in DESC, name ASC`,
      [tenantId]
    );
    return result.map((row) => this.mapTemplateRow(row));
  }

  async deleteTemplate(tenantId: TenantId, templateId: TemplateId): Promise<boolean> {
    const result = await db.query<Record<string, unknown>>(
      `DELETE FROM broadcast_templates WHERE tenant_id = $1 AND id = $2 AND built_in = false RETURNING id`,
      [tenantId, templateId]
    );
    return result.length > 0;
  }

  // ─── Built-in Templates ────────────────────────────────────────────────────

  /**
   * Seeds built-in templates for a tenant if they don't exist.
   */
  async seedBuiltInTemplates(tenantId: TenantId): Promise<void> {
    const existing = await db.query<{ name: string }>(
      `SELECT name FROM broadcast_templates WHERE tenant_id = $1 AND built_in = true`,
      [tenantId]
    );
    const existingNames = new Set(existing.map((r) => r.name));

    const templates = this.getBuiltInTemplates();

    for (const template of templates) {
      if (existingNames.has(template.name)) continue;

      await db.query(
        `INSERT INTO broadcast_templates (tenant_id, name, description, content, variables, built_in)
         VALUES ($1, $2, $3, $4, $5, true)
         ON CONFLICT (tenant_id, name) DO NOTHING`,
        [tenantId, template.name, template.description, JSON.stringify(template.content), template.variables]
      );
    }

    logger.debug('Built-in templates seeded', { tenantId });
  }

  private getBuiltInTemplates(): Array<{
    name: string;
    description: string;
    content: BroadcastContent;
    variables: string[];
  }> {
    return [
      {
        name: BuiltInTemplate.STORE,
        description: 'Divulgação da loja com produtos em destaque',
        content: {
          title: '🛒 **LOJA ABERTA!**',
          description:
            'Confira nossos produtos disponíveis!\n\n' +
            '{{product_list}}\n\n' +
            '💰 Digite `!loja` para ver todos os produtos e comprar!',
          color: 0x00ff00,
          footerText: 'Nero Bot • Loja Automatizada',
          buttons: [
            { label: '🛒 Ver Loja', style: 'success' as const, customId: 'broadcast_open_store' },
          ],
        },
        variables: ['product_list'],
      },
      {
        name: BuiltInTemplate.PROMOTION,
        description: 'Promoção relâmpago com desconto',
        content: {
          title: '🔥 **PROMOÇÃO RELÂMPAGO!**',
          description:
            '**{{discount}}% OFF** em {{target}}!\n\n' +
            '⏰ Válido até {{expiry}}\n\n' +
            'Corra! Estoque limitado! 🏃‍♂️\n\n' +
            'Use `!loja` para aproveitar!',
          color: 0xff4500,
          footerText: 'Nero Bot • Promoção',
        },
        variables: ['discount', 'target', 'expiry'],
      },
      {
        name: BuiltInTemplate.NEW_PRODUCT,
        description: 'Anúncio de novo produto',
        content: {
          title: '✨ **NOVO PRODUTO!**',
          description:
            '**{{product_name}}** acaba de chegar!\n\n' +
            '{{product_description}}\n\n' +
            '💰 **R$ {{price}}**\n' +
            '📦 Estoque: {{stock}} unidades\n\n' +
            'Garanta o seu agora! Use `!comprar {{product_name}}`',
          color: 0x9966ff,
          footerText: 'Nero Bot • Novo Produto',
          buttons: [
            { label: '🛒 Comprar Agora', style: 'success' as const, customId: 'broadcast_buy_{{product_id}}' },
          ],
        },
        variables: ['product_name', 'product_description', 'price', 'stock', 'product_id'],
      },
      {
        name: BuiltInTemplate.LOW_STOCK,
        description: 'Alerta de estoque baixo',
        content: {
          title: '⚠️ **ÚLTIMAS UNIDADES!**',
          description:
            '**{{product_name}}** está acabando!\n\n' +
            'Restam apenas **{{stock}}** unidade(s)!\n\n' +
            '💰 R$ {{price}} | Garanta antes que acabe!',
          color: 0xffcc00,
          footerText: 'Nero Bot • Estoque Baixo',
        },
        variables: ['product_name', 'stock', 'price'],
      },
      {
        name: BuiltInTemplate.WELCOME,
        description: 'Mensagem de boas-vindas periódica',
        content: {
          title: '👋 **Bem-vindo ao Servidor!**',
          description:
            'Seja bem-vindo(a)! Aqui está o que você precisa saber:\n\n' +
            '📋 Leia as regras em {{rules_channel}}\n' +
            '🎮 Verifique sua conta: `!connect <roblox_username>`\n' +
            '🛒 Confira nossa loja: `!loja`\n' +
            '❓ Precisa de ajuda? Abra um ticket!',
          color: 0x00bfff,
          footerText: 'Nero Bot',
        },
        variables: ['rules_channel'],
      },
    ];
  }

  // ─── Mapping ───────────────────────────────────────────────────────────────

  private mapTemplateRow(row: Record<string, unknown>): BroadcastTemplate {
    return {
      id: row.id as string,
      tenantId: row.tenant_id as string,
      name: row.name as string,
      description: row.description as string,
      content: (typeof row.content === 'string' ? JSON.parse(row.content) : row.content) as BroadcastContent,
      variables: (row.variables as string[]) || [],
      builtIn: row.built_in as boolean,
      createdAt: row.created_at as Date,
      updatedAt: row.updated_at as Date,
    };
  }
}
