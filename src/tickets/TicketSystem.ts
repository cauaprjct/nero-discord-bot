import {
  ITicketSystem,
  Ticket,
  TicketFilter,
  TicketMessage,
  TicketStatistics,
  TicketSystemConfig,
  StatisticsPeriod,
  TicketStatus,
  MessageAttachment,
} from './interfaces/ITicketSystem';
import {
  Client,
  TextChannel,
  ChannelType,
  PermissionFlagsBits,
  Message,
  Collection,
} from 'discord.js';
import dbClient from '../database/client';
import logger from '../utils/logger';

/**
 * Ticket System Implementation
 *
 * Manages support tickets with private channels, participant management,
 * message archival, and comprehensive statistics.
 */
export class TicketSystem implements ITicketSystem {
  private clients: Map<string, Client> = new Map();
  private configs: Map<string, TicketSystemConfig> = new Map();

  /**
   * Register a Discord client for a tenant
   */
  registerClient(tenantId: string, client: Client, config: TicketSystemConfig): void {
    this.clients.set(tenantId, client);
    this.configs.set(tenantId, config);
    logger.info(`Ticket system registered for tenant ${tenantId}`);
  }

  /**
   * Unregister a Discord client for a tenant
   */
  unregisterClient(tenantId: string): void {
    this.clients.delete(tenantId);
    this.configs.delete(tenantId);
    logger.info(`Ticket system unregistered for tenant ${tenantId}`);
  }

  async createTicket(
    tenantId: string,
    userId: string,
    category: string,
    initialMessage: string
  ): Promise<Ticket> {
    const client = this.clients.get(tenantId);
    const config = this.configs.get(tenantId);

    if (!client) {
      throw new Error(`No Discord client registered for tenant ${tenantId}`);
    }

    if (!config) {
      throw new Error(`No ticket system config for tenant ${tenantId}`);
    }

    // Check if user has too many open tickets
    if (config.maxOpenTicketsPerUser) {
      const openTickets = await this.listTickets(tenantId, {
        status: 'open',
        creator: userId,
      });

      if (openTickets.length >= config.maxOpenTicketsPerUser) {
        throw new Error(
          `User has reached maximum open tickets limit (${config.maxOpenTicketsPerUser})`
        );
      }
    }

    // Validate category
    if (config.categories.length > 0 && !config.categories.includes(category)) {
      throw new Error(`Invalid category: ${category}`);
    }

    const dbConnection = await dbClient.getClient();
    try {
      await dbConnection.query('BEGIN');

      // Get next ticket number
      const ticketNumberResult = await dbConnection.query(
        `SELECT COALESCE(MAX(ticket_number), 0) + 1 as next_number 
         FROM tickets 
         WHERE tenant_id = $1`,
        [tenantId]
      );
      const ticketNumber = (ticketNumberResult.rows[0] as { next_number: number }).next_number;

      // Create ticket record
      const ticketId = `ticket_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
      const now = new Date();

      await dbConnection.query(
        `INSERT INTO tickets (id, tenant_id, ticket_number, category, creator_id, status, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [ticketId, tenantId, ticketNumber, category, userId, 'open', now]
      );

      await dbConnection.query('COMMIT');

      // Create Discord channel
      const guild = client.guilds.cache.first();
      if (!guild) {
        throw new Error('No guild found for client');
      }

      const channelName = `ticket-${ticketNumber}`;

      // Find or create ticket category
      let ticketCategory = null;
      if (config.ticketChannelCategory) {
        ticketCategory = guild.channels.cache.find(
          (ch) => ch.name === config.ticketChannelCategory && ch.type === ChannelType.GuildCategory
        );
      }

      // Create private channel
      const channel = await guild.channels.create({
        name: channelName,
        type: ChannelType.GuildText,
        parent: ticketCategory?.id,
        permissionOverwrites: [
          {
            id: guild.id,
            deny: [PermissionFlagsBits.ViewChannel],
          },
          {
            id: userId,
            allow: [
              PermissionFlagsBits.ViewChannel,
              PermissionFlagsBits.SendMessages,
              PermissionFlagsBits.ReadMessageHistory,
            ],
          },
          // Add support roles
          ...config.supportRoles.map((roleId) => ({
            id: roleId,
            allow: [
              PermissionFlagsBits.ViewChannel,
              PermissionFlagsBits.SendMessages,
              PermissionFlagsBits.ReadMessageHistory,
              PermissionFlagsBits.ManageMessages,
            ],
          })),
        ],
      });

      // Update ticket with channel ID
      await dbClient.query('UPDATE tickets SET channel_id = $1 WHERE id = $2', [
        channel.id,
        ticketId,
      ]);

      // Send initial message
      await channel.send({
        embeds: [
          {
            title: `Ticket #${ticketNumber} - ${category}`,
            description: initialMessage,
            color: 0x00ff00,
            fields: [
              {
                name: 'Created by',
                value: `<@${userId}>`,
                inline: true,
              },
              {
                name: 'Category',
                value: category,
                inline: true,
              },
              {
                name: 'Created at',
                value: now.toISOString(),
                inline: true,
              },
            ],
            footer: {
              text: 'Support will be with you shortly',
            },
          },
        ],
      });

      // Notify support roles
      if (config.notificationChannel) {
        const notifChannel = guild.channels.cache.get(config.notificationChannel) as TextChannel;
        if (notifChannel) {
          const roleMentions = config.supportRoles.map((roleId) => `<@&${roleId}>`).join(' ');
          await notifChannel.send({
            content: roleMentions,
            embeds: [
              {
                title: '🎫 New Ticket Created',
                description: `Ticket #${ticketNumber} has been created`,
                color: 0x0099ff,
                fields: [
                  {
                    name: 'Category',
                    value: category,
                    inline: true,
                  },
                  {
                    name: 'Created by',
                    value: `<@${userId}>`,
                    inline: true,
                  },
                  {
                    name: 'Channel',
                    value: `<#${channel.id}>`,
                    inline: true,
                  },
                ],
              },
            ],
          });
        }
      }

      logger.info(`Ticket ${ticketNumber} created for tenant ${tenantId} by user ${userId}`);

      return {
        id: ticketId,
        tenantId,
        ticketNumber,
        category,
        creator: userId,
        channelId: channel.id,
        status: 'open',
        participants: [userId, ...config.supportRoles],
        createdAt: now,
      };
    } catch (error) {
      await dbConnection.query('ROLLBACK');
      logger.error('Error creating ticket:', error);
      throw error;
    } finally {
      dbConnection.release();
    }
  }

  async closeTicket(
    tenantId: string,
    ticketId: string,
    closedBy: string,
    reason?: string
  ): Promise<void> {
    const client = this.clients.get(tenantId);

    if (!client) {
      throw new Error(`No Discord client registered for tenant ${tenantId}`);
    }

    const ticket = await this.getTicket(tenantId, ticketId);
    if (!ticket) {
      throw new Error(`Ticket ${ticketId} not found`);
    }

    if (ticket.status === 'closed') {
      throw new Error(`Ticket ${ticketId} is already closed`);
    }

    const guild = client.guilds.cache.first();
    if (!guild) {
      throw new Error('No guild found for client');
    }

    const channel = guild.channels.cache.get(ticket.channelId) as TextChannel;
    if (!channel) {
      throw new Error(`Channel ${ticket.channelId} not found`);
    }

    // Archive messages
    await this.archiveTicketMessages(tenantId, ticketId, channel);

    // Update ticket status
    const closedAt = new Date();
    await dbClient.query(
      `UPDATE tickets 
       SET status = $1, closed_at = $2, closed_by = $3, close_reason = $4
       WHERE id = $5`,
      ['closed', closedAt, closedBy, reason, ticketId]
    );

    // Send closing message
    await channel.send({
      embeds: [
        {
          title: '🔒 Ticket Closed',
          description: reason || 'This ticket has been closed',
          color: 0xff0000,
          fields: [
            {
              name: 'Closed by',
              value: `<@${closedBy}>`,
              inline: true,
            },
            {
              name: 'Closed at',
              value: closedAt.toISOString(),
              inline: true,
            },
          ],
          footer: {
            text: 'This channel will be deleted in 10 seconds',
          },
        },
      ],
    });

    // Send summary to creator via DM
    try {
      const creator = await guild.members.fetch(ticket.creator);
      const messages = await this.getTicketMessages(tenantId, ticketId);
      const resolutionTime = closedAt.getTime() - ticket.createdAt.getTime();
      const resolutionHours = Math.floor(resolutionTime / (1000 * 60 * 60));
      const resolutionMinutes = Math.floor((resolutionTime % (1000 * 60 * 60)) / (1000 * 60));

      await creator.send({
        embeds: [
          {
            title: `Ticket #${ticket.ticketNumber} Summary`,
            description: `Your ticket has been closed`,
            color: 0x0099ff,
            fields: [
              {
                name: 'Category',
                value: ticket.category,
                inline: true,
              },
              {
                name: 'Resolution Time',
                value: `${resolutionHours}h ${resolutionMinutes}m`,
                inline: true,
              },
              {
                name: 'Messages',
                value: messages.length.toString(),
                inline: true,
              },
              {
                name: 'Reason',
                value: reason || 'No reason provided',
              },
            ],
          },
        ],
      });
    } catch (error) {
      logger.warn(`Could not send ticket summary to user ${ticket.creator}:`, error);
    }

    // Delete channel after delay
    setTimeout(() => {
      channel
        .delete()
        .then(() => {
          logger.info(`Ticket channel ${ticket.channelId} deleted`);
        })
        .catch((error) => {
          logger.error(`Error deleting ticket channel ${ticket.channelId}:`, error);
        });
    }, 10000);

    logger.info(`Ticket ${ticket.ticketNumber} closed by ${closedBy}`);
  }

  private async archiveTicketMessages(
    _tenantId: string,
    ticketId: string,
    channel: TextChannel
  ): Promise<void> {
    try {
      const messages: Message[] = [];
      let lastId: string | undefined;

      // Fetch all messages
      let hasMore = true;
      while (hasMore) {
        const options: { limit: number; before?: string } = { limit: 100 };
        if (lastId) {
          options.before = lastId;
        }

        const batch: Collection<string, Message> = await channel.messages.fetch(options);
        if (batch.size === 0) break;

        messages.push(...batch.values());
        lastId = batch.last()?.id;

        hasMore = batch.size === 100;
      }

      // Sort messages by timestamp (oldest first)
      messages.sort((a, b) => a.createdTimestamp - b.createdTimestamp);

      // Archive to database
      const dbConnection = await dbClient.getClient();
      try {
        await dbConnection.query('BEGIN');

        for (const message of messages) {
          const attachments = Array.from(message.attachments.values()).map((att) => ({
            url: att.url,
            filename: att.name || 'unknown',
            size: att.size,
            contentType: att.contentType || 'application/octet-stream',
          }));

          await dbConnection.query(
            `INSERT INTO ticket_messages (id, ticket_id, user_id, content, attachments, timestamp)
             VALUES ($1, $2, $3, $4, $5, $6)`,
            [
              message.id,
              ticketId,
              message.author.id,
              message.content,
              JSON.stringify(attachments),
              message.createdAt,
            ]
          );
        }

        await dbConnection.query('COMMIT');
        logger.info(`Archived ${messages.length} messages for ticket ${ticketId}`);
      } catch (error) {
        await dbConnection.query('ROLLBACK');
        throw error;
      } finally {
        dbConnection.release();
      }
    } catch (error) {
      logger.error(`Error archiving ticket messages:`, error);
      throw error;
    }
  }

  async addParticipant(tenantId: string, ticketId: string, userId: string): Promise<void> {
    const client = this.clients.get(tenantId);
    if (!client) {
      throw new Error(`No Discord client registered for tenant ${tenantId}`);
    }

    const ticket = await this.getTicket(tenantId, ticketId);
    if (!ticket) {
      throw new Error(`Ticket ${ticketId} not found`);
    }

    if (ticket.status === 'closed') {
      throw new Error(`Cannot add participant to closed ticket`);
    }

    const guild = client.guilds.cache.first();
    if (!guild) {
      throw new Error('No guild found for client');
    }

    const channel = guild.channels.cache.get(ticket.channelId) as TextChannel;
    if (!channel) {
      throw new Error(`Channel ${ticket.channelId} not found`);
    }

    // Add permissions to channel
    await channel.permissionOverwrites.create(userId, {
      ViewChannel: true,
      SendMessages: true,
      ReadMessageHistory: true,
    });

    await channel.send({
      embeds: [
        {
          description: `<@${userId}> has been added to the ticket`,
          color: 0x00ff00,
        },
      ],
    });

    logger.info(`User ${userId} added to ticket ${ticketId}`);
  }

  async removeParticipant(tenantId: string, ticketId: string, userId: string): Promise<void> {
    const client = this.clients.get(tenantId);
    if (!client) {
      throw new Error(`No Discord client registered for tenant ${tenantId}`);
    }

    const ticket = await this.getTicket(tenantId, ticketId);
    if (!ticket) {
      throw new Error(`Ticket ${ticketId} not found`);
    }

    if (ticket.status === 'closed') {
      throw new Error(`Cannot remove participant from closed ticket`);
    }

    if (ticket.creator === userId) {
      throw new Error(`Cannot remove ticket creator`);
    }

    const guild = client.guilds.cache.first();
    if (!guild) {
      throw new Error('No guild found for client');
    }

    const channel = guild.channels.cache.get(ticket.channelId) as TextChannel;
    if (!channel) {
      throw new Error(`Channel ${ticket.channelId} not found`);
    }

    // Remove permissions from channel
    await channel.permissionOverwrites.delete(userId);

    await channel.send({
      embeds: [
        {
          description: `<@${userId}> has been removed from the ticket`,
          color: 0xff9900,
        },
      ],
    });

    logger.info(`User ${userId} removed from ticket ${ticketId}`);
  }

  async getTicket(tenantId: string, ticketId: string): Promise<Ticket | null> {
    const result = await dbClient.query<{
      id: string;
      tenant_id: string;
      ticket_number: number;
      category: string;
      creator_id: string;
      channel_id: string;
      status: string;
      created_at: Date;
      closed_at: Date | null;
      closed_by: string | null;
      close_reason: string | null;
    }>(
      `SELECT id, tenant_id, ticket_number, category, creator_id, channel_id, 
              status, created_at, closed_at, closed_by, close_reason
       FROM tickets
       WHERE tenant_id = $1 AND id = $2`,
      [tenantId, ticketId]
    );

    if (result.length === 0) {
      return null;
    }

    const row = result[0];
    return {
      id: row.id,
      tenantId: row.tenant_id,
      ticketNumber: row.ticket_number,
      category: row.category,
      creator: row.creator_id,
      channelId: row.channel_id,
      status: row.status as TicketStatus,
      participants: [], // Would need separate query to get all participants
      createdAt: row.created_at,
      closedAt: row.closed_at || undefined,
      closedBy: row.closed_by || undefined,
      closeReason: row.close_reason || undefined,
    };
  }

  async listTickets(tenantId: string, filter?: TicketFilter): Promise<Ticket[]> {
    let query = `
      SELECT id, tenant_id, ticket_number, category, creator_id, channel_id,
             status, created_at, closed_at, closed_by, close_reason
      FROM tickets
      WHERE tenant_id = $1
    `;
    const params: unknown[] = [tenantId];
    let paramIndex = 2;

    if (filter?.status) {
      query += ` AND status = $${paramIndex}`;
      params.push(filter.status);
      paramIndex++;
    }

    if (filter?.category) {
      query += ` AND category = $${paramIndex}`;
      params.push(filter.category);
      paramIndex++;
    }

    if (filter?.creator) {
      query += ` AND creator_id = $${paramIndex}`;
      params.push(filter.creator);
      paramIndex++;
    }

    if (filter?.createdAfter) {
      query += ` AND created_at >= $${paramIndex}`;
      params.push(filter.createdAfter);
      paramIndex++;
    }

    if (filter?.createdBefore) {
      query += ` AND created_at <= $${paramIndex}`;
      params.push(filter.createdBefore);
      paramIndex++;
    }

    query += ' ORDER BY created_at DESC';

    const result = await dbClient.query<{
      id: string;
      tenant_id: string;
      ticket_number: number;
      category: string;
      creator_id: string;
      channel_id: string;
      status: string;
      created_at: Date;
      closed_at: Date | null;
      closed_by: string | null;
      close_reason: string | null;
    }>(query, params);

    return result.map((row) => ({
      id: row.id,
      tenantId: row.tenant_id,
      ticketNumber: row.ticket_number,
      category: row.category,
      creator: row.creator_id,
      channelId: row.channel_id,
      status: row.status as TicketStatus,
      participants: [],
      createdAt: row.created_at,
      closedAt: row.closed_at || undefined,
      closedBy: row.closed_by || undefined,
      closeReason: row.close_reason || undefined,
    }));
  }

  async getTicketMessages(_tenantId: string, ticketId: string): Promise<TicketMessage[]> {
    const result = await dbClient.query<{
      id: string;
      ticket_id: string;
      user_id: string;
      content: string;
      attachments: string;
      timestamp: Date;
    }>(
      `SELECT id, ticket_id, user_id, content, attachments, timestamp
       FROM ticket_messages
       WHERE ticket_id = $1
       ORDER BY timestamp ASC`,
      [ticketId]
    );

    return result.map((row) => ({
      id: row.id,
      ticketId: row.ticket_id,
      userId: row.user_id,
      content: row.content,
      attachments: JSON.parse(row.attachments || '[]') as MessageAttachment[],
      timestamp: row.timestamp,
    }));
  }

  async updateCategory(tenantId: string, ticketId: string, category: string): Promise<void> {
    const config = this.configs.get(tenantId);
    if (config && config.categories.length > 0 && !config.categories.includes(category)) {
      throw new Error(`Invalid category: ${category}`);
    }

    await dbClient.query('UPDATE tickets SET category = $1 WHERE tenant_id = $2 AND id = $3', [
      category,
      tenantId,
      ticketId,
    ]);

    logger.info(`Ticket ${ticketId} category updated to ${category}`);
  }

  async getStatistics(tenantId: string, period?: StatisticsPeriod): Promise<TicketStatistics> {
    let dateFilter = '';
    if (period && period !== 'all') {
      const now = new Date();
      let startDate: Date;

      switch (period) {
        case 'day':
          startDate = new Date(now.getTime() - 24 * 60 * 60 * 1000);
          break;
        case 'week':
          startDate = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
          break;
        case 'month':
          startDate = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
          break;
        default:
          startDate = new Date(0);
      }

      dateFilter = ` AND created_at >= '${startDate.toISOString()}'`;
    }

    // Get total and status counts
    const countResult = await dbClient.query<{
      total: string;
      open: string;
      closed: string;
    }>(
      `SELECT 
         COUNT(*) as total,
         COUNT(*) FILTER (WHERE status = 'open') as open,
         COUNT(*) FILTER (WHERE status = 'closed') as closed
       FROM tickets
       WHERE tenant_id = $1${dateFilter}`,
      [tenantId]
    );

    // Get average resolution time
    const resolutionResult = await dbClient.query<{
      avg_resolution: string | null;
    }>(
      `SELECT AVG(EXTRACT(EPOCH FROM (closed_at - created_at)) * 1000) as avg_resolution
       FROM tickets
       WHERE tenant_id = $1 AND status = 'closed'${dateFilter}`,
      [tenantId]
    );

    // Get tickets by category
    const categoryResult = await dbClient.query<{
      category: string;
      count: string;
    }>(
      `SELECT category, COUNT(*) as count
       FROM tickets
       WHERE tenant_id = $1${dateFilter}
       GROUP BY category`,
      [tenantId]
    );

    // Get tickets by creator
    const creatorResult = await dbClient.query<{
      creator_id: string;
      count: string;
    }>(
      `SELECT creator_id, COUNT(*) as count
       FROM tickets
       WHERE tenant_id = $1${dateFilter}
       GROUP BY creator_id
       ORDER BY count DESC
       LIMIT 10`,
      [tenantId]
    );

    const ticketsByCategory: Record<string, number> = {};
    categoryResult.forEach((row) => {
      ticketsByCategory[row.category] = parseInt(row.count, 10);
    });

    const ticketsByCreator: Record<string, number> = {};
    creatorResult.forEach((row) => {
      ticketsByCreator[row.creator_id] = parseInt(row.count, 10);
    });

    return {
      totalTickets: parseInt(countResult[0].total, 10),
      openTickets: parseInt(countResult[0].open, 10),
      closedTickets: parseInt(countResult[0].closed, 10),
      averageResolutionTime: parseFloat(resolutionResult[0].avg_resolution || '0') || 0,
      ticketsByCategory,
      ticketsByCreator,
    };
  }
}
