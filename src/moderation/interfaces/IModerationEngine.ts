import { TenantId, UserId, ChannelId } from '../../types';
import { Message, ContextAnalysis } from '../../context/interfaces/IContextAnalyzer';

/**
 * Interface for Moderation Engine
 * Handles automatic content moderation with AI-powered analysis
 */
export interface IModerationEngine {
  /**
   * Analyze a text message for policy violations
   * @param tenantId - Tenant identifier
   * @param message - Message to analyze
   * @returns Moderation result
   */
  analyzeMessage(tenantId: TenantId, message: Message): Promise<ModerationResult>;

  /**
   * Analyze an image for inappropriate content
   * @param tenantId - Tenant identifier
   * @param imageUrl - URL of the image to analyze
   * @returns Moderation result
   */
  analyzeImage(tenantId: TenantId, imageUrl: string): Promise<ModerationResult>;

  /**
   * Execute a moderation action
   * @param tenantId - Tenant identifier
   * @param action - Action to execute
   * @param target - Target user
   * @param reason - Reason for the action
   */
  executeAction(
    tenantId: TenantId,
    action: ModerationAction,
    target: UserId,
    reason: string
  ): Promise<void>;

  /**
   * Update moderation rules for a tenant
   * @param tenantId - Tenant identifier
   * @param rules - New moderation rules
   */
  updateRules(tenantId: TenantId, rules: ModerationRules): Promise<void>;

  /**
   * Add a term to the whitelist
   * @param tenantId - Tenant identifier
   * @param term - Term to whitelist
   */
  addToWhitelist(tenantId: TenantId, term: string): Promise<void>;

  /**
   * Add a term to the blacklist
   * @param tenantId - Tenant identifier
   * @param term - Term to blacklist
   */
  addToBlacklist(tenantId: TenantId, term: string): Promise<void>;

  /**
   * Remove a term from the whitelist
   * @param tenantId - Tenant identifier
   * @param term - Term to remove
   */
  removeFromWhitelist(tenantId: TenantId, term: string): Promise<void>;

  /**
   * Remove a term from the blacklist
   * @param tenantId - Tenant identifier
   * @param term - Term to remove
   */
  removeFromBlacklist(tenantId: TenantId, term: string): Promise<void>;

  /**
   * Health check for moderation engine
   * @returns true if service is healthy
   */
  healthCheck(): Promise<boolean>;
}

/**
 * Moderation result from content analysis
 */
export interface ModerationResult {
  isViolation: boolean;
  confidence: number;
  categories: ViolationCategory[];
  suggestedAction: ModerationAction;
  context?: ContextAnalysis;
  explanation: string;
}

/**
 * Types of content violations
 */
export type ViolationCategory =
  | 'spam'
  | 'toxicity'
  | 'harassment'
  | 'nsfw'
  | 'hate_speech'
  | 'self_harm'
  | 'violence'
  | 'adult_content'
  | 'gore';

/**
 * Moderation actions that can be taken
 */
export type ModerationAction = 'none' | 'warn' | 'delete' | 'mute' | 'kick' | 'ban';

/**
 * Moderation rules configuration
 */
export interface ModerationRules {
  enabled: boolean;
  sensitivity: 'low' | 'medium' | 'high';
  autoActions: {
    spam: ModerationAction;
    toxicity: ModerationAction;
    nsfw: ModerationAction;
    hate_speech: ModerationAction;
    violence: ModerationAction;
  };
  monitoredChannels: ChannelId[];
  exemptRoles: string[];
  customCategories?: CustomCategory[];
}

/**
 * Custom content category for filtering
 */
export interface CustomCategory {
  name: string;
  description: string;
  keywords: string[];
  action: ModerationAction;
}

/**
 * Content filter for images
 */
export interface IContentFilter {
  /**
   * Analyze image for inappropriate content
   * @param tenantId - Tenant identifier
   * @param imageUrl - URL of the image
   * @returns Filter result
   */
  analyzeImage(tenantId: TenantId, imageUrl: string): Promise<ContentFilterResult>;

  /**
   * Check if content category is blocked
   * @param tenantId - Tenant identifier
   * @param category - Category to check
   * @returns true if blocked
   */
  isCategoryBlocked(tenantId: TenantId, category: string): Promise<boolean>;

  /**
   * Update blocked categories for a tenant
   * @param tenantId - Tenant identifier
   * @param categories - Categories to block
   */
  updateBlockedCategories(tenantId: TenantId, categories: string[]): Promise<void>;
}

/**
 * Content filter result
 */
export interface ContentFilterResult {
  isBlocked: boolean;
  detectedCategories: string[];
  confidence: number;
  description: string;
}
