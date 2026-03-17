import * as cron from 'node-cron';
import { Client, TextChannel } from 'discord.js';
import db from '../database/client';
import logger from '../utils/logger';
import { TenantId } from '../types';
import {
  Broadcast,
  BroadcastId,
  BroadcastStatus,
  BroadcastType,
  CreateBroadcastInput,
  BroadcastContent,
} from './types';
import { TemplateEngine } from './template.engine';

/**
 * Broadcast Service
 *
 * Manages automated message broadcasting with:
 * - Cron-based scheduling (node-cron)
 * - Multi-channel delivery
 * - Product rotation (cycles through active products)
 * - Template + variable interpolation
 * - Role mentions
 * - Execution logging
 * - Pause/resume/delete lifecycle
 */
export class BroadcastService {
  private clients: Map<TenantId, Client> = new Map();
  private activeTasks: Map<BroadcastId, cron.ScheduledTask> = new Map();
  private templateEngine: TemplateEngine;
  private productServiceGetter?: () => { listActiveProducts: (tenantId: TenantId) => Promise<Array<{ id: string; name: string; price: number; stock: number; description: string }>> };

  constructor(templateEngine: TemplateEngine) {
    this.templateEngine = templateEngine;
  }

  // ─── Configuration ─────────────────────────────────────────────────────────

  registerClient(tenantId: TenantId, client: Client): void {
    this.clients.set(tenantId, client);
  }

  /**
   * Allows injecting the ProductService for product rotation broadcasts.
   * Uses a getter to avoid circular dependency.
   */
  setProductServiceGetter(getter: typeof this.productServiceGetter): void {
    this.productServiceGetter = getter;
  }

  // ─── Create Broadcast ──────────────────────────────────────────────────────

  async createBroadcast(tenantId: TenantId, input: CreateBroadcastInput): Promise<Broadcast> {
    // Validate cron expression
    if (!cron.validate(input.cronExpression)) {
      throw new Error(`Expressão cron inválida: "${input.cronExpression}". Use formato: minuto hora dia mês dia_semana`);
    }

    if (input.channelIds.length === 0) {
      throw new Error('Informe pelo menos um canal para divulgação.');
    }

    const result = await db.query<Record<string, unknown>>(
      `INSERT INTO broadcasts 
         (tenant_id, name, type, channel_ids, template_id, custom_content, cron_expression, timezone, mention_role_ids, product_rotation, max_executions, created_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
       RETURNING *`,
      [
        tenantId,
        input.name,
        input.type,
        input.channelIds,
        input.templateId || null,
        input.customContent ? JSON.stringify(input.customContent) : null,
        input.cronExpression,
        input.timezone || 'America/Sao_Paulo',
        input.mentionRoleIds || [],
        input.productRotation || false,
        input.maxExecutions || 0,
        input.createdBy,
      ]
    );

    const broadcast = this.mapRow(result[0]);

    // Start the cron task
    this.startTask(tenantId, broadcast);

    logger.info('Broadcast created', {
      tenantId,
      broadcastId: broadcast.id,
      name: broadcast.name,
      cron: broadcast.cronExpression,
    });

    return broadcast;
  }

  // ─── Lifecycle ─────────────────────────────────────────────────────────────

  async pauseBroadcast(tenantId: TenantId, broadcastId: BroadcastId): Promise<boolean> {
    const broadcast = await this.getBroadcast(tenantId, broadcastId);
    if (!broadcast) return false;
    if (broadcast.status !== BroadcastStatus.ACTIVE) return false;

    this.stopTask(broadcastId);

    await db.query(
      `UPDATE broadcasts SET status = $1 WHERE tenant_id = $2 AND id = $3`,
      [BroadcastStatus.PAUSED, tenantId, broadcastId]
    );

    logger.info('Broadcast paused', { tenantId, broadcastId });
    return true;
  }

  async resumeBroadcast(tenantId: TenantId, broadcastId: BroadcastId): Promise<boolean> {
    const broadcast = await this.getBroadcast(tenantId, broadcastId);
    if (!broadcast) return false;
    if (broadcast.status !== BroadcastStatus.PAUSED) return false;

    await db.query(
      `UPDATE broadcasts SET status = $1 WHERE tenant_id = $2 AND id = $3`,
      [BroadcastStatus.ACTIVE, tenantId, broadcastId]
    );

    broadcast.status = BroadcastStatus.ACTIVE;
    this.startTask(tenantId, broadcast);

    logger.info('Broadcast resumed', { tenantId, broadcastId });
    return true;
  }

  async deleteBroadcast(tenantId: TenantId, broadcastId: BroadcastId): Promise<boolean> {
    this.stopTask(broadcastId);

    const result = await db.query<Record<string, unknown>>(
      `DELETE FROM broadcasts WHERE tenant_id = $1 AND id = $2 RETURNING id`,
      [tenantId, broadcastId]
    );

    if (result.length === 0) return false;

    logger.info('Broadcast deleted', { tenantId, broadcastId });
    return true;
  }

  // ─── Query ─────────────────────────────────────────────────────────────────

  async getBroadcast(tenantId: TenantId, broadcastId: BroadcastId): Promise<Broadcast | null> {
    const result = await db.query<Record<string, unknown>>(
      `SELECT * FROM broadcasts WHERE tenant_id = $1 AND id = $2`,
      [tenantId, broadcastId]
    );
    if (result.length === 0) return null;
    return this.mapRow(result[0]);
  }

  async getBroadcastByName(tenantId: TenantId, name: string): Promise<Broadcast | null> {
    const result = await db.query<Record<string, unknown>>(
      `SELECT * FROM broadcasts WHERE tenant_id = $1 AND LOWER(name) = LOWER($2)`,
      [tenantId, name]
    );
    if (result.length === 0) return null;
    return this.mapRow(result[0]);
  }

  async listBroadcasts(
    tenantId: TenantId,
    status?: BroadcastStatus
  ): Promise<Broadcast[]> {
    let query = `SELECT * FROM broadcasts WHERE tenant_id = $1`;
    const params: unknown[] = [tenantId];

    if (status) {
      query += ` AND status = $2`;
      params.push(status);
    }

    query += ` ORDER BY created_at DESC`;

    const result = await db.query<Record<string, unknown>>(query, params);
    return result.map((row) => this.mapRow(row));
  }

  // ─── Execute Broadcast ─────────────────────────────────────────────────────

  /**
   * Executes a broadcast: resolves content, sends to all channels.
   */
  async executeBroadcast(tenantId: TenantId, broadcastId: BroadcastId): Promise<void> {
    const broadcast = await this.getBroadcast(tenantId, broadcastId);
    if (!broadcast) return;

    if (broadcast.status !== BroadcastStatus.ACTIVE) return;

    // Check max executions
    if (broadcast.maxExecutions > 0 && broadcast.executionCount >= broadcast.maxExecutions) {
      await db.query(
        `UPDATE broadcasts SET status = $1 WHERE id = $2`,
        [BroadcastStatus.COMPLETED, broadcastId]
      );
      this.stopTask(broadcastId);
      logger.info('Broadcast completed (max executions reached)', { broadcastId });
      return;
    }

    const client = this.clients.get(tenantId);
    if (!client) {
      logger.warn('No Discord client for broadcast', { tenantId, broadcastId });
      return;
    }

    try {
      // Resolve content
      const content = await this.resolveContent(tenantId, broadcast);
      if (!content) {
        logger.warn('No content resolved for broadcast', { broadcastId });
        return;
      }

      // Render template
      const variables = await this.buildVariables(tenantId, broadcast);
      const rendered = this.templateEngine.render(content, variables);

      // Build mention string
      const mentions = broadcast.mentionRoleIds
        .map((roleId) => `<@&${roleId}>`)
        .join(' ');

      // Send to all channels
      for (const channelId of broadcast.channelIds) {
        try {
          const channel = await client.channels.fetch(channelId);
          if (!channel || !('send' in channel)) continue;

          const textChannel = channel as TextChannel;
          const messageContent = [mentions, rendered.content].filter(Boolean).join('\n');

          const msg = await textChannel.send({
            content: messageContent || undefined,
            embeds: rendered.embeds,
            components: rendered.components,
          });

          // Log execution
          await this.logExecution(broadcastId, channelId, msg.id, true);
        } catch (error) {
          const errMsg = error instanceof Error ? error.message : 'Unknown error';
          logger.warn('Failed to send broadcast to channel', { broadcastId, channelId, error: errMsg });
          await this.logExecution(broadcastId, channelId, undefined, false, errMsg);
        }
      }

      // Update broadcast stats
      await db.query(
        `UPDATE broadcasts SET 
           execution_count = execution_count + 1, 
           last_executed_at = NOW(),
           rotation_index = $1
         WHERE id = $2`,
        [
          broadcast.productRotation ? broadcast.rotationIndex + 1 : broadcast.rotationIndex,
          broadcastId,
        ]
      );

      logger.info('Broadcast executed', {
        tenantId,
        broadcastId,
        channels: broadcast.channelIds.length,
        executionCount: broadcast.executionCount + 1,
      });
    } catch (error) {
      logger.error('Broadcast execution failed', { tenantId, broadcastId, error });
    }
  }

  // ─── Content Resolution ────────────────────────────────────────────────────

  private async resolveContent(
    tenantId: TenantId,
    broadcast: Broadcast
  ): Promise<BroadcastContent | null> {
    // Custom content takes priority
    if (broadcast.customContent) {
      return broadcast.customContent;
    }

    // Resolve from template
    if (broadcast.templateId) {
      const template = await this.templateEngine.getTemplate(tenantId, broadcast.templateId);
      if (template) return template.content;
    }

    return null;
  }

  private async buildVariables(
    tenantId: TenantId,
    broadcast: Broadcast
  ): Promise<Record<string, string>> {
    const variables: Record<string, string> = {
      server_name: 'Servidor',
      date: new Date().toLocaleDateString('pt-BR'),
      time: new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }),
    };

    // Product rotation: inject current product data
    if (broadcast.productRotation && this.productServiceGetter) {
      try {
        const productService = this.productServiceGetter();
        const products = await productService.listActiveProducts(tenantId);

        if (products.length > 0) {
          const index = broadcast.rotationIndex % products.length;
          const product = products[index];

          variables.product_name = product.name;
          variables.product_description = product.description;
          variables.price = product.price.toFixed(2);
          variables.stock = product.stock.toString();
          variables.product_id = product.id;

          // Build product list for store template
          variables.product_list = products
            .slice(0, 8)
            .map((p) => `• **${p.name}** — R$ ${p.price.toFixed(2)} (${p.stock} em estoque)`)
            .join('\n');
        }
      } catch (error) {
        logger.debug('Failed to load products for broadcast', { error });
      }
    }

    return variables;
  }

  // ─── Cron Task Management ──────────────────────────────────────────────────

  private startTask(tenantId: TenantId, broadcast: Broadcast): void {
    if (this.activeTasks.has(broadcast.id)) {
      this.stopTask(broadcast.id);
    }

    try {
      const task = cron.schedule(
        broadcast.cronExpression,
        () => {
          this.executeBroadcast(tenantId, broadcast.id).catch((error) => {
            logger.error('Cron broadcast execution error', { broadcastId: broadcast.id, error });
          });
        },
        { timezone: broadcast.timezone }
      );

      this.activeTasks.set(broadcast.id, task);
      logger.debug('Broadcast cron task started', {
        broadcastId: broadcast.id,
        cron: broadcast.cronExpression,
        timezone: broadcast.timezone,
      });
    } catch (error) {
      logger.error('Failed to start broadcast cron task', { broadcastId: broadcast.id, error });
    }
  }

  private stopTask(broadcastId: BroadcastId): void {
    const task = this.activeTasks.get(broadcastId);
    if (task) {
      task.stop();
      this.activeTasks.delete(broadcastId);
    }
  }

  /**
   * Loads all active broadcasts from DB and starts their cron tasks.
   * Called on bot startup.
   */
  async startAll(tenantId: TenantId): Promise<number> {
    const broadcasts = await this.listBroadcasts(tenantId, BroadcastStatus.ACTIVE);
    let started = 0;

    for (const broadcast of broadcasts) {
      try {
        this.startTask(tenantId, broadcast);
        started++;
      } catch (error) {
        logger.warn('Failed to start broadcast on boot', { broadcastId: broadcast.id, error });
      }
    }

    logger.info(`Started ${started}/${broadcasts.length} active broadcasts`, { tenantId });
    return started;
  }

  /**
   * Stops all active cron tasks. Called on shutdown.
   */
  stopAll(): void {
    for (const [id, task] of this.activeTasks) {
      task.stop();
      logger.debug('Broadcast cron task stopped', { broadcastId: id });
    }
    this.activeTasks.clear();
  }

  // ─── Execution Logging ─────────────────────────────────────────────────────

  private async logExecution(
    broadcastId: string,
    channelId: string,
    messageId: string | undefined,
    success: boolean,
    error?: string
  ): Promise<void> {
    try {
      await db.query(
        `INSERT INTO broadcast_executions (broadcast_id, channel_id, message_id, success, error)
         VALUES ($1, $2, $3, $4, $5)`,
        [broadcastId, channelId, messageId || null, success, error || null]
      );
    } catch (err) {
      logger.debug('Failed to log broadcast execution', { broadcastId, err });
    }
  }

  // ─── Mapping ───────────────────────────────────────────────────────────────

  private mapRow(row: Record<string, unknown>): Broadcast {
    return {
      id: row.id as string,
      tenantId: row.tenant_id as string,
      name: row.name as string,
      type: row.type as BroadcastType,
      channelIds: (row.channel_ids as string[]) || [],
      templateId: (row.template_id as string) || undefined,
      customContent: row.custom_content
        ? (typeof row.custom_content === 'string' ? JSON.parse(row.custom_content) : row.custom_content) as BroadcastContent
        : undefined,
      cronExpression: row.cron_expression as string,
      timezone: row.timezone as string,
      status: row.status as BroadcastStatus,
      mentionRoleIds: (row.mention_role_ids as string[]) || [],
      productRotation: row.product_rotation as boolean,
      rotationIndex: row.rotation_index as number,
      maxExecutions: row.max_executions as number,
      executionCount: row.execution_count as number,
      lastExecutedAt: (row.last_executed_at as Date) || undefined,
      nextExecutionAt: (row.next_execution_at as Date) || undefined,
      createdBy: row.created_by as string,
      createdAt: row.created_at as Date,
      updatedAt: row.updated_at as Date,
    };
  }
}
