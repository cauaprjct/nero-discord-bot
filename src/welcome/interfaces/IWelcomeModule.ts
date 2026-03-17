import { TenantId } from '../../types';
import { GuildMember } from 'discord.js';

/**
 * Interface for Welcome Module
 * Handles personalized welcome messages for new members using AI
 */
export interface IWelcomeModule {
  /**
   * Generate personalized welcome message for a new member
   * @param tenantId - Tenant identifier
   * @param member - Guild member who joined
   * @returns Generated welcome message
   */
  generateWelcomeMessage(tenantId: TenantId, member: GuildMember): Promise<string>;

  /**
   * Set welcome template configuration for a tenant
   * @param tenantId - Tenant identifier
   * @param template - Welcome template configuration
   */
  setTemplate(tenantId: TenantId, template: WelcomeTemplate): Promise<void>;

  /**
   * Set welcome channel for a tenant
   * @param tenantId - Tenant identifier
   * @param channelId - Channel ID where welcome messages should be sent
   */
  setChannel(tenantId: TenantId, channelId: string): Promise<void>;

  /**
   * Send welcome message to new member
   * @param tenantId - Tenant identifier
   * @param member - Guild member who joined
   * @param message - Welcome message to send
   */
  sendWelcome(tenantId: TenantId, member: GuildMember, message: string): Promise<void>;

  /**
   * Handle member join event
   * @param tenantId - Tenant identifier
   * @param member - Guild member who joined
   */
  handleMemberJoin(tenantId: TenantId, member: GuildMember): Promise<void>;
}

/**
 * Welcome template configuration
 */
export interface WelcomeTemplate {
  baseTemplate: string;
  includeRules: boolean;
  includeServerInfo: boolean;
  analyzeProfile: boolean;
  deliveryMethod: 'channel' | 'dm' | 'both';
}

/**
 * Welcome configuration stored per tenant
 */
export interface WelcomeConfig {
  enabled: boolean;
  channelId?: string;
  template: WelcomeTemplate;
}
