import {
  IModerationEngine,
  ModerationResult,
  ModerationAction,
  ModerationRules,
  ViolationCategory,
  IContentFilter,
} from './interfaces/IModerationEngine';
import { TenantId, UserId } from '../types';
import { Message } from '../context/interfaces/IContextAnalyzer';
import { IContextAnalyzer } from '../context/interfaces/IContextAnalyzer';
import { IAIService } from '../ai/interfaces/IAIService';
import db from '../database/client';
import redisClient from '../database/redis';
import logger from '../utils/logger';

/**
 * Moderation Engine implementation
 * Provides real-time content moderation with AI-powered analysis
 */
export class ModerationEngine implements IModerationEngine {
  private contextAnalyzer: IContextAnalyzer;
  private aiService: IAIService;
  private contentFilter: IContentFilter;
  private rulesCache: Map<TenantId, ModerationRules>;

  constructor(
    contextAnalyzer: IContextAnalyzer,
    aiService: IAIService,
    contentFilter: IContentFilter
  ) {
    this.contextAnalyzer = contextAnalyzer;
    this.aiService = aiService;
    this.contentFilter = contentFilter;
    this.rulesCache = new Map();
    logger.info('Moderation Engine initialized');
  }

  /**
   * Analyze a text message for policy violations
   */
  async analyzeMessage(tenantId: TenantId, message: Message): Promise<ModerationResult> {
    try {
      // Get moderation rules
      const rules = await this.getRules(tenantId);

      if (!rules.enabled) {
        return this.createNonViolationResult();
      }

      // Check if channel is monitored
      if (
        rules.monitoredChannels.length > 0 &&
        !rules.monitoredChannels.includes(message.channelId)
      ) {
        return this.createNonViolationResult();
      }

      // Check whitelist first
      const isWhitelisted = await this.checkWhitelist(tenantId, message.content);
      if (isWhitelisted) {
        logger.debug('Message whitelisted', { tenantId, messageId: message.id });
        return this.createNonViolationResult();
      }

      // Check blacklist
      const blacklistViolation = await this.checkBlacklist(tenantId, message.content);
      if (blacklistViolation) {
        const action =
          rules.autoActions[blacklistViolation as keyof typeof rules.autoActions] || 'delete';
        return {
          isViolation: true,
          confidence: 1.0,
          categories: [blacklistViolation],
          suggestedAction: action,
          explanation: 'Content contains blacklisted terms',
        };
      }

      // Get channel history for context
      const channelHistory = await this.getChannelHistory(tenantId, message.channelId);

      // Analyze context
      const contextAnalysis = await this.contextAnalyzer.analyzeContext(
        tenantId,
        message,
        channelHistory
      );

      // If context indicates educational or quote usage, reduce severity
      if (contextAnalysis.isEducational || contextAnalysis.isQuote) {
        if (contextAnalysis.confidenceScore > 0.7) {
          logger.debug('Message appears educational/quote, skipping moderation', {
            tenantId,
            messageId: message.id,
          });
          return {
            isViolation: false,
            confidence: contextAnalysis.confidenceScore,
            categories: [],
            suggestedAction: 'none',
            context: contextAnalysis,
            explanation: 'Content appears to be educational or quoted',
          };
        }
      }

      // Analyze content with AI
      const aiAnalysis = await this.analyzeContentWithAI(tenantId, message.content, rules);

      // Combine AI analysis with context
      const result = this.combineAnalysis(aiAnalysis, contextAnalysis, rules);

      logger.info('Message analyzed', {
        tenantId,
        messageId: message.id,
        isViolation: result.isViolation,
        categories: result.categories,
        confidence: result.confidence,
      });

      return result;
    } catch (error) {
      logger.error('Error analyzing message', { tenantId, messageId: message.id, error });
      // Return non-violation on error to avoid false positives
      return this.createNonViolationResult();
    }
  }

  /**
   * Analyze an image for inappropriate content
   */
  async analyzeImage(tenantId: TenantId, imageUrl: string): Promise<ModerationResult> {
    try {
      const rules = await this.getRules(tenantId);

      if (!rules.enabled) {
        return this.createNonViolationResult();
      }

      // Use content filter to analyze image
      const filterResult = await this.contentFilter.analyzeImage(tenantId, imageUrl);

      if (!filterResult.isBlocked) {
        return {
          isViolation: false,
          confidence: filterResult.confidence,
          categories: [],
          suggestedAction: 'none',
          explanation: filterResult.description,
        };
      }

      // Map detected categories to violation categories
      const categories = this.mapToViolationCategories(filterResult.detectedCategories);

      // Determine action based on most severe category
      const suggestedAction = this.determineSuggestedAction(categories, rules);

      return {
        isViolation: true,
        confidence: filterResult.confidence,
        categories,
        suggestedAction,
        explanation: filterResult.description,
      };
    } catch (error) {
      logger.error('Error analyzing image', { tenantId, imageUrl, error });
      return this.createNonViolationResult();
    }
  }

  /**
   * Execute a moderation action
   */
  async executeAction(
    tenantId: TenantId,
    action: ModerationAction,
    target: UserId,
    reason: string
  ): Promise<void> {
    try {
      // Record action in database
      await db.query(
        `INSERT INTO moderation_actions (tenant_id, user_id, action_type, reason, timestamp)
         VALUES ($1, $2, $3, $4, NOW())`,
        [tenantId, target, action, reason]
      );

      // Update user reputation based on action severity
      const reputationDelta = this.getReputationDelta(action);
      await this.contextAnalyzer.updateReputation(tenantId, target, reputationDelta);

      logger.info('Moderation action executed', {
        tenantId,
        target,
        action,
        reason,
      });
    } catch (error) {
      logger.error('Error executing moderation action', {
        tenantId,
        target,
        action,
        error,
      });
      throw error;
    }
  }

  /**
   * Update moderation rules for a tenant
   */
  async updateRules(tenantId: TenantId, rules: ModerationRules): Promise<void> {
    try {
      // Store in database
      await db.query(
        `INSERT INTO tenant_configs (tenant_id, key, value, updated_at)
         VALUES ($1, 'moderation_rules', $2, NOW())
         ON CONFLICT (tenant_id, key)
         DO UPDATE SET value = $2, updated_at = NOW()`,
        [tenantId, JSON.stringify(rules)]
      );

      // Update cache
      this.rulesCache.set(tenantId, rules);

      // Clear Redis cache
      await redisClient.del(`moderation_rules:${tenantId}`);

      logger.info('Moderation rules updated', { tenantId });
    } catch (error) {
      logger.error('Error updating moderation rules', { tenantId, error });
      throw error;
    }
  }

  /**
   * Add a term to the whitelist
   */
  async addToWhitelist(tenantId: TenantId, term: string): Promise<void> {
    try {
      const key = `whitelist:${tenantId}`;
      await redisClient.sAdd(key, term.toLowerCase());
      logger.info('Term added to whitelist', { tenantId, term });
    } catch (error) {
      logger.error('Error adding to whitelist', { tenantId, term, error });
      throw error;
    }
  }

  /**
   * Add a term to the blacklist
   */
  async addToBlacklist(tenantId: TenantId, term: string): Promise<void> {
    try {
      const key = `blacklist:${tenantId}`;
      await redisClient.sAdd(key, term.toLowerCase());
      logger.info('Term added to blacklist', { tenantId, term });
    } catch (error) {
      logger.error('Error adding to blacklist', { tenantId, term, error });
      throw error;
    }
  }

  /**
   * Remove a term from the whitelist
   */
  async removeFromWhitelist(tenantId: TenantId, term: string): Promise<void> {
    try {
      const key = `whitelist:${tenantId}`;
      await redisClient.sRem(key, term.toLowerCase());
      logger.info('Term removed from whitelist', { tenantId, term });
    } catch (error) {
      logger.error('Error removing from whitelist', { tenantId, term, error });
      throw error;
    }
  }

  /**
   * Remove a term from the blacklist
   */
  async removeFromBlacklist(tenantId: TenantId, term: string): Promise<void> {
    try {
      const key = `blacklist:${tenantId}`;
      await redisClient.sRem(key, term.toLowerCase());
      logger.info('Term removed from blacklist', { tenantId, term });
    } catch (error) {
      logger.error('Error removing from blacklist', { tenantId, term, error });
      throw error;
    }
  }

  /**
   * Health check for moderation engine
   */
  async healthCheck(): Promise<boolean> {
    try {
      const dbHealthy = await db.healthCheck();
      const contextHealthy = await this.contextAnalyzer.healthCheck();
      const aiHealthy = await this.aiService.healthCheck();

      return dbHealthy && contextHealthy && aiHealthy;
    } catch (error) {
      logger.error('Moderation engine health check failed', { error });
      return false;
    }
  }

  /**
   * Get moderation rules for a tenant
   */
  private async getRules(tenantId: TenantId): Promise<ModerationRules> {
    // Check cache first
    if (this.rulesCache.has(tenantId)) {
      return this.rulesCache.get(tenantId)!;
    }

    // Check Redis cache
    const cached = await redisClient.get(`moderation_rules:${tenantId}`);
    if (cached) {
      const rules = JSON.parse(cached) as ModerationRules;
      this.rulesCache.set(tenantId, rules);
      return rules;
    }

    // Load from database
    const result = await db.query<{ value: ModerationRules }>(
      `SELECT value FROM tenant_configs WHERE tenant_id = $1 AND key = 'moderation_rules'`,
      [tenantId]
    );

    if (result.length === 0) {
      // Return default rules
      return this.getDefaultRules();
    }

    const rules = result[0].value;
    this.rulesCache.set(tenantId, rules);
    await redisClient.set(`moderation_rules:${tenantId}`, JSON.stringify(rules), 3600);

    return rules;
  }

  /**
   * Get default moderation rules
   */
  private getDefaultRules(): ModerationRules {
    return {
      enabled: true,
      sensitivity: 'medium',
      autoActions: {
        spam: 'delete',
        toxicity: 'warn',
        nsfw: 'delete',
        hate_speech: 'ban',
        violence: 'delete',
      },
      monitoredChannels: [],
      exemptRoles: [],
    };
  }

  /**
   * Check if content contains whitelisted terms
   */
  private async checkWhitelist(tenantId: TenantId, content: string): Promise<boolean> {
    try {
      const key = `whitelist:${tenantId}`;
      const whitelist = await redisClient.sMembers(key);

      if (whitelist.length === 0) {
        return false;
      }

      const lowerContent = content.toLowerCase();
      return whitelist.some((term) => lowerContent.includes(term));
    } catch (error) {
      logger.error('Error checking whitelist', { tenantId, error });
      return false;
    }
  }

  /**
   * Check if content contains blacklisted terms
   */
  private async checkBlacklist(
    tenantId: TenantId,
    content: string
  ): Promise<ViolationCategory | null> {
    try {
      const key = `blacklist:${tenantId}`;
      const blacklist = await redisClient.sMembers(key);

      if (blacklist.length === 0) {
        return null;
      }

      const lowerContent = content.toLowerCase();
      const hasBlacklisted = blacklist.some((term) => lowerContent.includes(term));

      return hasBlacklisted ? 'toxicity' : null;
    } catch (error) {
      logger.error('Error checking blacklist', { tenantId, error });
      return null;
    }
  }

  /**
   * Get recent channel history
   */
  private async getChannelHistory(tenantId: TenantId, channelId: string): Promise<Message[]> {
    try {
      // In a real implementation, this would fetch from Discord API or cache
      // For now, return empty array
      return [];
    } catch (error) {
      logger.error('Error getting channel history', { tenantId, channelId, error });
      return [];
    }
  }

  /**
   * Analyze content with AI
   */
  private async analyzeContentWithAI(
    tenantId: TenantId,
    content: string,
    rules: ModerationRules
  ): Promise<{ categories: ViolationCategory[]; confidence: number; explanation: string }> {
    const prompt = `Analyze the following message for content policy violations.

Message: "${content}"

Check for the following categories:
- spam: Repetitive or promotional content
- toxicity: Rude, disrespectful, or unreasonable language
- harassment: Targeted abuse or bullying
- nsfw: Sexual or adult content
- hate_speech: Attacks based on identity or protected characteristics
- self_harm: Content promoting self-harm
- violence: Graphic violence or threats

Sensitivity level: ${rules.sensitivity}

Respond in JSON format:
{
  "categories": ["array of detected violation categories"],
  "confidence": <number between 0 and 1>,
  "explanation": "brief explanation of findings"
}`;

    try {
      const response = await this.aiService.processText(tenantId, prompt);
      const parsed = JSON.parse(response.text);

      return {
        categories: parsed.categories || [],
        confidence: parsed.confidence || 0.5,
        explanation: parsed.explanation || 'No explanation provided',
      };
    } catch (error) {
      logger.error('Error analyzing content with AI', { tenantId, error });
      return {
        categories: [],
        confidence: 0,
        explanation: 'Analysis failed',
      };
    }
  }

  /**
   * Combine AI analysis with context analysis
   */
  private combineAnalysis(
    aiAnalysis: { categories: ViolationCategory[]; confidence: number; explanation: string },
    contextAnalysis: any,
    rules: ModerationRules
  ): ModerationResult {
    // If no violations detected
    if (aiAnalysis.categories.length === 0) {
      return this.createNonViolationResult();
    }

    // Adjust confidence based on context
    let adjustedConfidence = aiAnalysis.confidence;

    // Reduce confidence if user has high reputation
    const reputation = contextAnalysis.userReputation;
    if (reputation && reputation.trustLevel === 'high') {
      adjustedConfidence *= 0.8;
    }

    // Reduce confidence if context is positive
    if (contextAnalysis.sentiment > 0.5) {
      adjustedConfidence *= 0.9;
    }

    // Determine if it's a violation based on sensitivity
    const isViolation = this.isViolationBySensitivity(adjustedConfidence, rules.sensitivity);

    if (!isViolation) {
      return this.createNonViolationResult();
    }

    // Determine suggested action
    const suggestedAction = this.determineSuggestedAction(aiAnalysis.categories, rules);

    return {
      isViolation: true,
      confidence: adjustedConfidence,
      categories: aiAnalysis.categories,
      suggestedAction,
      context: contextAnalysis,
      explanation: aiAnalysis.explanation,
    };
  }

  /**
   * Determine if confidence meets threshold for sensitivity level
   */
  private isViolationBySensitivity(confidence: number, sensitivity: string): boolean {
    const thresholds = {
      low: 0.8,
      medium: 0.6,
      high: 0.4,
    };

    return confidence >= thresholds[sensitivity as keyof typeof thresholds];
  }

  /**
   * Determine suggested action based on categories and rules
   */
  private determineSuggestedAction(
    categories: ViolationCategory[],
    rules: ModerationRules
  ): ModerationAction {
    // Find the most severe action
    const actions = categories.map((cat) => {
      if (cat === 'hate_speech') return rules.autoActions.hate_speech;
      if (cat === 'nsfw' || cat === 'adult_content') return rules.autoActions.nsfw;
      if (cat === 'violence' || cat === 'gore') return rules.autoActions.violence;
      if (cat === 'spam') return rules.autoActions.spam;
      if (cat === 'toxicity' || cat === 'harassment') return rules.autoActions.toxicity;
      return 'warn';
    });

    // Action severity order
    const severity: Record<ModerationAction, number> = {
      none: 0,
      warn: 1,
      delete: 2,
      mute: 3,
      kick: 4,
      ban: 5,
    };

    // Return most severe action
    return actions.reduce((most, current) => {
      return severity[current] > severity[most] ? current : most;
    }, 'none' as ModerationAction);
  }

  /**
   * Map content filter categories to violation categories
   */
  private mapToViolationCategories(categories: string[]): ViolationCategory[] {
    const mapping: Record<string, ViolationCategory> = {
      adult: 'adult_content',
      violence: 'violence',
      gore: 'gore',
      nsfw: 'nsfw',
    };

    return categories
      .map((cat) => mapping[cat.toLowerCase()])
      .filter((cat): cat is ViolationCategory => cat !== undefined);
  }

  /**
   * Get reputation delta for action
   */
  private getReputationDelta(action: ModerationAction): number {
    const deltas: Record<ModerationAction, number> = {
      none: 0,
      warn: -5,
      delete: -10,
      mute: -15,
      kick: -20,
      ban: -30,
    };

    return deltas[action];
  }

  /**
   * Create a non-violation result
   */
  private createNonViolationResult(): ModerationResult {
    return {
      isViolation: false,
      confidence: 0,
      categories: [],
      suggestedAction: 'none',
      explanation: 'No violations detected',
    };
  }
}
