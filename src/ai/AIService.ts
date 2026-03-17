import {
  GoogleGenerativeAI,
  GenerativeModel,
  HarmCategory,
  HarmBlockThreshold,
} from '@google/generative-ai';
import logger from '../utils/logger';
import db from '../database/client';
import redisClient from '../database/redis';
import { TenantId, ChannelId, UserId } from '../types';
import {
  IAIService,
  ConversationContext,
  ContextMessage,
  AIResponse,
  VisionAnalysis,
  PersonalityConfig,
} from './interfaces/IAIService';

import config from '../config';

/**
 * Circuit breaker states
 */
enum CircuitState {
  CLOSED = 'closed',
  OPEN = 'open',
  HALF_OPEN = 'half-open',
}

/**
 * Circuit breaker for API calls
 */
class CircuitBreaker {
  private state: CircuitState = CircuitState.CLOSED;
  private failureCount: number = 0;
  private lastFailureTime: number = 0;
  private readonly failureThreshold: number = 5;
  private readonly timeout: number = 60000; // 60 seconds
  private readonly halfOpenRequests: number = 1;
  private halfOpenAttempts: number = 0;

  async execute<T>(fn: () => Promise<T>): Promise<T> {
    if (this.state === CircuitState.OPEN) {
      if (Date.now() - this.lastFailureTime > this.timeout) {
        this.state = CircuitState.HALF_OPEN;
        this.halfOpenAttempts = 0;
        logger.info('Circuit breaker entering half-open state');
      } else {
        throw new Error('Circuit breaker is OPEN - service unavailable');
      }
    }

    try {
      const result = await fn();
      this.onSuccess();
      return result;
    } catch (error) {
      this.onFailure();
      throw error;
    }
  }

  private onSuccess(): void {
    if (this.state === CircuitState.HALF_OPEN) {
      this.halfOpenAttempts++;
      if (this.halfOpenAttempts >= this.halfOpenRequests) {
        this.state = CircuitState.CLOSED;
        this.failureCount = 0;
        logger.info('Circuit breaker closed - service recovered');
      }
    } else {
      this.failureCount = 0;
    }
  }

  private onFailure(): void {
    this.failureCount++;
    this.lastFailureTime = Date.now();

    if (this.failureCount >= this.failureThreshold) {
      this.state = CircuitState.OPEN;
      logger.error('Circuit breaker opened - too many failures', {
        failureCount: this.failureCount,
      });
    }
  }

  getState(): CircuitState {
    return this.state;
  }
}

/**
 * Rate limiter for API calls
 */
class RateLimiter {
  private readonly maxRequests: number = 60; // 60 requests per minute
  private readonly windowMs: number = 60000; // 1 minute

  async checkLimit(tenantId: TenantId): Promise<boolean> {
    const key = `rate_limit:ai:${tenantId}`;
    const current = await redisClient.get(key);

    if (!current) {
      await redisClient.set(key, '1', Math.ceil(this.windowMs / 1000));
      return true;
    }

    const count = parseInt(current, 10);
    if (count >= this.maxRequests) {
      return false;
    }

    await redisClient.incr(key);
    return true;
  }
}

/**
 * AI Service implementation
 * Integrates with Google Gemini 2.5 API for text and vision processing
 */
export class AIService implements IAIService {
  private genAI: GoogleGenerativeAI;
  private textModel: GenerativeModel;
  private visionModel: GenerativeModel;
  private circuitBreaker: CircuitBreaker;
  private rateLimiter: RateLimiter;
  private personalities: Map<TenantId, PersonalityConfig>;

  constructor() {
    if (!config.gemini.apiKey) {
      throw new Error('GEMINI_API_KEY is not configured');
    }

    this.genAI = new GoogleGenerativeAI(config.gemini.apiKey);

    // Initialize text model (Gemini 2.5)
    this.textModel = this.genAI.getGenerativeModel({
      model: 'gemini-2.0-flash-exp',
      safetySettings: [
        {
          category: HarmCategory.HARM_CATEGORY_HARASSMENT,
          threshold: HarmBlockThreshold.BLOCK_MEDIUM_AND_ABOVE,
        },
        {
          category: HarmCategory.HARM_CATEGORY_HATE_SPEECH,
          threshold: HarmBlockThreshold.BLOCK_MEDIUM_AND_ABOVE,
        },
        {
          category: HarmCategory.HARM_CATEGORY_SEXUALLY_EXPLICIT,
          threshold: HarmBlockThreshold.BLOCK_MEDIUM_AND_ABOVE,
        },
        {
          category: HarmCategory.HARM_CATEGORY_DANGEROUS_CONTENT,
          threshold: HarmBlockThreshold.BLOCK_MEDIUM_AND_ABOVE,
        },
      ],
    });

    // Initialize vision model
    this.visionModel = this.genAI.getGenerativeModel({
      model: 'gemini-2.0-flash-exp',
    });

    this.circuitBreaker = new CircuitBreaker();
    this.rateLimiter = new RateLimiter();
    this.personalities = new Map();

    logger.info('AI Service initialized');
  }

  /**
   * Process text with AI using conversation context
   */
  async processText(
    tenantId: TenantId,
    prompt: string,
    context?: ConversationContext
  ): Promise<AIResponse> {
    const startTime = Date.now();

    try {
      // Check rate limit
      const allowed = await this.rateLimiter.checkLimit(tenantId);
      if (!allowed) {
        throw new Error('Rate limit exceeded for AI requests');
      }

      // Get personality configuration
      const personality = this.personalities.get(tenantId);

      // Build conversation history
      const history =
        context?.messages.map((msg) => ({
          role: msg.role,
          parts: [{ text: msg.content }],
        })) || [];

      // Add system prompt if personality is configured
      let systemInstruction = '';
      if (personality) {
        systemInstruction = this.buildSystemPrompt(personality);
      }

      // Execute with circuit breaker
      const result = await this.circuitBreaker.execute(async () => {
        // If we have a system instruction, prepend it to the first message
        let fullPrompt = prompt;
        if (systemInstruction && history.length === 0) {
          fullPrompt = `${systemInstruction}\n\n${prompt}`;
        }

        const chat = this.textModel.startChat({
          history,
        });

        const response = await chat.sendMessage(fullPrompt);
        return response;
      });

      const text = result.response.text();
      const processingTime = Date.now() - startTime;

      logger.debug('AI text processed', {
        tenantId,
        promptLength: prompt.length,
        responseLength: text.length,
        processingTime,
      });

      return {
        text,
        model: 'gemini-2.0-flash-exp',
        processingTime,
      };
    } catch (error) {
      logger.error('AI text processing failed', {
        tenantId,
        error: error instanceof Error ? error.message : 'Unknown error',
      });
      throw new Error('Failed to process text with AI');
    }
  }

  /**
   * Analyze image content using Gemini Vision
   */
  async analyzeImage(
    tenantId: TenantId,
    imageUrl: string,
    prompt?: string
  ): Promise<VisionAnalysis> {
    const startTime = Date.now();

    try {
      // Check rate limit
      const allowed = await this.rateLimiter.checkLimit(tenantId);
      if (!allowed) {
        throw new Error('Rate limit exceeded for AI requests');
      }

      // Fetch image data
      const imageData = await this.fetchImageData(imageUrl);

      // Default prompt for content analysis
      const analysisPrompt =
        prompt ||
        `Analyze this image and provide:
1. A detailed description of what you see
2. Whether the content is inappropriate (violence, adult content, hate symbols, etc.)
3. List any inappropriate categories if found
4. Any text visible in the image
5. Main objects or subjects detected

Respond in JSON format with keys: description, isInappropriate, inappropriateCategories (array), detectedText, detectedObjects (array)`;

      // Execute with circuit breaker
      const result = await this.circuitBreaker.execute(async () => {
        const response = await this.visionModel.generateContent([
          analysisPrompt,
          {
            inlineData: {
              data: imageData.data,
              mimeType: imageData.mimeType,
            },
          },
        ]);
        return response;
      });

      const text = result.response.text();
      const processingTime = Date.now() - startTime;

      // Parse JSON response
      let analysis: VisionAnalysis;
      try {
        const parsed = JSON.parse(text);
        analysis = {
          description: parsed.description || text,
          isInappropriate: parsed.isInappropriate || false,
          inappropriateCategories: parsed.inappropriateCategories || [],
          confidence: 0.85, // Gemini doesn't provide confidence, using default
          detectedObjects: parsed.detectedObjects,
          detectedText: parsed.detectedText,
          processingTime,
        };
      } catch {
        // If JSON parsing fails, use text as description
        analysis = {
          description: text,
          isInappropriate: false,
          inappropriateCategories: [],
          confidence: 0.7,
          processingTime,
        };
      }

      logger.debug('AI image analyzed', {
        tenantId,
        imageUrl,
        isInappropriate: analysis.isInappropriate,
        processingTime,
      });

      return analysis;
    } catch (error) {
      logger.error('AI image analysis failed', {
        tenantId,
        imageUrl,
        error: error instanceof Error ? error.message : 'Unknown error',
      });
      throw new Error('Failed to analyze image with AI');
    }
  }

  /**
   * Get conversation context for a user in a channel
   */
  async getContext(
    tenantId: TenantId,
    channelId: ChannelId,
    userId: UserId
  ): Promise<ConversationContext | null> {
    try {
      // Try Redis cache first
      const cacheKey = `context:${tenantId}:${channelId}:${userId}`;
      const cached = await redisClient.get(cacheKey);

      if (cached) {
        return JSON.parse(cached);
      }

      // Fallback to database
      const rows = await db.query<{
        id: string;
        tenant_id: string;
        channel_id: string;
        user_id: string;
        messages: ContextMessage[];
        created_at: Date;
        updated_at: Date;
      }>(
        `SELECT * FROM conversation_contexts 
         WHERE tenant_id = $1 AND channel_id = $2 AND user_id = $3`,
        [tenantId, channelId, userId]
      );

      if (rows.length === 0) {
        return null;
      }

      const context: ConversationContext = {
        channelId: rows[0].channel_id,
        userId: rows[0].user_id,
        messages: rows[0].messages,
        maxMessages: 20,
        createdAt: rows[0].created_at,
        updatedAt: rows[0].updated_at,
      };

      // Cache for 1 hour
      await redisClient.set(cacheKey, JSON.stringify(context), 3600);

      return context;
    } catch (error) {
      logger.error('Failed to get conversation context', {
        tenantId,
        channelId,
        userId,
        error,
      });
      return null;
    }
  }

  /**
   * Update conversation context
   */
  async updateContext(tenantId: TenantId, context: ConversationContext): Promise<void> {
    try {
      // Limit messages to maxMessages
      if (context.messages.length > context.maxMessages) {
        context.messages = context.messages.slice(-context.maxMessages);
      }

      context.updatedAt = new Date();

      // Update database
      await db.query(
        `INSERT INTO conversation_contexts (tenant_id, channel_id, user_id, messages, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT (tenant_id, channel_id, user_id)
         DO UPDATE SET messages = $4, updated_at = $6`,
        [
          tenantId,
          context.channelId,
          context.userId,
          JSON.stringify(context.messages),
          context.createdAt,
          context.updatedAt,
        ]
      );

      // Update cache
      const cacheKey = `context:${tenantId}:${context.channelId}:${context.userId}`;
      await redisClient.set(cacheKey, JSON.stringify(context), 3600);

      logger.debug('Conversation context updated', {
        tenantId,
        channelId: context.channelId,
        userId: context.userId,
        messageCount: context.messages.length,
      });
    } catch (error) {
      logger.error('Failed to update conversation context', {
        tenantId,
        context,
        error,
      });
      throw new Error('Failed to update conversation context');
    }
  }

  /**
   * Clear conversation context for a channel
   */
  async clearContext(tenantId: TenantId, channelId: ChannelId): Promise<void> {
    try {
      // Delete from database
      await db.query(
        `DELETE FROM conversation_contexts 
         WHERE tenant_id = $1 AND channel_id = $2`,
        [tenantId, channelId]
      );

      // Clear cache pattern
      // Note: This is a simplified version. In production, you'd want to use SCAN
      logger.info('Conversation context cleared', {
        tenantId,
        channelId,
      });
    } catch (error) {
      logger.error('Failed to clear conversation context', {
        tenantId,
        channelId,
        error,
      });
      throw new Error('Failed to clear conversation context');
    }
  }

  /**
   * Set personality configuration for a tenant
   */
  async setPersonality(tenantId: TenantId, personality: PersonalityConfig): Promise<void> {
    this.personalities.set(tenantId, personality);
    logger.info('Personality configured', {
      tenantId,
      tone: personality.tone,
      language: personality.language,
    });
  }

  /**
   * Health check for AI service
   */
  async healthCheck(): Promise<boolean> {
    try {
      // Check if circuit breaker is open
      if (this.circuitBreaker.getState() === CircuitState.OPEN) {
        return false;
      }

      // Try a simple API call
      const result = await this.textModel.generateContent('Hello');
      return !!result.response.text();
    } catch (error) {
      logger.error('AI service health check failed', { error });
      return false;
    }
  }

  /**
   * Build system prompt from personality configuration
   */
  private buildSystemPrompt(personality: PersonalityConfig): string {
    let prompt = personality.systemPrompt;

    // Add tone instructions
    const toneInstructions: Record<string, string> = {
      formal: 'Respond in a formal and professional manner.',
      casual: 'Respond in a casual and relaxed manner.',
      friendly: 'Respond in a friendly and warm manner.',
      professional: 'Respond in a professional and courteous manner.',
    };

    prompt += `\n\n${toneInstructions[personality.tone]}`;

    // Add language instruction
    if (personality.language) {
      prompt += `\n\nRespond in ${personality.language}.`;
    }

    // Add custom instructions
    if (personality.customInstructions) {
      prompt += `\n\n${personality.customInstructions}`;
    }

    return prompt;
  }

  /**
   * Fetch image data from URL
   */
  private async fetchImageData(imageUrl: string): Promise<{ data: string; mimeType: string }> {
    try {
      const response = await fetch(imageUrl);
      if (!response.ok) {
        throw new Error(`Failed to fetch image: ${response.statusText}`);
      }

      const buffer = await response.arrayBuffer();
      const base64 = Buffer.from(buffer).toString('base64');
      const mimeType = response.headers.get('content-type') || 'image/jpeg';

      return { data: base64, mimeType };
    } catch (error) {
      logger.error('Failed to fetch image data', { imageUrl, error });
      throw new Error('Failed to fetch image data');
    }
  }
}

// Export only the class, not a singleton instance
// This allows for better testability
