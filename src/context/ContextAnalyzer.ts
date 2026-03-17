import {
  IContextAnalyzer,
  Message,
  ContextAnalysis,
  UserReputation,
} from './interfaces/IContextAnalyzer';
import { TenantId, UserId } from '../types';
import { IAIService } from '../ai/interfaces/IAIService';
import db from '../database/client';
import logger from '../utils/logger';

/**
 * Context Analyzer implementation
 * Analyzes conversational context to improve moderation accuracy
 */
export class ContextAnalyzer implements IContextAnalyzer {
  private aiService: IAIService;
  private readonly MAX_HISTORY_MESSAGES = 20;
  private readonly DEFAULT_REPUTATION_SCORE = 50;

  constructor(aiService: IAIService) {
    this.aiService = aiService;
  }

  /**
   * Analyze context of a message considering channel history
   */
  async analyzeContext(
    tenantId: TenantId,
    message: Message,
    channelHistory: Message[]
  ): Promise<ContextAnalysis> {
    try {
      // Limit history to most recent messages
      const relevantHistory = channelHistory
        .slice(-this.MAX_HISTORY_MESSAGES)
        .filter((msg) => msg.id !== message.id);

      // Get user reputation
      const reputation = await this.getUserReputation(tenantId, message.authorId);

      // Build context prompt for AI analysis
      const contextPrompt = this.buildContextPrompt(message, relevantHistory, reputation);

      // Analyze with AI
      const aiResponse = await this.aiService.processText(tenantId, contextPrompt);

      // Parse AI response
      const analysis = this.parseAIResponse(aiResponse.text, relevantHistory);

      logger.debug('Context analysis completed', {
        tenantId,
        messageId: message.id,
        confidenceScore: analysis.confidenceScore,
        isEducational: analysis.isEducational,
      });

      return analysis;
    } catch (error) {
      logger.error('Error analyzing context', { tenantId, messageId: message.id, error });
      // Return neutral analysis on error
      return this.getNeutralAnalysis(message, channelHistory);
    }
  }

  /**
   * Get user reputation score
   */
  async getUserReputation(tenantId: TenantId, userId: UserId): Promise<UserReputation> {
    try {
      const result = await db.query<{
        user_id: string;
        score: number;
        violations: number;
        corrections: number;
        last_updated: Date;
      }>(
        `SELECT user_id, score, violations, corrections, last_updated
         FROM user_reputation
         WHERE tenant_id = $1 AND user_id = $2`,
        [tenantId, userId]
      );

      if (result.length === 0) {
        // Create default reputation for new user
        await this.initializeReputation(tenantId, userId);
        return {
          userId,
          score: this.DEFAULT_REPUTATION_SCORE,
          violations: 0,
          corrections: 0,
          lastUpdated: new Date(),
          trustLevel: 'medium',
        };
      }

      const data = result[0];
      return {
        userId: data.user_id,
        score: data.score,
        violations: data.violations,
        corrections: data.corrections,
        lastUpdated: data.last_updated,
        trustLevel: this.calculateTrustLevel(data.score),
      };
    } catch (error) {
      logger.error('Error getting user reputation', { tenantId, userId, error });
      // Return default reputation on error
      return {
        userId,
        score: this.DEFAULT_REPUTATION_SCORE,
        violations: 0,
        corrections: 0,
        lastUpdated: new Date(),
        trustLevel: 'medium',
      };
    }
  }

  /**
   * Update user reputation based on behavior
   */
  async updateReputation(tenantId: TenantId, userId: UserId, delta: number): Promise<void> {
    try {
      // Ensure user reputation exists
      await this.getUserReputation(tenantId, userId);

      // Update reputation score (clamped between 0 and 100)
      await db.query(
        `UPDATE user_reputation
         SET score = GREATEST(0, LEAST(100, score + $1)),
             violations = CASE WHEN $1 < 0 THEN violations + 1 ELSE violations END,
             last_updated = NOW()
         WHERE tenant_id = $2 AND user_id = $3`,
        [delta, tenantId, userId]
      );

      logger.info('User reputation updated', { tenantId, userId, delta });
    } catch (error) {
      logger.error('Error updating reputation', { tenantId, userId, delta, error });
      throw error;
    }
  }

  /**
   * Record a moderation correction for learning
   */
  async recordCorrection(
    tenantId: TenantId,
    messageId: string,
    wasCorrect: boolean,
    moderatorNote?: string
  ): Promise<void> {
    try {
      await db.query(
        `INSERT INTO moderation_corrections (tenant_id, message_id, was_correct, moderator_note, timestamp)
         VALUES ($1, $2, $3, $4, NOW())`,
        [tenantId, messageId, wasCorrect, moderatorNote || null]
      );

      // Update corrections count for the user
      const messageResult = await db.query<{ user_id: string }>(
        `SELECT user_id FROM messages WHERE tenant_id = $1 AND message_id = $2`,
        [tenantId, messageId]
      );

      if (messageResult.length > 0) {
        const userId = messageResult[0].user_id;
        await db.query(
          `UPDATE user_reputation
           SET corrections = corrections + 1,
               last_updated = NOW()
           WHERE tenant_id = $1 AND user_id = $2`,
          [tenantId, userId]
        );
      }

      logger.info('Moderation correction recorded', {
        tenantId,
        messageId,
        wasCorrect,
      });
    } catch (error) {
      logger.error('Error recording correction', { tenantId, messageId, error });
      throw error;
    }
  }

  /**
   * Health check for context analyzer
   */
  async healthCheck(): Promise<boolean> {
    try {
      // Check database connectivity
      const dbHealthy = await db.healthCheck();
      // Check AI service connectivity
      const aiHealthy = await this.aiService.healthCheck();

      return dbHealthy && aiHealthy;
    } catch (error) {
      logger.error('Context analyzer health check failed', { error });
      return false;
    }
  }

  /**
   * Initialize reputation for a new user
   */
  private async initializeReputation(tenantId: TenantId, userId: UserId): Promise<void> {
    try {
      await db.query(
        `INSERT INTO user_reputation (tenant_id, user_id, score, violations, corrections, last_updated)
         VALUES ($1, $2, $3, 0, 0, NOW())
         ON CONFLICT (tenant_id, user_id) DO NOTHING`,
        [tenantId, userId, this.DEFAULT_REPUTATION_SCORE]
      );
    } catch (error) {
      logger.error('Error initializing reputation', { tenantId, userId, error });
    }
  }

  /**
   * Build context prompt for AI analysis
   */
  private buildContextPrompt(
    message: Message,
    history: Message[],
    reputation: UserReputation
  ): string {
    const historyText = history.map((msg) => `[${msg.authorId}]: ${msg.content}`).join('\n');

    return `Analyze the following message in context of the conversation history.

User Reputation: ${reputation.trustLevel} (score: ${reputation.score}/100, violations: ${reputation.violations})

Recent Conversation History:
${historyText}

Current Message:
[${message.authorId}]: ${message.content}

Provide analysis in the following JSON format:
{
  "conversationTopic": "brief description of what the conversation is about",
  "sentiment": <number between -1 and 1>,
  "isEducational": <true if discussing a topic for learning purposes>,
  "isQuote": <true if quoting someone else or referencing content>,
  "confidenceScore": <number between 0 and 1>,
  "explanation": "brief explanation of the context"
}

Consider:
- Is this part of an ongoing educational discussion?
- Is the user quoting or referencing something?
- What is the overall tone and intent?
- Does the user's reputation suggest trustworthiness?`;
  }

  /**
   * Parse AI response into ContextAnalysis
   */
  private parseAIResponse(aiText: string, relevantHistory: Message[]): ContextAnalysis {
    try {
      // Extract JSON from AI response
      const jsonMatch = aiText.match(/\{[\s\S]*\}/);
      if (!jsonMatch) {
        throw new Error('No JSON found in AI response');
      }

      const parsed = JSON.parse(jsonMatch[0]) as {
        conversationTopic?: string;
        sentiment?: number;
        isEducational?: boolean;
        isQuote?: boolean;
        confidenceScore?: number;
        explanation?: string;
      };

      return {
        conversationTopic: parsed.conversationTopic ?? 'Unknown',
        sentiment: this.clamp(parsed.sentiment ?? 0, -1, 1),
        isEducational: parsed.isEducational ?? false,
        isQuote: parsed.isQuote ?? false,
        confidenceScore: this.clamp(parsed.confidenceScore ?? 0.5, 0, 1),
        relevantHistory,
        explanation: parsed.explanation ?? 'No explanation provided',
      };
    } catch (error) {
      logger.warn('Error parsing AI response, using defaults', { error });
      return {
        conversationTopic: 'Unknown',
        sentiment: 0,
        isEducational: false,
        isQuote: false,
        confidenceScore: 0.5,
        relevantHistory,
        explanation: 'Failed to parse AI analysis',
      };
    }
  }

  /**
   * Get neutral analysis when errors occur
   */
  private getNeutralAnalysis(_message: Message, history: Message[]): ContextAnalysis {
    return {
      conversationTopic: 'Unknown',
      sentiment: 0,
      isEducational: false,
      isQuote: false,
      confidenceScore: 0.5,
      relevantHistory: history.slice(-5), // Include last 5 messages
      explanation: 'Neutral analysis due to error',
    };
  }

  /**
   * Calculate trust level from reputation score
   */
  private calculateTrustLevel(score: number): 'low' | 'medium' | 'high' {
    if (score >= 70) return 'high';
    if (score >= 40) return 'medium';
    return 'low';
  }

  /**
   * Clamp a value between min and max
   */
  private clamp(value: number, min: number, max: number): number {
    return Math.min(Math.max(value, min), max);
  }
}
