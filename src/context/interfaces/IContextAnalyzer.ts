import { TenantId, UserId, ChannelId, MessageId } from '../../types';

/**
 * Interface for Context Analyzer
 * Analyzes conversational context for more accurate moderation decisions
 */
export interface IContextAnalyzer {
  /**
   * Analyze context of a message considering channel history
   * @param tenantId - Tenant identifier
   * @param message - Message to analyze
   * @param channelHistory - Recent messages from the channel
   * @returns Context analysis result
   */
  analyzeContext(
    tenantId: TenantId,
    message: Message,
    channelHistory: Message[]
  ): Promise<ContextAnalysis>;

  /**
   * Get user reputation score
   * @param tenantId - Tenant identifier
   * @param userId - User identifier
   * @returns User reputation data
   */
  getUserReputation(tenantId: TenantId, userId: UserId): Promise<UserReputation>;

  /**
   * Update user reputation based on behavior
   * @param tenantId - Tenant identifier
   * @param userId - User identifier
   * @param delta - Change in reputation score
   */
  updateReputation(tenantId: TenantId, userId: UserId, delta: number): Promise<void>;

  /**
   * Record a moderation correction for learning
   * @param tenantId - Tenant identifier
   * @param messageId - Message identifier
   * @param wasCorrect - Whether the original decision was correct
   * @param moderatorNote - Optional note from moderator
   */
  recordCorrection(
    tenantId: TenantId,
    messageId: string,
    wasCorrect: boolean,
    moderatorNote?: string
  ): Promise<void>;

  /**
   * Health check for context analyzer
   * @returns true if service is healthy
   */
  healthCheck(): Promise<boolean>;
}

/**
 * Message structure for context analysis
 */
export interface Message {
  id: MessageId;
  content: string;
  authorId: UserId;
  channelId: ChannelId;
  timestamp: Date;
  attachments?: string[];
}

/**
 * Context analysis result
 */
export interface ContextAnalysis {
  conversationTopic: string;
  sentiment: number; // -1 to 1
  isEducational: boolean;
  isQuote: boolean;
  confidenceScore: number;
  relevantHistory: Message[];
  explanation: string;
}

/**
 * User reputation data
 */
export interface UserReputation {
  userId: UserId;
  score: number;
  violations: number;
  corrections: number;
  lastUpdated: Date;
  trustLevel: 'low' | 'medium' | 'high';
}

/**
 * Moderation correction record
 */
export interface ModerationCorrection {
  messageId: string;
  originalDecision: string;
  wasCorrect: boolean;
  moderatorNote?: string;
  timestamp: Date;
}
