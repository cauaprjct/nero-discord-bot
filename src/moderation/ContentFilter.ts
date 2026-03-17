import { IContentFilter, ContentFilterResult } from './interfaces/IModerationEngine';
import { TenantId } from '../types';
import { IAIService } from '../ai/interfaces/IAIService';
import db from '../database/client';
import redisClient from '../database/redis';
import logger from '../utils/logger';

/**
 * Content Filter implementation
 * Filters inappropriate visual content using AI analysis
 */
export class ContentFilter implements IContentFilter {
  private aiService: IAIService;
  private blockedCategoriesCache: Map<TenantId, Set<string>>;

  constructor(aiService: IAIService) {
    this.aiService = aiService;
    this.blockedCategoriesCache = new Map();
    logger.info('Content Filter initialized');
  }

  /**
   * Analyze image for inappropriate content
   */
  async analyzeImage(tenantId: TenantId, imageUrl: string): Promise<ContentFilterResult> {
    try {
      // Get blocked categories for tenant
      const blockedCategories = await this.getBlockedCategories(tenantId);

      // Analyze image with AI
      const visionAnalysis = await this.aiService.analyzeImage(
        tenantId,
        imageUrl,
        this.buildImageAnalysisPrompt(blockedCategories)
      );

      // Check if any detected categories are blocked
      const detectedBlocked = visionAnalysis.inappropriateCategories.filter((cat) =>
        this.isCategoryInSet(cat, blockedCategories)
      );

      const isBlocked = detectedBlocked.length > 0 || visionAnalysis.isInappropriate;

      logger.debug('Image analyzed', {
        tenantId,
        imageUrl,
        isBlocked,
        detectedCategories: visionAnalysis.inappropriateCategories,
        confidence: visionAnalysis.confidence,
      });

      return {
        isBlocked,
        detectedCategories: visionAnalysis.inappropriateCategories,
        confidence: visionAnalysis.confidence,
        description: visionAnalysis.description,
      };
    } catch (error) {
      logger.error('Error analyzing image', { tenantId, imageUrl, error });
      // Return non-blocked on error to avoid false positives
      return {
        isBlocked: false,
        detectedCategories: [],
        confidence: 0,
        description: 'Analysis failed',
      };
    }
  }

  /**
   * Check if a content category is blocked
   */
  async isCategoryBlocked(tenantId: TenantId, category: string): Promise<boolean> {
    try {
      const blockedCategories = await this.getBlockedCategories(tenantId);
      return this.isCategoryInSet(category, blockedCategories);
    } catch (error) {
      logger.error('Error checking if category is blocked', { tenantId, category, error });
      return false;
    }
  }

  /**
   * Update blocked categories for a tenant
   */
  async updateBlockedCategories(tenantId: TenantId, categories: string[]): Promise<void> {
    try {
      // Store in database
      await db.query(
        `INSERT INTO tenant_configs (tenant_id, key, value, updated_at)
         VALUES ($1, 'blocked_categories', $2, NOW())
         ON CONFLICT (tenant_id, key)
         DO UPDATE SET value = $2, updated_at = NOW()`,
        [tenantId, JSON.stringify(categories)]
      );

      // Update cache
      this.blockedCategoriesCache.set(tenantId, new Set(categories.map((c) => c.toLowerCase())));

      // Clear Redis cache
      await redisClient.del(`blocked_categories:${tenantId}`);

      logger.info('Blocked categories updated', { tenantId, categories });
    } catch (error) {
      logger.error('Error updating blocked categories', { tenantId, error });
      throw error;
    }
  }

  /**
   * Get blocked categories for a tenant
   */
  private async getBlockedCategories(tenantId: TenantId): Promise<Set<string>> {
    // Check memory cache first
    if (this.blockedCategoriesCache.has(tenantId)) {
      return this.blockedCategoriesCache.get(tenantId)!;
    }

    // Check Redis cache
    const cached = await redisClient.get(`blocked_categories:${tenantId}`);
    if (cached) {
      const categories = JSON.parse(cached) as string[];
      const categorySet = new Set(categories.map((c) => c.toLowerCase()));
      this.blockedCategoriesCache.set(tenantId, categorySet);
      return categorySet;
    }

    // Load from database
    const result = await db.query<{ value: string[] }>(
      `SELECT value FROM tenant_configs WHERE tenant_id = $1 AND key = 'blocked_categories'`,
      [tenantId]
    );

    let categories: string[];
    if (result.length === 0) {
      // Return default blocked categories
      categories = this.getDefaultBlockedCategories();
    } else {
      categories = result[0].value;
    }

    const categorySet = new Set(categories.map((c) => c.toLowerCase()));
    this.blockedCategoriesCache.set(tenantId, categorySet);
    await redisClient.set(`blocked_categories:${tenantId}`, JSON.stringify(categories), 3600);

    return categorySet;
  }

  /**
   * Get default blocked categories
   */
  private getDefaultBlockedCategories(): string[] {
    return [
      'adult',
      'violence',
      'gore',
      'nsfw',
      'sexual',
      'nudity',
      'graphic_violence',
      'hate_symbols',
    ];
  }

  /**
   * Build prompt for image analysis
   */
  private buildImageAnalysisPrompt(blockedCategories: Set<string>): string {
    const categoriesList = Array.from(blockedCategories).join(', ');

    return `Analyze this image for inappropriate content.

Check for the following categories:
${categoriesList}

Also check for:
- Adult or sexual content
- Violence or gore
- Hate symbols or extremist imagery
- Self-harm content
- Illegal activities

Respond in JSON format:
{
  "description": "detailed description of the image",
  "isInappropriate": <true if any inappropriate content detected>,
  "inappropriateCategories": ["array of detected inappropriate categories"],
  "detectedText": "any text visible in the image",
  "detectedObjects": ["array of main objects or subjects"]
}`;
  }

  /**
   * Check if category is in set (case-insensitive)
   */
  private isCategoryInSet(category: string, categorySet: Set<string>): boolean {
    const lowerCategory = category.toLowerCase();

    // Direct match
    if (categorySet.has(lowerCategory)) {
      return true;
    }

    // Partial match (e.g., "adult_content" matches "adult")
    for (const blocked of categorySet) {
      if (lowerCategory.includes(blocked) || blocked.includes(lowerCategory)) {
        return true;
      }
    }

    return false;
  }
}
