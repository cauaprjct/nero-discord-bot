import {
  Client,
  TextChannel,
  ChannelType,
  PermissionFlagsBits,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
} from 'discord.js';
import db from '../database/client';
import logger from '../utils/logger';
import { TenantId, UserId } from '../types';
import {
  Sale,
  SaleId,
  SaleStatus,
  PaymentStatus,
  CreateSaleInput,
  SaleFilter,
  SalesStatistics,
  SalesStatisticsFilter,
  StoreConfig,
  StoreEvent,
  StoreEventListener,
} from './types';
import { ProductService } from './product.service';
import { StockService } from './stock.service';
import { PaymentService } from './payment.service';
import { DeliveryService } from './delivery.service';

/**
 * Sale Service
 *
 * Orchestrates the complete purchase flow:
 * 1. User initiates purchase → validate stock + limits
 * 2. Create sale record + reserve stock
 * 3. Generate Pix QR code via Mercado Pago
 * 4. Open sale ticket with QR code + AI assistant
 * 5. Webhook confirms payment → trigger delivery
 * 6. Deliver product → close ticket
 *
 * Handles expiration, cancellation, and error recovery.
 */
export class SaleService {
  private clients: Map<TenantId, Client> = new Map();
  private configs: Map<TenantId, StoreConfig> = new Map();
  private eventListeners: Map<string, StoreEventListener[]> = new Map();

  // Timers for payment expiration checks
  private expirationTimers: Map<SaleId, NodeJS.Timeout> = new Map();

  constructor(
    private productService: ProductService,
    private stockService: StockService,
    private paymentService: PaymentService,
    private deliveryService: DeliveryService
  ) {}

  // ─── Configuration ─────────────────────────────────────────────────────────

  registerClient(tenantId: TenantId, client: Client, config: StoreConfig): void {
    this.clients.set(tenantId, client);
    this.configs.set(tenantId, config);
    this.paymentService.setConfig(tenantId, config);
    this.deliveryService.registerClient(tenantId, client);
  }

  // ─── Create Sale (Full Flow) ───────────────────────────────────────────────

  /**
   * Initiates a purchase:
   * - Validates product, stock, user limits
   * - Reserves stock atomically
   * - Creates sale record
   * - Generates Pix payment
   * - Opens sale ticket with QR code
   * - Schedules expiration timer
   */
  async createSale(tenantId: TenantId, input: CreateSaleInput): Promise<Sale> {
    const config = this.configs.get(tenantId);
    if (!config) {
      throw new Error('Loja não configurada para este servidor.');
    }

    // 1. Validate product
    const product = await this.productService.getProduct(tenantId, input.productId);
    if (!product) {
      throw new Error('Produto não encontrado.');
    }
    if (product.status !== 'active') {
      throw new Error('Produto não está disponível para venda.');
    }

    const quantity = input.quantity || 1;
    const amount = product.price * quantity;

    // 2. Check user limits
    await this.checkUserLimits(tenantId, input.userId, product.id, config, product.maxPerUser);

    // 3. Reserve stock
    const reserved = await this.stockService.reserveStock(tenantId, product.id, quantity);
    if (!reserved) {
      throw new Error('Estoque insuficiente. Este produto esgotou.');
    }

    let sale: Sale;
    try {
      // 4. Create sale record
      sale = await this.createSaleRecord(tenantId, input, amount, quantity);

      // 5. Generate Pix payment
      const pixData = await this.paymentService.createPixPayment(
        tenantId,
        sale.id,
        amount,
        product.name
      );

      // 6. Update sale with payment data
      await db.query(
        `UPDATE sales SET 
           mp_payment_id = $1, 
           payment_data = $2
         WHERE id = $3`,
        [pixData.mpPaymentId, JSON.stringify(pixData), sale.id]
      );

      sale.mpPaymentId = pixData.mpPaymentId;
      sale.paymentData = pixData;

      // 7. Open sale ticket
      const ticketChannelId = await this.openSaleTicket(tenantId, sale, product, pixData);
      if (ticketChannelId) {
        await db.query(
          `UPDATE sales SET ticket_channel_id = $1 WHERE id = $2`,
          [ticketChannelId, sale.id]
        );
        sale.ticketChannelId = ticketChannelId;
      }

      // 8. Schedule expiration
      this.scheduleExpiration(tenantId, sale.id, config.paymentExpirationMinutes || 30);

      // 9. Emit event
      await this.emitEvent({
        type: 'sale:created',
        tenantId,
        timestamp: new Date(),
        data: {
          saleId: sale.id,
          productId: product.id,
          productName: product.name,
          userId: input.userId,
          amount,
        },
      });

      logger.info('Sale created', {
        tenantId,
        saleId: sale.id,
        productId: product.id,
        amount,
        mpPaymentId: pixData.mpPaymentId,
      });

      return sale;
    } catch (error) {
      // Rollback: release reserved stock
      await this.stockService.releaseStock(tenantId, product.id, quantity);
      throw error;
    }
  }

  // ─── Handle Payment Confirmation ───────────────────────────────────────────

  /**
   * Called when Mercado Pago webhook confirms payment.
   * Triggers product delivery.
   */
  async handlePaymentConfirmed(
    tenantId: TenantId,
    mpPaymentId: string
  ): Promise<void> {
    // Find sale by MP payment ID
    const sales = await db.query<Record<string, unknown>>(
      `SELECT * FROM sales WHERE mp_payment_id = $1`,
      [mpPaymentId]
    );

    if (sales.length === 0) {
      logger.warn('Payment confirmed but no matching sale found', { mpPaymentId });
      return;
    }

    const sale = this.mapRowToSale(sales[0]);

    // Idempotency: skip if already processed
    if (sale.saleStatus !== SaleStatus.AWAITING_PAYMENT) {
      logger.info('Payment already processed, skipping', {
        saleId: sale.id,
        currentStatus: sale.saleStatus,
      });
      return;
    }

    // Clear expiration timer
    this.clearExpirationTimer(sale.id);

    // Update sale status
    await db.query(
      `UPDATE sales SET 
         payment_status = $1, 
         sale_status = $2
       WHERE id = $3`,
      [PaymentStatus.APPROVED, SaleStatus.PAYMENT_CONFIRMED, sale.id]
    );

    sale.paymentStatus = PaymentStatus.APPROVED;
    sale.saleStatus = SaleStatus.PAYMENT_CONFIRMED;

    // Emit event
    await this.emitEvent({
      type: 'sale:payment_confirmed',
      tenantId,
      timestamp: new Date(),
      data: { saleId: sale.id, mpPaymentId, amount: sale.amount },
    });

    // Notify ticket channel
    await this.notifyPaymentConfirmed(tenantId, sale);

    // Deliver product
    await this.deliverAndClose(tenantId, sale);
  }

  // ─── Deliver and Close ─────────────────────────────────────────────────────

  private async deliverAndClose(tenantId: TenantId, sale: Sale): Promise<void> {
    const product = await this.productService.getProduct(tenantId, sale.productId);
    if (!product) {
      logger.error('Product not found for delivery', { saleId: sale.id, productId: sale.productId });
      await this.updateSaleStatus(sale.id, SaleStatus.DELIVERY_FAILED, 'Produto não encontrado');
      return;
    }

    // Deliver product
    const deliveryResult = await this.deliveryService.deliverProduct(tenantId, sale, product);

    if (deliveryResult.success) {
      await db.query(
        `UPDATE sales SET 
           sale_status = $1, 
           delivered_at = $2, 
           delivery_details = $3
         WHERE id = $4`,
        [SaleStatus.DELIVERED, deliveryResult.deliveredAt, deliveryResult.details, sale.id]
      );

      await this.emitEvent({
        type: 'sale:delivered',
        tenantId,
        timestamp: new Date(),
        data: {
          saleId: sale.id,
          productId: product.id,
          productName: product.name,
          method: deliveryResult.method,
        },
      });

      logger.info('Sale delivered', {
        tenantId,
        saleId: sale.id,
        method: deliveryResult.method,
      });

      // Auto-close ticket after delay
      const config = this.configs.get(tenantId);
      const closeDelay = (config?.autoCloseTicketMinutes || 5) * 60 * 1000;
      if (sale.ticketChannelId) {
        setTimeout(() => {
          this.closeSaleTicket(tenantId, sale.ticketChannelId!).catch((err) => {
            logger.warn('Failed to auto-close sale ticket', { error: err });
          });
        }, closeDelay);
      }
    } else {
      await this.updateSaleStatus(
        sale.id,
        SaleStatus.DELIVERY_FAILED,
        deliveryResult.error || 'Falha na entrega'
      );

      await this.emitEvent({
        type: 'sale:delivery_failed',
        tenantId,
        timestamp: new Date(),
        data: { saleId: sale.id, error: deliveryResult.error },
      });

      logger.error('Sale delivery failed', {
        tenantId,
        saleId: sale.id,
        error: deliveryResult.error,
      });
    }
  }

  // ─── Cancel Sale ───────────────────────────────────────────────────────────

  async cancelSale(tenantId: TenantId, saleId: SaleId, reason: string): Promise<void> {
    const sale = await this.getSale(tenantId, saleId);
    if (!sale) throw new Error('Venda não encontrada.');

    if (sale.saleStatus === SaleStatus.DELIVERED) {
      throw new Error('Não é possível cancelar uma venda já entregue.');
    }

    if (sale.saleStatus === SaleStatus.CANCELLED) {
      throw new Error('Venda já está cancelada.');
    }

    // Clear expiration timer
    this.clearExpirationTimer(saleId);

    // Release stock
    await this.stockService.releaseStock(tenantId, sale.productId, sale.quantity);

    // Cancel MP payment if exists
    if (sale.mpPaymentId) {
      await this.paymentService.cancelPayment(tenantId, sale.mpPaymentId);
    }

    // Update sale
    await db.query(
      `UPDATE sales SET 
         sale_status = $1, 
         payment_status = $2, 
         cancel_reason = $3
       WHERE id = $4`,
      [SaleStatus.CANCELLED, PaymentStatus.CANCELLED, reason, saleId]
    );

    await this.emitEvent({
      type: 'sale:cancelled',
      tenantId,
      timestamp: new Date(),
      data: { saleId, reason },
    });

    // Notify and close ticket
    if (sale.ticketChannelId) {
      await this.notifySaleCancelled(tenantId, sale, reason);
      setTimeout(() => {
        this.closeSaleTicket(tenantId, sale.ticketChannelId!).catch(() => {});
      }, 10000);
    }

    logger.info('Sale cancelled', { tenantId, saleId, reason });
  }

  // ─── Expire Sale ───────────────────────────────────────────────────────────

  async expireSale(tenantId: TenantId, saleId: SaleId): Promise<void> {
    const sale = await this.getSale(tenantId, saleId);
    if (!sale) return;

    // Only expire if still awaiting payment
    if (sale.saleStatus !== SaleStatus.AWAITING_PAYMENT) return;

    // Release stock
    await this.stockService.releaseStock(tenantId, sale.productId, sale.quantity);

    // Update sale
    await db.query(
      `UPDATE sales SET 
         sale_status = $1, 
         payment_status = $2, 
         cancel_reason = 'Pagamento expirado'
       WHERE id = $3`,
      [SaleStatus.EXPIRED, PaymentStatus.EXPIRED, saleId]
    );

    await this.emitEvent({
      type: 'sale:expired',
      tenantId,
      timestamp: new Date(),
      data: { saleId },
    });

    // Notify ticket
    if (sale.ticketChannelId) {
      const client = this.clients.get(tenantId);
      if (client) {
        try {
          const channel = await client.channels.fetch(sale.ticketChannelId);
          if (channel && 'send' in channel) {
            await (channel as TextChannel).send({
              embeds: [
                new EmbedBuilder()
                  .setTitle('⏰ Pagamento Expirado')
                  .setDescription('O tempo para pagamento expirou. A venda foi cancelada.')
                  .setColor(0xff6600)
                  .setTimestamp(),
              ],
            });
          }
        } catch { /* ignore */ }
      }

      setTimeout(() => {
        this.closeSaleTicket(tenantId, sale.ticketChannelId!).catch(() => {});
      }, 30000);
    }

    logger.info('Sale expired', { tenantId, saleId });
  }

  // ─── Read Operations ───────────────────────────────────────────────────────

  async getSale(tenantId: TenantId, saleId: SaleId): Promise<Sale | null> {
    const result = await db.query<Record<string, unknown>>(
      `SELECT * FROM sales WHERE tenant_id = $1 AND id = $2`,
      [tenantId, saleId]
    );
    if (result.length === 0) return null;
    return this.mapRowToSale(result[0]);
  }

  async getSaleByMPPaymentId(mpPaymentId: string): Promise<Sale | null> {
    const result = await db.query<Record<string, unknown>>(
      `SELECT * FROM sales WHERE mp_payment_id = $1`,
      [mpPaymentId]
    );
    if (result.length === 0) return null;
    return this.mapRowToSale(result[0]);
  }

  async getSaleByTicketChannel(channelId: string): Promise<Sale | null> {
    const result = await db.query<Record<string, unknown>>(
      `SELECT * FROM sales WHERE ticket_channel_id = $1 AND sale_status NOT IN ('cancelled', 'expired')`,
      [channelId]
    );
    if (result.length === 0) return null;
    return this.mapRowToSale(result[0]);
  }

  async listSales(
    tenantId: TenantId,
    filter?: SaleFilter,
    limit: number = 50,
    offset: number = 0
  ): Promise<{ sales: Sale[]; total: number }> {
    let whereClause = 'WHERE tenant_id = $1';
    const params: unknown[] = [tenantId];
    let paramIndex = 2;

    if (filter?.userId) {
      whereClause += ` AND user_id = $${paramIndex++}`;
      params.push(filter.userId);
    }
    if (filter?.productId) {
      whereClause += ` AND product_id = $${paramIndex++}`;
      params.push(filter.productId);
    }
    if (filter?.paymentStatus) {
      whereClause += ` AND payment_status = $${paramIndex++}`;
      params.push(filter.paymentStatus);
    }
    if (filter?.saleStatus) {
      whereClause += ` AND sale_status = $${paramIndex++}`;
      params.push(filter.saleStatus);
    }
    if (filter?.createdAfter) {
      whereClause += ` AND created_at >= $${paramIndex++}`;
      params.push(filter.createdAfter);
    }
    if (filter?.createdBefore) {
      whereClause += ` AND created_at <= $${paramIndex++}`;
      params.push(filter.createdBefore);
    }

    const countResult = await db.query<{ count: string }>(
      `SELECT COUNT(*) as count FROM sales ${whereClause}`,
      params
    );
    const total = parseInt(countResult[0].count, 10);

    const dataParams = [...params, limit, offset];
    const result = await db.query<Record<string, unknown>>(
      `SELECT * FROM sales ${whereClause} ORDER BY created_at DESC LIMIT $${paramIndex++} OFFSET $${paramIndex++}`,
      dataParams
    );

    return {
      sales: result.map((row) => this.mapRowToSale(row)),
      total,
    };
  }

  // ─── Statistics ────────────────────────────────────────────────────────────

  async getStatistics(
    tenantId: TenantId,
    filter?: SalesStatisticsFilter
  ): Promise<SalesStatistics> {
    let dateFilter = '';
    const params: unknown[] = [tenantId];
    let paramIndex = 2;

    if (filter?.period && filter.period !== 'all') {
      const periodDays: Record<string, number> = {
        day: 1, week: 7, month: 30, year: 365,
      };
      const days = periodDays[filter.period] || 30;
      dateFilter = ` AND s.created_at >= NOW() - INTERVAL '${days} days'`;
    } else if (filter?.startDate) {
      dateFilter += ` AND s.created_at >= $${paramIndex++}`;
      params.push(filter.startDate);
    }

    if (filter?.endDate) {
      dateFilter += ` AND s.created_at <= $${paramIndex++}`;
      params.push(filter.endDate);
    }

    // Basic stats
    const statsResult = await db.query<Record<string, string>>(
      `SELECT 
         COUNT(*) as total_sales,
         COALESCE(SUM(CASE WHEN sale_status = 'delivered' THEN amount ELSE 0 END), 0) as total_revenue,
         COUNT(*) FILTER (WHERE sale_status = 'delivered') as completed_sales,
         COUNT(*) FILTER (WHERE sale_status = 'awaiting_payment') as pending_sales,
         COUNT(*) FILTER (WHERE sale_status IN ('cancelled', 'expired')) as cancelled_sales,
         COALESCE(AVG(CASE WHEN sale_status = 'delivered' THEN amount END), 0) as avg_order_value
       FROM sales s
       WHERE s.tenant_id = $1${dateFilter}`,
      params
    );

    const stats = statsResult[0];

    // Top products
    const topProductsResult = await db.query<{
      product_id: string;
      product_name: string;
      count: string;
      revenue: string;
    }>(
      `SELECT s.product_id, p.name as product_name, 
              COUNT(*) as count, 
              COALESCE(SUM(s.amount), 0) as revenue
       FROM sales s
       JOIN products p ON s.product_id = p.id
       WHERE s.tenant_id = $1 AND s.sale_status = 'delivered'${dateFilter}
       GROUP BY s.product_id, p.name
       ORDER BY count DESC
       LIMIT 10`,
      [tenantId]
    );

    // Sales by day (last 30 days)
    const salesByDayResult = await db.query<{
      date: string;
      count: string;
      revenue: string;
    }>(
      `SELECT DATE(s.created_at) as date, 
              COUNT(*) as count, 
              COALESCE(SUM(s.amount), 0) as revenue
       FROM sales s
       WHERE s.tenant_id = $1 AND s.sale_status = 'delivered'
         AND s.created_at >= NOW() - INTERVAL '30 days'
       GROUP BY DATE(s.created_at)
       ORDER BY date DESC`,
      [tenantId]
    );

    // Sales by status
    const statusResult = await db.query<{ sale_status: string; count: string }>(
      `SELECT sale_status, COUNT(*) as count
       FROM sales
       WHERE tenant_id = $1${dateFilter}
       GROUP BY sale_status`,
      [tenantId]
    );

    const salesByStatus: Record<string, number> = {};
    statusResult.forEach((row) => {
      salesByStatus[row.sale_status] = parseInt(row.count, 10);
    });

    return {
      totalSales: parseInt(stats.total_sales, 10),
      totalRevenue: parseFloat(stats.total_revenue),
      completedSales: parseInt(stats.completed_sales, 10),
      pendingSales: parseInt(stats.pending_sales, 10),
      cancelledSales: parseInt(stats.cancelled_sales, 10),
      averageOrderValue: parseFloat(stats.avg_order_value),
      topProducts: topProductsResult.map((row) => ({
        productId: row.product_id,
        productName: row.product_name,
        count: parseInt(row.count, 10),
        revenue: parseFloat(row.revenue),
      })),
      salesByDay: salesByDayResult.map((row) => ({
        date: row.date,
        count: parseInt(row.count, 10),
        revenue: parseFloat(row.revenue),
      })),
      salesByStatus,
    };
  }

  // ─── Sale Ticket Management ────────────────────────────────────────────────

  private async openSaleTicket(
    tenantId: TenantId,
    sale: Sale,
    product: { name: string; price: number; description: string; imageUrl?: string },
    pixData: { qrCode: string; qrCodeBase64: string; expiresAt: Date }
  ): Promise<string | null> {
    const client = this.clients.get(tenantId);
    const config = this.configs.get(tenantId);
    if (!client || !config) return null;

    try {
      const guild = await client.guilds.fetch(sale.guildId);

      // Find or create sale ticket category
      let category = guild.channels.cache.find(
        (ch) => ch.name === (config.saleTicketCategory || 'Vendas') && ch.type === ChannelType.GuildCategory
      );

      if (!category) {
        category = await guild.channels.create({
          name: config.saleTicketCategory || 'Vendas',
          type: ChannelType.GuildCategory,
        });
      }

      // Create private ticket channel
      const permissionOverwrites = [
        {
          id: guild.id,
          deny: [PermissionFlagsBits.ViewChannel],
        },
        {
          id: sale.userId,
          allow: [
            PermissionFlagsBits.ViewChannel,
            PermissionFlagsBits.SendMessages,
            PermissionFlagsBits.ReadMessageHistory,
          ],
        },
        ...config.supportRoleIds.map((roleId) => ({
          id: roleId,
          allow: [
            PermissionFlagsBits.ViewChannel,
            PermissionFlagsBits.SendMessages,
            PermissionFlagsBits.ReadMessageHistory,
            PermissionFlagsBits.ManageMessages,
          ],
        })),
      ];

      const ticketChannel = await guild.channels.create({
        name: `compra-${sale.id.substring(0, 8)}`,
        type: ChannelType.GuildText,
        parent: category.id,
        permissionOverwrites: permissionOverwrites as never,
      });

      // Build QR code image from base64
      const qrImageBuffer = pixData.qrCodeBase64
        ? Buffer.from(pixData.qrCodeBase64, 'base64')
        : null;

      const files = qrImageBuffer
        ? [{ attachment: qrImageBuffer, name: 'qrcode-pix.png' }]
        : [];

      // Send payment embed
      const paymentEmbed = new EmbedBuilder()
        .setTitle('🛒 Compra Iniciada!')
        .setDescription(
          `<@${sale.userId}>, sua compra está quase pronta!\n\n` +
          `**Escaneie o QR Code** ou copie o código Pix abaixo para pagar.`
        )
        .addFields(
          { name: '📦 Produto', value: product.name, inline: true },
          { name: '💰 Valor', value: `R$ ${sale.amount.toFixed(2)}`, inline: true },
          { name: '⏰ Expira em', value: `<t:${Math.floor(pixData.expiresAt.getTime() / 1000)}:R>`, inline: true },
        )
        .setColor(0xffcc00)
        .setTimestamp()
        .setFooter({ text: 'Nero Bot • Pagamento via Pix' });

      if (qrImageBuffer) {
        paymentEmbed.setImage('attachment://qrcode-pix.png');
      }

      const pixCodeEmbed = new EmbedBuilder()
        .setTitle('📋 Código Pix (Copia e Cola)')
        .setDescription(`\`\`\`\n${pixData.qrCode}\n\`\`\``)
        .setColor(0x00bfff)
        .setFooter({ text: 'Copie o código acima e cole no app do seu banco' });

      const cancelButton = new ActionRowBuilder<ButtonBuilder>().addComponents(
        new ButtonBuilder()
          .setCustomId(`cancel_sale:${sale.id}`)
          .setLabel('❌ Cancelar Compra')
          .setStyle(ButtonStyle.Danger),
      );

      await ticketChannel.send({
        content: `<@${sale.userId}>`,
        embeds: [paymentEmbed, pixCodeEmbed],
        files,
        components: [cancelButton],
      });

      // Send waiting message
      await ticketChannel.send({
        embeds: [
          new EmbedBuilder()
            .setDescription(
              '⏳ **Aguardando confirmação do pagamento...**\n\n' +
              'O pagamento é confirmado automaticamente em até 2 minutos após o Pix.\n' +
              'Se tiver dúvidas, digite aqui que eu respondo! 🤖'
            )
            .setColor(0x9966ff),
        ],
      });

      // Notify sales channel
      if (config.saleNotificationChannelId) {
        try {
          const notifChannel = guild.channels.cache.get(config.saleNotificationChannelId) as TextChannel;
          if (notifChannel) {
            await notifChannel.send({
              embeds: [
                new EmbedBuilder()
                  .setTitle('🛒 Nova Compra Iniciada')
                  .addFields(
                    { name: 'Produto', value: product.name, inline: true },
                    { name: 'Valor', value: `R$ ${sale.amount.toFixed(2)}`, inline: true },
                    { name: 'Comprador', value: `<@${sale.userId}>`, inline: true },
                    { name: 'Ticket', value: `<#${ticketChannel.id}>` },
                  )
                  .setColor(0xffcc00)
                  .setTimestamp(),
              ],
            });
          }
        } catch { /* ignore notification errors */ }
      }

      return ticketChannel.id;
    } catch (error) {
      logger.error('Failed to open sale ticket', { tenantId, saleId: sale.id, error });
      return null;
    }
  }

  private async notifyPaymentConfirmed(tenantId: TenantId, sale: Sale): Promise<void> {
    const client = this.clients.get(tenantId);
    if (!client || !sale.ticketChannelId) return;

    try {
      const channel = await client.channels.fetch(sale.ticketChannelId);
      if (channel && 'send' in channel) {
        await (channel as TextChannel).send({
          embeds: [
            new EmbedBuilder()
              .setTitle('✅ Pagamento Confirmado!')
              .setDescription(
                `<@${sale.userId}>, seu pagamento de **R$ ${sale.amount.toFixed(2)}** foi confirmado!\n\n` +
                '🚀 Entregando seu produto agora...'
              )
              .setColor(0x00ff00)
              .setTimestamp(),
          ],
        });
      }
    } catch (error) {
      logger.warn('Failed to notify payment confirmed', { saleId: sale.id, error });
    }
  }

  private async notifySaleCancelled(
    tenantId: TenantId,
    sale: Sale,
    reason: string
  ): Promise<void> {
    const client = this.clients.get(tenantId);
    if (!client || !sale.ticketChannelId) return;

    try {
      const channel = await client.channels.fetch(sale.ticketChannelId);
      if (channel && 'send' in channel) {
        await (channel as TextChannel).send({
          embeds: [
            new EmbedBuilder()
              .setTitle('❌ Compra Cancelada')
              .setDescription(`Motivo: ${reason}`)
              .setColor(0xff0000)
              .setTimestamp()
              .setFooter({ text: 'Este canal será fechado em 10 segundos' }),
          ],
        });
      }
    } catch { /* ignore */ }
  }

  private async closeSaleTicket(tenantId: TenantId, channelId: string): Promise<void> {
    const client = this.clients.get(tenantId);
    if (!client) return;

    try {
      const channel = await client.channels.fetch(channelId);
      if (channel) {
        await channel.delete();
        logger.info('Sale ticket channel deleted', { tenantId, channelId });
      }
    } catch (error) {
      logger.warn('Failed to delete sale ticket channel', { tenantId, channelId, error });
    }
  }

  // ─── Expiration Timer ──────────────────────────────────────────────────────

  private scheduleExpiration(tenantId: TenantId, saleId: SaleId, minutes: number): void {
    const timer = setTimeout(async () => {
      try {
        await this.expireSale(tenantId, saleId);
      } catch (error) {
        logger.error('Failed to expire sale', { tenantId, saleId, error });
      }
    }, minutes * 60 * 1000);

    this.expirationTimers.set(saleId, timer);
  }

  private clearExpirationTimer(saleId: SaleId): void {
    const timer = this.expirationTimers.get(saleId);
    if (timer) {
      clearTimeout(timer);
      this.expirationTimers.delete(saleId);
    }
  }

  // ─── Validation ────────────────────────────────────────────────────────────

  private async checkUserLimits(
    tenantId: TenantId,
    userId: UserId,
    productId: string,
    config: StoreConfig,
    maxPerUser?: number
  ): Promise<void> {
    // Check max pending sales per user
    const pendingResult = await db.query<{ count: string }>(
      `SELECT COUNT(*) as count FROM sales 
       WHERE tenant_id = $1 AND user_id = $2 AND sale_status = 'awaiting_payment'`,
      [tenantId, userId]
    );
    const pendingCount = parseInt(pendingResult[0].count, 10);

    if (pendingCount >= config.maxPendingSalesPerUser) {
      throw new Error(
        `Você já tem ${pendingCount} compra(s) pendente(s). Finalize ou cancele antes de comprar novamente.`
      );
    }

    // Check max per user for this specific product
    if (maxPerUser) {
      const purchasedResult = await db.query<{ count: string }>(
        `SELECT COUNT(*) as count FROM sales 
         WHERE tenant_id = $1 AND user_id = $2 AND product_id = $3 
         AND sale_status = 'delivered'`,
        [tenantId, userId, productId]
      );
      const purchasedCount = parseInt(purchasedResult[0].count, 10);

      if (purchasedCount >= maxPerUser) {
        throw new Error(`Você já atingiu o limite de ${maxPerUser} compra(s) deste produto.`);
      }
    }
  }

  // ─── Internal Helpers ──────────────────────────────────────────────────────

  private async createSaleRecord(
    tenantId: TenantId,
    input: CreateSaleInput,
    amount: number,
    quantity: number
  ): Promise<Sale> {
    const result = await db.query<Record<string, unknown>>(
      `INSERT INTO sales (tenant_id, product_id, user_id, user_tag, guild_id, amount, quantity, ticket_channel_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING *`,
      [
        tenantId,
        input.productId,
        input.userId,
        input.userTag,
        input.guildId,
        amount,
        quantity,
        input.ticketChannelId || null,
      ]
    );

    return this.mapRowToSale(result[0]);
  }

  private async updateSaleStatus(
    saleId: SaleId,
    status: SaleStatus,
    details?: string
  ): Promise<void> {
    await db.query(
      `UPDATE sales SET sale_status = $1, cancel_reason = COALESCE($2, cancel_reason) WHERE id = $3`,
      [status, details || null, saleId]
    );
  }

  // ─── Event System ──────────────────────────────────────────────────────────

  on(eventType: string, listener: StoreEventListener): void {
    const listeners = this.eventListeners.get(eventType) || [];
    listeners.push(listener);
    this.eventListeners.set(eventType, listeners);
  }

  private async emitEvent(event: StoreEvent): Promise<void> {
    const listeners = this.eventListeners.get(event.type) || [];
    for (const listener of listeners) {
      try {
        await listener(event);
      } catch (error) {
        logger.error('Store event listener error', { eventType: event.type, error });
      }
    }
  }

  // ─── Mapping ───────────────────────────────────────────────────────────────

  private mapRowToSale(row: Record<string, unknown>): Sale {
    return {
      id: row.id as string,
      tenantId: row.tenant_id as string,
      productId: row.product_id as string,
      userId: row.user_id as string,
      userTag: row.user_tag as string,
      guildId: row.guild_id as string,
      amount: parseFloat(row.amount as string),
      quantity: row.quantity as number,
      paymentStatus: row.payment_status as PaymentStatus,
      saleStatus: row.sale_status as SaleStatus,
      paymentData: row.payment_data
        ? (typeof row.payment_data === 'string'
            ? JSON.parse(row.payment_data)
            : row.payment_data)
        : undefined,
      mpPaymentId: (row.mp_payment_id as string) || undefined,
      ticketChannelId: (row.ticket_channel_id as string) || undefined,
      deliveredAt: (row.delivered_at as Date) || undefined,
      deliveryDetails: (row.delivery_details as string) || undefined,
      cancelReason: (row.cancel_reason as string) || undefined,
      createdAt: row.created_at as Date,
      updatedAt: row.updated_at as Date,
    };
  }

  // ─── Cleanup ───────────────────────────────────────────────────────────────

  async shutdown(): Promise<void> {
    // Clear all expiration timers
    for (const [saleId, timer] of this.expirationTimers) {
      clearTimeout(timer);
      logger.debug('Cleared expiration timer', { saleId });
    }
    this.expirationTimers.clear();
  }
}
