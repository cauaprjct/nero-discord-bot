import {
  Client,
  TextChannel,
  EmbedBuilder,
  AttachmentBuilder,
} from 'discord.js';
import logger from '../utils/logger';
import { TenantId } from '../types';
import {
  Sale,
  Product,
  ProductType,
  DeliveryResult,
  DeliveryMethod,
} from './types';
import { StockService } from './stock.service';

/**
 * Delivery Service
 *
 * Handles automatic product delivery after payment confirmation.
 * Supports 4 delivery types:
 * - TEXT: sends code/key/password via DM or ticket channel
 * - FILE: sends file attachment via DM or ticket channel
 * - ROLE: assigns Discord role to buyer
 * - WEBHOOK: notifies external system via HTTP POST
 *
 * Always tries DM first, falls back to ticket channel.
 */
export class DeliveryService {
  private clients: Map<TenantId, Client> = new Map();
  private stockService: StockService;

  constructor(stockService: StockService) {
    this.stockService = stockService;
  }

  registerClient(tenantId: TenantId, client: Client): void {
    this.clients.set(tenantId, client);
  }

  // ─── Main Delivery Entrypoint ──────────────────────────────────────────────

  async deliverProduct(
    tenantId: TenantId,
    sale: Sale,
    product: Product
  ): Promise<DeliveryResult> {
    const client = this.clients.get(tenantId);
    if (!client) {
      return {
        success: false,
        method: DeliveryMethod.DM,
        details: '',
        error: 'Discord client não registrado para este servidor',
        deliveredAt: new Date(),
      };
    }

    try {
      switch (product.type) {
        case ProductType.TEXT:
          return await this.deliverText(client, sale, product);
        case ProductType.FILE:
          return await this.deliverFile(client, sale, product);
        case ProductType.ROLE:
          return await this.deliverRole(client, sale, product);
        case ProductType.WEBHOOK:
          return await this.deliverWebhook(sale, product);
        default:
          return {
            success: false,
            method: DeliveryMethod.DM,
            details: '',
            error: `Tipo de produto desconhecido: ${product.type}`,
            deliveredAt: new Date(),
          };
      }
    } catch (error) {
      const errorMsg = error instanceof Error ? error.message : 'Erro desconhecido na entrega';
      logger.error('Delivery failed', {
        tenantId,
        saleId: sale.id,
        productId: product.id,
        productType: product.type,
        error: errorMsg,
      });

      return {
        success: false,
        method: DeliveryMethod.DM,
        details: '',
        error: errorMsg,
        deliveredAt: new Date(),
      };
    }
  }

  // ─── TEXT Delivery ─────────────────────────────────────────────────────────

  private async deliverText(
    client: Client,
    sale: Sale,
    product: Product
  ): Promise<DeliveryResult> {
    let content: string;

    // If product uses stockItems (unique codes), consume one
    if (product.deliveryData.stockItems && product.deliveryData.stockItems.length > 0) {
      const item = await this.stockService.consumeStockItem(sale.tenantId, product.id);
      if (!item) {
        return {
          success: false,
          method: DeliveryMethod.DM,
          details: '',
          error: 'Estoque de itens esgotado',
          deliveredAt: new Date(),
        };
      }
      content = item;
    } else {
      content = product.deliveryData.content || 'Produto sem conteúdo configurado';
    }

    const embed = new EmbedBuilder()
      .setTitle('🎉 Produto Entregue!')
      .setDescription(`Sua compra de **${product.name}** foi confirmada!`)
      .addFields(
        { name: '📦 Produto', value: product.name, inline: true },
        { name: '💰 Valor', value: `R$ ${sale.amount.toFixed(2)}`, inline: true },
        { name: '🔑 Conteúdo', value: `\`\`\`\n${content}\n\`\`\`` },
      )
      .setColor(0x00ff00)
      .setTimestamp()
      .setFooter({ text: 'Nero Bot • Entrega Automática' });

    // Try DM first
    const dmResult = await this.sendViaDM(client, sale.userId, { embeds: [embed] });
    if (dmResult) {
      // Also notify in ticket channel
      await this.notifyTicketChannel(client, sale, '✅ Produto entregue via DM!');
      return {
        success: true,
        method: DeliveryMethod.DM,
        details: `Conteúdo entregue via DM: ${content.substring(0, 50)}...`,
        deliveredAt: new Date(),
      };
    }

    // Fallback to ticket channel
    if (sale.ticketChannelId) {
      const channelResult = await this.sendToChannel(client, sale.ticketChannelId, {
        embeds: [embed],
      });
      if (channelResult) {
        return {
          success: true,
          method: DeliveryMethod.TICKET_CHANNEL,
          details: `Conteúdo entregue no canal do ticket`,
          deliveredAt: new Date(),
        };
      }
    }

    return {
      success: false,
      method: DeliveryMethod.DM,
      details: '',
      error: 'Não foi possível entregar via DM nem pelo canal do ticket',
      deliveredAt: new Date(),
    };
  }

  // ─── FILE Delivery ─────────────────────────────────────────────────────────

  private async deliverFile(
    client: Client,
    sale: Sale,
    product: Product
  ): Promise<DeliveryResult> {
    const fileUrl = product.deliveryData.fileUrl;
    if (!fileUrl) {
      return {
        success: false,
        method: DeliveryMethod.DM,
        details: '',
        error: 'URL do arquivo não configurada',
        deliveredAt: new Date(),
      };
    }

    // Fetch the file
    let fileBuffer: Buffer;
    try {
      const response = await fetch(fileUrl);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const arrayBuffer = await response.arrayBuffer();
      fileBuffer = Buffer.from(arrayBuffer);
    } catch (error) {
      return {
        success: false,
        method: DeliveryMethod.DM,
        details: '',
        error: `Erro ao baixar arquivo: ${error instanceof Error ? error.message : 'Desconhecido'}`,
        deliveredAt: new Date(),
      };
    }

    const fileName = product.deliveryData.fileName || 'produto.zip';
    const attachment = new AttachmentBuilder(fileBuffer, { name: fileName });

    const embed = new EmbedBuilder()
      .setTitle('🎉 Produto Entregue!')
      .setDescription(`Sua compra de **${product.name}** foi confirmada!`)
      .addFields(
        { name: '📦 Produto', value: product.name, inline: true },
        { name: '💰 Valor', value: `R$ ${sale.amount.toFixed(2)}`, inline: true },
        { name: '📁 Arquivo', value: fileName },
      )
      .setColor(0x00ff00)
      .setTimestamp()
      .setFooter({ text: 'Nero Bot • Entrega Automática' });

    // Try DM first
    const dmResult = await this.sendViaDM(client, sale.userId, {
      embeds: [embed],
      files: [attachment],
    });
    if (dmResult) {
      await this.notifyTicketChannel(client, sale, '✅ Arquivo entregue via DM!');
      return {
        success: true,
        method: DeliveryMethod.DM,
        details: `Arquivo ${fileName} entregue via DM`,
        deliveredAt: new Date(),
      };
    }

    // Fallback to ticket channel
    if (sale.ticketChannelId) {
      const channelResult = await this.sendToChannel(client, sale.ticketChannelId, {
        embeds: [embed],
        files: [attachment],
      });
      if (channelResult) {
        return {
          success: true,
          method: DeliveryMethod.TICKET_CHANNEL,
          details: `Arquivo ${fileName} entregue no canal do ticket`,
          deliveredAt: new Date(),
        };
      }
    }

    return {
      success: false,
      method: DeliveryMethod.DM,
      details: '',
      error: 'Não foi possível entregar arquivo via DM nem pelo canal do ticket',
      deliveredAt: new Date(),
    };
  }

  // ─── ROLE Delivery ─────────────────────────────────────────────────────────

  private async deliverRole(
    client: Client,
    sale: Sale,
    product: Product
  ): Promise<DeliveryResult> {
    const roleId = product.deliveryData.roleId;
    if (!roleId) {
      return {
        success: false,
        method: DeliveryMethod.DM,
        details: '',
        error: 'ID do cargo não configurado',
        deliveredAt: new Date(),
      };
    }

    try {
      const guild = await client.guilds.fetch(sale.guildId);
      const member = await guild.members.fetch(sale.userId);
      const role = guild.roles.cache.get(roleId);

      if (!role) {
        return {
          success: false,
          method: DeliveryMethod.DM,
          details: '',
          error: `Cargo ${roleId} não encontrado no servidor`,
          deliveredAt: new Date(),
        };
      }

      await member.roles.add(role);

      const embed = new EmbedBuilder()
        .setTitle('🎉 Cargo Adicionado!')
        .setDescription(`Sua compra de **${product.name}** foi confirmada!`)
        .addFields(
          { name: '📦 Produto', value: product.name, inline: true },
          { name: '💰 Valor', value: `R$ ${sale.amount.toFixed(2)}`, inline: true },
          { name: '🏷️ Cargo', value: `<@&${roleId}>` },
        )
        .setColor(role.color || 0x00ff00)
        .setTimestamp()
        .setFooter({ text: 'Nero Bot • Entrega Automática' });

      await this.sendViaDM(client, sale.userId, { embeds: [embed] });
      await this.notifyTicketChannel(client, sale, `✅ Cargo <@&${roleId}> adicionado!`);

      return {
        success: true,
        method: DeliveryMethod.DM,
        details: `Cargo ${role.name} adicionado ao usuário`,
        deliveredAt: new Date(),
      };
    } catch (error) {
      return {
        success: false,
        method: DeliveryMethod.DM,
        details: '',
        error: `Erro ao adicionar cargo: ${error instanceof Error ? error.message : 'Desconhecido'}`,
        deliveredAt: new Date(),
      };
    }
  }

  // ─── WEBHOOK Delivery ──────────────────────────────────────────────────────

  private async deliverWebhook(
    sale: Sale,
    product: Product
  ): Promise<DeliveryResult> {
    const webhookUrl = product.deliveryData.webhookUrl;
    if (!webhookUrl) {
      return {
        success: false,
        method: DeliveryMethod.DM,
        details: '',
        error: 'URL do webhook não configurada',
        deliveredAt: new Date(),
      };
    }

    // Build payload from template or default
    let payload: Record<string, unknown>;
    if (product.deliveryData.webhookPayloadTemplate) {
      payload = this.interpolateTemplate(
        product.deliveryData.webhookPayloadTemplate,
        sale,
        product
      );
    } else {
      payload = {
        event: 'product_delivered',
        sale_id: sale.id,
        product_id: product.id,
        product_name: product.name,
        user_id: sale.userId,
        user_tag: sale.userTag,
        guild_id: sale.guildId,
        amount: sale.amount,
        timestamp: new Date().toISOString(),
      };
    }

    try {
      const res = await fetch(webhookUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(product.deliveryData.webhookHeaders || {}),
        },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const body = await res.text();
        return {
          success: false,
          method: DeliveryMethod.DM,
          details: '',
          error: `Webhook retornou ${res.status}: ${body.substring(0, 200)}`,
          deliveredAt: new Date(),
        };
      }

      logger.info('Webhook delivery successful', {
        saleId: sale.id,
        webhookUrl,
        status: res.status,
      });

      return {
        success: true,
        method: DeliveryMethod.DM,
        details: `Webhook notificado com sucesso: ${webhookUrl}`,
        deliveredAt: new Date(),
      };
    } catch (error) {
      return {
        success: false,
        method: DeliveryMethod.DM,
        details: '',
        error: `Erro ao chamar webhook: ${error instanceof Error ? error.message : 'Desconhecido'}`,
        deliveredAt: new Date(),
      };
    }
  }

  // ─── Helpers ───────────────────────────────────────────────────────────────

  private async sendViaDM(
    client: Client,
    userId: string,
    messageOptions: Record<string, unknown>
  ): Promise<boolean> {
    try {
      const user = await client.users.fetch(userId);
      await user.send(messageOptions as never);
      return true;
    } catch (error) {
      logger.warn('Failed to send DM', { userId, error });
      return false;
    }
  }

  private async sendToChannel(
    client: Client,
    channelId: string,
    messageOptions: Record<string, unknown>
  ): Promise<boolean> {
    try {
      const channel = await client.channels.fetch(channelId);
      if (!channel || !('send' in channel)) return false;
      await (channel as TextChannel).send(messageOptions as never);
      return true;
    } catch (error) {
      logger.warn('Failed to send to channel', { channelId, error });
      return false;
    }
  }

  private async notifyTicketChannel(
    client: Client,
    sale: Sale,
    message: string
  ): Promise<void> {
    if (!sale.ticketChannelId) return;

    try {
      const channel = await client.channels.fetch(sale.ticketChannelId);
      if (channel && 'send' in channel) {
        await (channel as TextChannel).send({
          embeds: [
            new EmbedBuilder()
              .setDescription(message)
              .setColor(0x00ff00)
              .setTimestamp(),
          ],
        });
      }
    } catch (error) {
      logger.warn('Failed to notify ticket channel', {
        channelId: sale.ticketChannelId,
        error,
      });
    }
  }

  private interpolateTemplate(
    template: Record<string, unknown>,
    sale: Sale,
    product: Product
  ): Record<string, unknown> {
    const replacements: Record<string, string> = {
      '{{user_id}}': sale.userId,
      '{{user_tag}}': sale.userTag,
      '{{sale_id}}': sale.id,
      '{{product_id}}': product.id,
      '{{product_name}}': product.name,
      '{{amount}}': sale.amount.toString(),
      '{{guild_id}}': sale.guildId,
      '{{timestamp}}': new Date().toISOString(),
    };

    const interpolate = (obj: unknown): unknown => {
      if (typeof obj === 'string') {
        let result = obj;
        for (const [key, value] of Object.entries(replacements)) {
          result = result.replace(new RegExp(key.replace(/[{}]/g, '\\$&'), 'g'), value);
        }
        return result;
      }
      if (Array.isArray(obj)) {
        return obj.map(interpolate);
      }
      if (obj && typeof obj === 'object') {
        const result: Record<string, unknown> = {};
        for (const [key, value] of Object.entries(obj)) {
          result[key] = interpolate(value);
        }
        return result;
      }
      return obj;
    };

    return interpolate(template) as Record<string, unknown>;
  }
}
