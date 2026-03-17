import { ContentFilter } from '../../../src/moderation/ContentFilter';

// Mock dependencies
const mockAIService = {
  processText: jest.fn(),
  analyzeImage: jest.fn(),
  getContext: jest.fn(),
  updateContext: jest.fn(),
  clearContext: jest.fn(),
  setPersonality: jest.fn(),
  healthCheck: jest.fn(),
};

// Mock database
jest.mock('../../../src/database/client', () => ({
  query: jest.fn(),
  healthCheck: jest.fn().mockResolvedValue(true),
}));

// Mock Redis
jest.mock('../../../src/database/redis', () => ({
  get: jest.fn(),
  set: jest.fn(),
  del: jest.fn(),
}));

const db = require('../../../src/database/client');
const redisClient = require('../../../src/database/redis');

describe('ContentFilter', () => {
  let contentFilter: ContentFilter;
  const tenantId = 'test-tenant-id';
  const imageUrl = 'https://example.com/test-image.jpg';

  beforeEach(() => {
    jest.clearAllMocks();
    contentFilter = new ContentFilter(mockAIService as any);
  });

  describe('analyzeImage', () => {
    it('should detect inappropriate content', async () => {
      // Mock blocked categories
      db.query.mockResolvedValueOnce([
        {
          value: ['adult', 'violence', 'nsfw'],
        },
      ]);

      // Mock AI vision analysis
      mockAIService.analyzeImage.mockResolvedValueOnce({
        description: 'Image contains adult content',
        isInappropriate: true,
        inappropriateCategories: ['adult', 'nsfw'],
        confidence: 0.92,
        detectedObjects: ['person'],
        detectedText: '',
        processingTime: 150,
      });

      const result = await contentFilter.analyzeImage(tenantId, imageUrl);

      expect(result.isBlocked).toBe(true);
      expect(result.detectedCategories).toContain('adult');
      expect(result.detectedCategories).toContain('nsfw');
      expect(result.confidence).toBe(0.92);
      expect(result.description).toContain('adult content');
    });

    it('should allow safe content', async () => {
      db.query.mockResolvedValueOnce([
        {
          value: ['adult', 'violence'],
        },
      ]);

      mockAIService.analyzeImage.mockResolvedValueOnce({
        description: 'Image shows a landscape',
        isInappropriate: false,
        inappropriateCategories: [],
        confidence: 0.98,
        detectedObjects: ['tree', 'mountain', 'sky'],
        detectedText: '',
        processingTime: 120,
      });

      const result = await contentFilter.analyzeImage(tenantId, imageUrl);

      expect(result.isBlocked).toBe(false);
      expect(result.detectedCategories).toHaveLength(0);
      expect(result.confidence).toBe(0.98);
    });

    it('should use default blocked categories when none configured', async () => {
      db.query.mockResolvedValueOnce([]); // No config found

      mockAIService.analyzeImage.mockResolvedValueOnce({
        description: 'Violent content detected',
        isInappropriate: true,
        inappropriateCategories: ['violence', 'gore'],
        confidence: 0.88,
        detectedObjects: [],
        detectedText: '',
        processingTime: 140,
      });

      const result = await contentFilter.analyzeImage(tenantId, imageUrl);

      expect(result.isBlocked).toBe(true);
      expect(result.detectedCategories).toContain('violence');
    });

    it('should handle partial category matches', async () => {
      db.query.mockResolvedValueOnce([
        {
          value: ['adult'], // Blocked category
        },
      ]);

      mockAIService.analyzeImage.mockResolvedValueOnce({
        description: 'Adult content detected',
        isInappropriate: true,
        inappropriateCategories: ['adult_content'], // Partial match
        confidence: 0.85,
        detectedObjects: [],
        detectedText: '',
        processingTime: 130,
      });

      const result = await contentFilter.analyzeImage(tenantId, imageUrl);

      expect(result.isBlocked).toBe(true);
    });

    it('should cache blocked categories', async () => {
      // First call - loads from database
      db.query.mockResolvedValueOnce([
        {
          value: ['adult', 'violence'],
        },
      ]);

      mockAIService.analyzeImage.mockResolvedValue({
        description: 'Safe image',
        isInappropriate: false,
        inappropriateCategories: [],
        confidence: 0.95,
        detectedObjects: [],
        detectedText: '',
        processingTime: 100,
      });

      await contentFilter.analyzeImage(tenantId, imageUrl);

      // Second call - should use cache
      await contentFilter.analyzeImage(tenantId, imageUrl);

      // Database should only be queried once
      expect(db.query).toHaveBeenCalledTimes(1);
    });

    it('should handle errors gracefully', async () => {
      db.query.mockRejectedValueOnce(new Error('Database error'));

      const result = await contentFilter.analyzeImage(tenantId, imageUrl);

      expect(result.isBlocked).toBe(false); // Fail safe
      expect(result.confidence).toBe(0);
      expect(result.description).toBe('Analysis failed');
    });

    it('should handle AI service errors', async () => {
      db.query.mockResolvedValueOnce([
        {
          value: ['adult'],
        },
      ]);

      mockAIService.analyzeImage.mockRejectedValueOnce(new Error('AI service error'));

      const result = await contentFilter.analyzeImage(tenantId, imageUrl);

      expect(result.isBlocked).toBe(false);
      expect(result.description).toBe('Analysis failed');
    });
  });

  describe('isCategoryBlocked', () => {
    it('should return true for blocked categories', async () => {
      db.query.mockResolvedValueOnce([
        {
          value: ['adult', 'violence', 'gore'],
        },
      ]);

      const result = await contentFilter.isCategoryBlocked(tenantId, 'adult');

      expect(result).toBe(true);
    });

    it('should return false for non-blocked categories', async () => {
      db.query.mockResolvedValueOnce([
        {
          value: ['adult', 'violence'],
        },
      ]);

      const result = await contentFilter.isCategoryBlocked(tenantId, 'spam');

      expect(result).toBe(false);
    });

    it('should be case-insensitive', async () => {
      db.query.mockResolvedValueOnce([
        {
          value: ['adult'],
        },
      ]);

      const result = await contentFilter.isCategoryBlocked(tenantId, 'ADULT');

      expect(result).toBe(true);
    });

    it('should handle partial matches', async () => {
      db.query.mockResolvedValueOnce([
        {
          value: ['adult'],
        },
      ]);

      const result = await contentFilter.isCategoryBlocked(tenantId, 'adult_content');

      expect(result).toBe(true);
    });
  });

  describe('updateBlockedCategories', () => {
    it('should update blocked categories in database', async () => {
      const categories = ['adult', 'violence', 'gore', 'hate_symbols'];

      db.query.mockResolvedValueOnce([]);

      await contentFilter.updateBlockedCategories(tenantId, categories);

      expect(db.query).toHaveBeenCalledWith(
        expect.stringContaining('INSERT INTO tenant_configs'),
        [tenantId, JSON.stringify(categories)]
      );
    });

    it('should clear Redis cache after update', async () => {
      const categories = ['adult', 'violence'];

      db.query.mockResolvedValueOnce([]);

      await contentFilter.updateBlockedCategories(tenantId, categories);

      expect(redisClient.del).toHaveBeenCalledWith(`blocked_categories:${tenantId}`);
    });

    it('should update memory cache', async () => {
      const categories = ['adult', 'violence'];

      db.query.mockResolvedValueOnce([]);

      await contentFilter.updateBlockedCategories(tenantId, categories);

      // Verify cache is updated by checking subsequent calls don't hit database
      db.query.mockClear();

      mockAIService.analyzeImage.mockResolvedValueOnce({
        description: 'Test',
        isInappropriate: false,
        inappropriateCategories: [],
        confidence: 0.9,
        detectedObjects: [],
        detectedText: '',
        processingTime: 100,
      });

      await contentFilter.analyzeImage(tenantId, imageUrl);

      // Should not query database again
      expect(db.query).not.toHaveBeenCalled();
    });

    it('should handle errors', async () => {
      const categories = ['adult'];

      db.query.mockRejectedValueOnce(new Error('Database error'));

      await expect(contentFilter.updateBlockedCategories(tenantId, categories)).rejects.toThrow(
        'Database error'
      );
    });
  });

  describe('Redis caching', () => {
    it('should use Redis cache when available', async () => {
      const categories = ['adult', 'violence'];
      redisClient.get.mockResolvedValueOnce(JSON.stringify(categories));

      mockAIService.analyzeImage.mockResolvedValueOnce({
        description: 'Test',
        isInappropriate: false,
        inappropriateCategories: [],
        confidence: 0.9,
        detectedObjects: [],
        detectedText: '',
        processingTime: 100,
      });

      await contentFilter.analyzeImage(tenantId, imageUrl);

      // Should not query database
      expect(db.query).not.toHaveBeenCalled();
    });

    it('should cache database results in Redis', async () => {
      const categories = ['adult', 'violence'];
      redisClient.get.mockResolvedValueOnce(null); // No cache
      db.query.mockResolvedValueOnce([{ value: categories }]);

      mockAIService.analyzeImage.mockResolvedValueOnce({
        description: 'Test',
        isInappropriate: false,
        inappropriateCategories: [],
        confidence: 0.9,
        detectedObjects: [],
        detectedText: '',
        processingTime: 100,
      });

      await contentFilter.analyzeImage(tenantId, imageUrl);

      expect(redisClient.set).toHaveBeenCalledWith(
        `blocked_categories:${tenantId}`,
        JSON.stringify(categories),
        3600
      );
    });
  });

  describe('default blocked categories', () => {
    it('should use default categories when none configured', async () => {
      redisClient.get.mockResolvedValueOnce(null);
      db.query.mockResolvedValueOnce([]); // No config

      mockAIService.analyzeImage.mockResolvedValueOnce({
        description: 'Adult content',
        isInappropriate: true,
        inappropriateCategories: ['adult', 'nsfw'],
        confidence: 0.9,
        detectedObjects: [],
        detectedText: '',
        processingTime: 100,
      });

      const result = await contentFilter.analyzeImage(tenantId, imageUrl);

      // Should still detect violations using default categories
      expect(result.isBlocked).toBe(true);
    });
  });
});
