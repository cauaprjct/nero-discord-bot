import { ModerationEngine } from '../../../src/moderation/ModerationEngine';
import { ModerationRules } from '../../../src/moderation';
import { Message } from '../../../src/context/interfaces/IContextAnalyzer';

// Mock dependencies
const mockContextAnalyzer = {
  analyzeContext: jest.fn(),
  getUserReputation: jest.fn(),
  updateReputation: jest.fn(),
  recordCorrection: jest.fn(),
  healthCheck: jest.fn(),
};

const mockAIService = {
  processText: jest.fn(),
  analyzeImage: jest.fn(),
  getContext: jest.fn(),
  updateContext: jest.fn(),
  clearContext: jest.fn(),
  setPersonality: jest.fn(),
  healthCheck: jest.fn(),
};

const mockContentFilter = {
  analyzeImage: jest.fn(),
  isCategoryBlocked: jest.fn(),
  updateBlockedCategories: jest.fn(),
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
  sAdd: jest.fn(),
  sRem: jest.fn(),
  sMembers: jest.fn().mockResolvedValue([]),
}));

const db = require('../../../src/database/client');
const redisClient = require('../../../src/database/redis');

describe('ModerationEngine', () => {
  let moderationEngine: ModerationEngine;
  const tenantId = 'test-tenant-id';

  beforeEach(() => {
    jest.clearAllMocks();
    moderationEngine = new ModerationEngine(
      mockContextAnalyzer as any,
      mockAIService as any,
      mockContentFilter as any
    );

    // Default mock implementations
    mockContextAnalyzer.healthCheck.mockResolvedValue(true);
    mockAIService.healthCheck.mockResolvedValue(true);
    mockContextAnalyzer.analyzeContext.mockResolvedValue({
      conversationTopic: 'General discussion',
      sentiment: 0,
      isEducational: false,
      isQuote: false,
      confidenceScore: 0.8,
      relevantHistory: [],
      explanation: 'Normal conversation',
    });
  });

  describe('analyzeMessage', () => {
    const testMessage: Message = {
      id: 'msg-123',
      content: 'This is a test message',
      authorId: 'user-123',
      channelId: 'channel-123',
      timestamp: new Date(),
    };

    it('should return non-violation when moderation is disabled', async () => {
      db.query.mockResolvedValueOnce([
        {
          value: {
            enabled: false,
            sensitivity: 'medium',
            autoActions: {},
            monitoredChannels: [],
            exemptRoles: [],
          },
        },
      ]);

      const result = await moderationEngine.analyzeMessage(tenantId, testMessage);

      expect(result.isViolation).toBe(false);
      expect(result.suggestedAction).toBe('none');
    });

    it('should return non-violation for whitelisted content', async () => {
      db.query.mockResolvedValueOnce([
        {
          value: {
            enabled: true,
            sensitivity: 'medium',
            autoActions: { toxicity: 'warn' },
            monitoredChannels: [],
            exemptRoles: [],
          },
        },
      ]);

      redisClient.sMembers.mockResolvedValueOnce(['test message']);

      const result = await moderationEngine.analyzeMessage(tenantId, testMessage);

      expect(result.isViolation).toBe(false);
    });

    it('should detect blacklisted content', async () => {
      db.query.mockResolvedValueOnce([
        {
          value: {
            enabled: true,
            sensitivity: 'medium',
            autoActions: { toxicity: 'delete' },
            monitoredChannels: [],
            exemptRoles: [],
          },
        },
      ]);

      redisClient.sMembers
        .mockResolvedValueOnce([]) // whitelist
        .mockResolvedValueOnce(['badword']); // blacklist

      const message = { ...testMessage, content: 'This contains badword' };
      const result = await moderationEngine.analyzeMessage(tenantId, message);

      expect(result.isViolation).toBe(true);
      expect(result.confidence).toBe(1.0);
      expect(result.suggestedAction).toBe('delete');
    });

    it('should skip moderation for educational content with high confidence', async () => {
      db.query.mockResolvedValueOnce([
        {
          value: {
            enabled: true,
            sensitivity: 'medium',
            autoActions: { toxicity: 'warn' },
            monitoredChannels: [],
            exemptRoles: [],
          },
        },
      ]);

      mockContextAnalyzer.analyzeContext.mockResolvedValueOnce({
        conversationTopic: 'History lesson',
        sentiment: 0.5,
        isEducational: true,
        isQuote: false,
        confidenceScore: 0.9,
        relevantHistory: [],
        explanation: 'Educational discussion',
      });

      const result = await moderationEngine.analyzeMessage(tenantId, testMessage);

      expect(result.isViolation).toBe(false);
      expect(result.explanation).toContain('educational');
    });

    it('should detect violations using AI analysis', async () => {
      db.query.mockResolvedValueOnce([
        {
          value: {
            enabled: true,
            sensitivity: 'medium',
            autoActions: { toxicity: 'warn', spam: 'delete' },
            monitoredChannels: [],
            exemptRoles: [],
          },
        },
      ]);

      mockAIService.processText.mockResolvedValueOnce({
        text: JSON.stringify({
          categories: ['spam', 'toxicity'],
          confidence: 0.85,
          explanation: 'Message contains spam and toxic language',
        }),
        model: 'gemini-2.0-flash-exp',
        processingTime: 100,
      });

      const result = await moderationEngine.analyzeMessage(tenantId, testMessage);

      expect(result.isViolation).toBe(true);
      expect(result.categories).toContain('spam');
      expect(result.categories).toContain('toxicity');
      expect(result.suggestedAction).toBe('delete'); // Most severe action
    });

    it('should adjust confidence based on user reputation', async () => {
      db.query.mockResolvedValueOnce([
        {
          value: {
            enabled: true,
            sensitivity: 'medium',
            autoActions: { toxicity: 'warn' },
            monitoredChannels: [],
            exemptRoles: [],
          },
        },
      ]);

      mockContextAnalyzer.analyzeContext.mockResolvedValueOnce({
        conversationTopic: 'Discussion',
        sentiment: 0,
        isEducational: false,
        isQuote: false,
        confidenceScore: 0.8,
        relevantHistory: [],
        explanation: 'Normal conversation',
        userReputation: {
          userId: 'user-123',
          score: 90,
          violations: 0,
          corrections: 0,
          lastUpdated: new Date(),
          trustLevel: 'high',
        },
      });

      mockAIService.processText.mockResolvedValueOnce({
        text: JSON.stringify({
          categories: ['toxicity'],
          confidence: 0.65,
          explanation: 'Potentially toxic',
        }),
        model: 'gemini-2.0-flash-exp',
        processingTime: 100,
      });

      const result = await moderationEngine.analyzeMessage(tenantId, testMessage);

      // Confidence should be reduced for high-reputation users
      expect(result.confidence).toBeLessThan(0.65);
    });

    it('should respect sensitivity levels', async () => {
      // High sensitivity (0.4 threshold)
      db.query.mockResolvedValueOnce([
        {
          value: {
            enabled: true,
            sensitivity: 'high',
            autoActions: { toxicity: 'warn' },
            monitoredChannels: [],
            exemptRoles: [],
          },
        },
      ]);

      mockAIService.processText.mockResolvedValueOnce({
        text: JSON.stringify({
          categories: ['toxicity'],
          confidence: 0.45,
          explanation: 'Mildly toxic',
        }),
        model: 'gemini-2.0-flash-exp',
        processingTime: 100,
      });

      const result = await moderationEngine.analyzeMessage(tenantId, testMessage);

      expect(result.isViolation).toBe(true); // Should trigger with high sensitivity
    });

    it('should handle errors gracefully', async () => {
      db.query.mockRejectedValueOnce(new Error('Database error'));

      const result = await moderationEngine.analyzeMessage(tenantId, testMessage);

      expect(result.isViolation).toBe(false); // Fail safe
      expect(result.suggestedAction).toBe('none');
    });
  });

  describe('analyzeImage', () => {
    const imageUrl = 'https://example.com/image.jpg';

    it('should return non-violation when moderation is disabled', async () => {
      db.query.mockResolvedValueOnce([
        {
          value: {
            enabled: false,
            sensitivity: 'medium',
            autoActions: {},
            monitoredChannels: [],
            exemptRoles: [],
          },
        },
      ]);

      const result = await moderationEngine.analyzeImage(tenantId, imageUrl);

      expect(result.isViolation).toBe(false);
    });

    it('should detect inappropriate images', async () => {
      db.query.mockResolvedValueOnce([
        {
          value: {
            enabled: true,
            sensitivity: 'medium',
            autoActions: { nsfw: 'delete', violence: 'delete' },
            monitoredChannels: [],
            exemptRoles: [],
          },
        },
      ]);

      mockContentFilter.analyzeImage.mockResolvedValueOnce({
        isBlocked: true,
        detectedCategories: ['adult', 'nsfw'],
        confidence: 0.9,
        description: 'Image contains adult content',
      });

      const result = await moderationEngine.analyzeImage(tenantId, imageUrl);

      expect(result.isViolation).toBe(true);
      expect(result.categories).toContain('adult_content');
      expect(result.suggestedAction).toBe('delete');
    });

    it('should return non-violation for safe images', async () => {
      db.query.mockResolvedValueOnce([
        {
          value: {
            enabled: true,
            sensitivity: 'medium',
            autoActions: {},
            monitoredChannels: [],
            exemptRoles: [],
          },
        },
      ]);

      mockContentFilter.analyzeImage.mockResolvedValueOnce({
        isBlocked: false,
        detectedCategories: [],
        confidence: 0.95,
        description: 'Safe image',
      });

      const result = await moderationEngine.analyzeImage(tenantId, imageUrl);

      expect(result.isViolation).toBe(false);
    });
  });

  describe('executeAction', () => {
    it('should record action in database', async () => {
      db.query.mockResolvedValueOnce([]);

      await moderationEngine.executeAction(tenantId, 'warn', 'user-123', 'Toxic behavior');

      expect(db.query).toHaveBeenCalledWith(
        expect.stringContaining('INSERT INTO moderation_actions'),
        expect.arrayContaining([tenantId, 'user-123', 'warn', 'Toxic behavior'])
      );
    });

    it('should update user reputation', async () => {
      db.query.mockResolvedValueOnce([]);

      await moderationEngine.executeAction(tenantId, 'ban', 'user-123', 'Hate speech');

      expect(mockContextAnalyzer.updateReputation).toHaveBeenCalledWith(
        tenantId,
        'user-123',
        -30 // Ban penalty
      );
    });
  });

  describe('whitelist and blacklist management', () => {
    it('should add term to whitelist', async () => {
      await moderationEngine.addToWhitelist(tenantId, 'TestTerm');

      expect(redisClient.sAdd).toHaveBeenCalledWith(`whitelist:${tenantId}`, 'testterm');
    });

    it('should add term to blacklist', async () => {
      await moderationEngine.addToBlacklist(tenantId, 'BadWord');

      expect(redisClient.sAdd).toHaveBeenCalledWith(`blacklist:${tenantId}`, 'badword');
    });

    it('should remove term from whitelist', async () => {
      await moderationEngine.removeFromWhitelist(tenantId, 'TestTerm');

      expect(redisClient.sRem).toHaveBeenCalledWith(`whitelist:${tenantId}`, 'testterm');
    });

    it('should remove term from blacklist', async () => {
      await moderationEngine.removeFromBlacklist(tenantId, 'BadWord');

      expect(redisClient.sRem).toHaveBeenCalledWith(`blacklist:${tenantId}`, 'badword');
    });
  });

  describe('updateRules', () => {
    it('should update moderation rules', async () => {
      const rules: ModerationRules = {
        enabled: true,
        sensitivity: 'high',
        autoActions: {
          spam: 'delete',
          toxicity: 'warn',
          nsfw: 'ban',
          hate_speech: 'ban',
          violence: 'delete',
        },
        monitoredChannels: ['channel-1'],
        exemptRoles: ['moderator'],
      };

      db.query.mockResolvedValueOnce([]);

      await moderationEngine.updateRules(tenantId, rules);

      expect(db.query).toHaveBeenCalledWith(
        expect.stringContaining('INSERT INTO tenant_configs'),
        [tenantId, JSON.stringify(rules)]
      );

      expect(redisClient.del).toHaveBeenCalledWith(`moderation_rules:${tenantId}`);
    });
  });

  describe('healthCheck', () => {
    it('should return true when all services are healthy', async () => {
      const result = await moderationEngine.healthCheck();

      expect(result).toBe(true);
      expect(db.healthCheck).toHaveBeenCalled();
      expect(mockContextAnalyzer.healthCheck).toHaveBeenCalled();
      expect(mockAIService.healthCheck).toHaveBeenCalled();
    });

    it('should return false when any service is unhealthy', async () => {
      mockAIService.healthCheck.mockResolvedValueOnce(false);

      const result = await moderationEngine.healthCheck();

      expect(result).toBe(false);
    });
  });
});
