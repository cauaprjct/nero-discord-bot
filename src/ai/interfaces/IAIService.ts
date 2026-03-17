import { TenantId, ChannelId, UserId } from '../../types';

/**
 * Interface for AI Service
 * Handles integration with Gemini 2.5 API for text and vision processing
 */
export interface IAIService {
  /**
   * Process text with AI using conversation context
   * @param tenantId - Tenant identifier
   * @param prompt - User prompt to process
   * @param context - Optional conversation context
   * @returns AI response
   */
  processText(
    tenantId: TenantId,
    prompt: string,
    context?: ConversationContext
  ): Promise<AIResponse>;

  /**
   * Analyze image content using Gemini Vision
   * @param tenantId - Tenant identifier
   * @param imageUrl - URL of the image to analyze
   * @param prompt - Optional prompt for specific analysis
   * @returns Vision analysis result
   */
  analyzeImage(tenantId: TenantId, imageUrl: string, prompt?: string): Promise<VisionAnalysis>;

  /**
   * Get conversation context for a user in a channel
   * @param tenantId - Tenant identifier
   * @param channelId - Channel identifier
   * @param userId - User identifier
   * @returns Conversation context
   */
  getContext(
    tenantId: TenantId,
    channelId: ChannelId,
    userId: UserId
  ): Promise<ConversationContext | null>;

  /**
   * Update conversation context
   * @param tenantId - Tenant identifier
   * @param context - Updated conversation context
   */
  updateContext(tenantId: TenantId, context: ConversationContext): Promise<void>;

  /**
   * Clear conversation context for a channel
   * @param tenantId - Tenant identifier
   * @param channelId - Channel identifier
   */
  clearContext(tenantId: TenantId, channelId: ChannelId): Promise<void>;

  /**
   * Set personality configuration for a tenant
   * @param tenantId - Tenant identifier
   * @param personality - Personality configuration
   */
  setPersonality(tenantId: TenantId, personality: PersonalityConfig): Promise<void>;

  /**
   * Health check for AI service
   * @returns true if service is healthy
   */
  healthCheck(): Promise<boolean>;
}

/**
 * Conversation context for maintaining chat history
 */
export interface ConversationContext {
  channelId: ChannelId;
  userId: UserId;
  messages: ContextMessage[];
  maxMessages: number;
  createdAt: Date;
  updatedAt: Date;
}

/**
 * Individual message in conversation context
 */
export interface ContextMessage {
  role: 'user' | 'assistant';
  content: string;
  timestamp: Date;
}

/**
 * AI response from text processing
 */
export interface AIResponse {
  text: string;
  model: string;
  tokensUsed?: number;
  finishReason?: string;
  processingTime: number;
}

/**
 * Vision analysis result
 */
export interface VisionAnalysis {
  description: string;
  isInappropriate: boolean;
  inappropriateCategories: string[];
  confidence: number;
  detectedObjects?: string[];
  detectedText?: string;
  processingTime: number;
}

/**
 * Personality configuration for AI responses
 */
export interface PersonalityConfig {
  systemPrompt: string;
  tone: 'formal' | 'casual' | 'friendly' | 'professional';
  language: string;
  customInstructions?: string;
}
