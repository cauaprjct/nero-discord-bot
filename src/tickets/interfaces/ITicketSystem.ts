/**
 * Ticket System Interface
 *
 * Manages support ticket system with:
 * - Private channel creation for tickets
 * - User and support role management
 * - Unique numbering and timestamps
 * - Message history archival on close
 * - Ticket categorization
 * - Support role notifications
 */

export interface ITicketSystem {
  /**
   * Create a new support ticket
   * @returns The created ticket
   */
  createTicket(
    tenantId: string,
    userId: string,
    category: string,
    initialMessage: string
  ): Promise<Ticket>;

  /**
   * Close an existing ticket
   */
  closeTicket(tenantId: string, ticketId: string, closedBy: string, reason?: string): Promise<void>;

  /**
   * Add a participant to a ticket
   */
  addParticipant(tenantId: string, ticketId: string, userId: string): Promise<void>;

  /**
   * Remove a participant from a ticket
   */
  removeParticipant(tenantId: string, ticketId: string, userId: string): Promise<void>;

  /**
   * Get a specific ticket
   */
  getTicket(tenantId: string, ticketId: string): Promise<Ticket | null>;

  /**
   * List tickets with optional filtering
   */
  listTickets(tenantId: string, filter?: TicketFilter): Promise<Ticket[]>;

  /**
   * Get ticket message history
   */
  getTicketMessages(tenantId: string, ticketId: string): Promise<TicketMessage[]>;

  /**
   * Update ticket category
   */
  updateCategory(tenantId: string, ticketId: string, category: string): Promise<void>;

  /**
   * Get ticket statistics for a tenant
   */
  getStatistics(tenantId: string, period?: StatisticsPeriod): Promise<TicketStatistics>;
}

export interface Ticket {
  id: string;
  tenantId: string;
  ticketNumber: number;
  category: string;
  creator: string;
  channelId: string;
  status: TicketStatus;
  participants: string[];
  createdAt: Date;
  closedAt?: Date;
  closedBy?: string;
  closeReason?: string;
}

export type TicketStatus = 'open' | 'closed';

export interface TicketFilter {
  status?: TicketStatus;
  category?: string;
  creator?: string;
  createdAfter?: Date;
  createdBefore?: Date;
}

export interface TicketMessage {
  id: string;
  ticketId: string;
  userId: string;
  content: string;
  attachments: MessageAttachment[];
  timestamp: Date;
}

export interface MessageAttachment {
  url: string;
  filename: string;
  size: number;
  contentType: string;
}

export type StatisticsPeriod = 'day' | 'week' | 'month' | 'all';

export interface TicketStatistics {
  totalTickets: number;
  openTickets: number;
  closedTickets: number;
  averageResolutionTime: number; // in milliseconds
  ticketsByCategory: Record<string, number>;
  ticketsByCreator: Record<string, number>;
}

export interface TicketSystemConfig {
  supportRoles: string[];
  categories: string[];
  ticketChannelCategory?: string;
  notificationChannel?: string;
  archiveCategory?: string;
  maxOpenTicketsPerUser?: number;
}
