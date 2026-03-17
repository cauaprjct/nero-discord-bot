import { ContextAnalyzer } from '../../../src/context/ContextAnalyzer';
import { IAIService, AIResponse } from '../../../src/ai/interfaces/IAIService';
import { Message } from '../../../src/context/interfaces/IContextAnalyzer';
import db from '../../../src/database/client';

// Mock dependencies
jest.mock('../../../src/database/client');
jest.mock('../../../src/utils/logger');

describe('ContextAnalyzer', () => {
  let contextAnalyzer: ContextAnalyzer;
  let mockAIService: jest.Mocked<IAIService>;

  const tenantId = 'tenant-123';
  const userId = 'user-456';
  const channelId = 'channel-789';

  beforeEach(() => {
    // Create mock AI service
    mockAIService = {
      processText: jest.fn(),
      analyzeImage: jest.fn(),
      getContext: jest.fn(),
      updateContext: jest.fn(),
      clearContext: jest.fn(),
      setPersonality: jest.fn(),
      healthCheck: jest.fn(),
    } as jest.Mocked<IAIService>;

    contextAnalyzer = new ContextAnalyzer(mockAIService);

    // Reset mocks
    jest.clearAllMocks();
  });

  describe('analyzeContext', () => {
    const currentMessage: Message = {
      id: 'msg-1',
      content: 'This is a test message',
      authorId: userId,
      channelId,
      timestamp: new Date(),
    };

    const channelHistory: Message[] = [
      {
        id: 'msg-0',
        content: 'Previous message',
        authorId: 'user-other',
        channelId,
        timestamp: new Date(Date.now() - 60000),
      },
    ];

    it('should analyze context successfully', async () => {
      // Mock database response for reputation
      (db.query as jest.Mock).mockResolvedValueOnce([
        {
          user_id: userId,
          score: 75,
          violations: 0,
          corrections: 0,
          last_updated: new Date(),
        },
      ]);

      // Mock AI response
      const aiResponse: AIResponse = {
        text: JSON.stringify({
          conversationTopic: 'General discussion',
          sentiment: 0.5,
          isEducational: false,
          isQuote: false,
          confidenceScore: 0.8,
          explanation: 'Normal conversation',
        }),
        model: 'gemini-2.5',
        processingTime: 100,
      };
      mockAIService.processText.mockResolvedValueOnce(aiResponse);

      const result = await contextAnalyzer.analyzeContext(
        tenantId,
        currentMessage,
        channelHistory
      );

      expect(result.conversationTopic).toBe('General discussion');
      expect(result.sentiment).toBe(0.5);
      expect(result.isEducational).toBe(false);
      expect(result.isQuote).toBe(false);
      expect(result.confidenceScore).toBe(0.8);
      expect(result.explanation).toBe('Normal conversation');
      expect(mockAIService.processText).toHaveBeenCalledTimes(1);
    });

    it('should detect educational context', async () => {
      (db.query as jest.Mock).mockResolvedValueOnce([
        {
          user_id: userId,
          score: 50,
          violations: 0,
          corrections: 0,
          last_updated: new Date(),
        },
      ]);

      const aiResponse: AIResponse = {
        text: JSON.stringify({
          conversationTopic: 'History lesson',
          sentiment: 0.2,
          isEducational: true,
          isQuote: false,
          confidenceScore: 0.9,
          explanation: 'Discussing historical context for educational purposes',
        }),
        model: 'gemini-2.5',
        processingTime: 100,
      };
      mockAIService.processText.mockResolvedValueOnce(aiResponse);

      const result = await contextAnalyzer.analyzeContext(
        tenantId,
        currentMessage,
        channelHistory
      );

      expect(result.isEducational).toBe(true);
      expect(result.confidenceScore).toBe(0.9);
    });

    it('should detect quoted content', async () => {
      (db.query as jest.Mock).mockResolvedValueOnce([
        {
          user_id: userId,
          score: 60,
          violations: 0,
          corrections: 0,
          last_updated: new Date(),
        },
      ]);

      const aiResponse: AIResponse = {
        text: JSON.stringify({
          conversationTopic: 'Discussing article',
          sentiment: 0,
          isEducational: false,
          isQuote: true,
          confidenceScore: 0.85,
          explanation: 'User is quoting from an article',
        }),
        model: 'gemini-2.5',
        processingTime: 100,
      };
      mockAIService.processText.mockResolvedValueOnce(aiResponse);

      const result = await contextAnalyzer.analyzeContext(
        tenantId,
        currentMessage,
        channelHistory
      );

      expect(result.isQuote).toBe(true);
      expect(result.confidenceScore).toBe(0.85);
    });

    it('should limit history to 20 messages', async () => {
      const largeHistory: Message[] = Array.from({ length: 30 }, (_, i) => ({
        id: `msg-${i}`,
        content: `Message ${i}`,
        authorId: 'user-other',
        channelId,
        timestamp: new Date(Date.now() - (30 - i) * 60000),
      }));

      (db.query as jest.Mock).mockResolvedValueOnce([
        {
          user_id: userId,
          score: 50,
          violations: 0,
          corrections: 0,
          last_updated: new Date(),
        },
      ]);

      const aiResponse: AIResponse = {
        text: JSON.stringify({
          conversationTopic: 'Test',
          sentiment: 0,
          isEducational: false,
          isQuote: false,
          confidenceScore: 0.7,
          explanation: 'Test',
        }),
        model: 'gemini-2.5',
        processingTime: 100,
      };
      mockAIService.processText.mockResolvedValueOnce(aiResponse);

      const result = await contextAnalyzer.analyzeContext(
        tenantId,
        currentMessage,
        largeHistory
      );

      expect(result.relevantHistory.length).toBeLessThanOrEqual(20);
    });

    it('should return neutral analysis on AI error', async () => {
      (db.query as jest.Mock).mockResolvedValueOnce([
        {
          user_id: userId,
          score: 50,
          violations: 0,
          corrections: 0,
          last_updated: new Date(),
        },
      ]);

      mockAIService.processText.mockRejectedValueOnce(new Error('AI service error'));

      const result = await contextAnalyzer.analyzeContext(
        tenantId,
        currentMessage,
        channelHistory
      );

      expect(result.conversationTopic).toBe('Unknown');
      expect(result.sentiment).toBe(0);
      expect(result.confidenceScore).toBe(0.5);
      expect(result.explanation).toBe('Neutral analysis due to error');
    });

    it('should clamp sentiment values', async () => {
      (db.query as jest.Mock).mockResolvedValueOnce([
        {
          user_id: userId,
          score: 50,
          violations: 0,
          corrections: 0,
          last_updated: new Date(),
        },
      ]);

      const aiResponse: AIResponse = {
        text: JSON.stringify({
          conversationTopic: 'Test',
          sentiment: 5.0, // Out of range
          isEducational: false,
          isQuote: false,
          confidenceScore: 1.5, // Out of range
          explanation: 'Test',
        }),
        model: 'gemini-2.5',
        processingTime: 100,
      };
      mockAIService.processText.mockResolvedValueOnce(aiResponse);

      const result = await contextAnalyzer.analyzeContext(
        tenantId,
        currentMessage,
        channelHistory
      );

      expect(result.sentiment).toBe(1); // Clamped to max
      expect(result.confidenceScore).toBe(1); // Clamped to max
    });
  });

  describe('getUserReputation', () => {
    it('should return existing reputation', async () => {
      const mockReputation = {
        user_id: userId,
        score: 75,
        violations: 2,
        corrections: 1,
        last_updated: new Date(),
      };

      (db.query as jest.Mock).mockResolvedValueOnce([mockReputation]);

      const result = await contextAnalyzer.getUserReputation(tenantId, userId);

      expect(result.userId).toBe(userId);
      expect(result.score).toBe(75);
      expect(result.violations).toBe(2);
      expect(result.corrections).toBe(1);
      expect(result.trustLevel).toBe('high');
    });

    it('should initialize reputation for new user', async () => {
      (db.query as jest.Mock)
        .mockResolvedValueOnce([]) // No existing reputation
        .mockResolvedValueOnce([]); // Insert query

      const result = await contextAnalyzer.getUserReputation(tenantId, userId);

      expect(result.userId).toBe(userId);
      expect(result.score).toBe(50);
      expect(result.violations).toBe(0);
      expect(result.corrections).toBe(0);
      expect(result.trustLevel).toBe('medium');
    });

    it('should calculate trust levels correctly', async () => {
      // High trust
      (db.query as jest.Mock).mockResolvedValueOnce([
        {
          user_id: userId,
          score: 80,
          violations: 0,
          corrections: 0,
          last_updated: new Date(),
        },
      ]);

      let result = await contextAnalyzer.getUserReputation(tenantId, userId);
      expect(result.trustLevel).toBe('high');

      // Medium trust
      (db.query as jest.Mock).mockResolvedValueOnce([
        {
          user_id: userId,
          score: 50,
          violations: 1,
          corrections: 0,
          last_updated: new Date(),
        },
      ]);

      result = await contextAnalyzer.getUserReputation(tenantId, userId);
      expect(result.trustLevel).toBe('medium');

      // Low trust
      (db.query as jest.Mock).mockResolvedValueOnce([
        {
          user_id: userId,
          score: 20,
          violations: 5,
          corrections: 0,
          last_updated: new Date(),
        },
      ]);

      result = await contextAnalyzer.getUserReputation(tenantId, userId);
      expect(result.trustLevel).toBe('low');
    });

    it('should return default reputation on database error', async () => {
      (db.query as jest.Mock).mockRejectedValueOnce(new Error('Database error'));

      const result = await contextAnalyzer.getUserReputation(tenantId, userId);

      expect(result.score).toBe(50);
      expect(result.trustLevel).toBe('medium');
    });
  });

  describe('updateReputation', () => {
    it('should update reputation with positive delta', async () => {
      (db.query as jest.Mock)
        .mockResolvedValueOnce([
          {
            user_id: userId,
            score: 50,
            violations: 0,
            corrections: 0,
            last_updated: new Date(),
          },
        ])
        .mockResolvedValueOnce([]);

      await contextAnalyzer.updateReputation(tenantId, userId, 10);

      expect(db.query).toHaveBeenCalledWith(
        expect.stringContaining('UPDATE user_reputation'),
        [10, tenantId, userId]
      );
    });

    it('should update reputation with negative delta', async () => {
      (db.query as jest.Mock)
        .mockResolvedValueOnce([
          {
            user_id: userId,
            score: 50,
            violations: 0,
            corrections: 0,
            last_updated: new Date(),
          },
        ])
        .mockResolvedValueOnce([]);

      await contextAnalyzer.updateReputation(tenantId, userId, -15);

      expect(db.query).toHaveBeenCalledWith(
        expect.stringContaining('UPDATE user_reputation'),
        [-15, tenantId, userId]
      );
    });

    it('should throw error on database failure', async () => {
      (db.query as jest.Mock)
        .mockResolvedValueOnce([
          {
            user_id: userId,
            score: 50,
            violations: 0,
            corrections: 0,
            last_updated: new Date(),
          },
        ])
        .mockRejectedValueOnce(new Error('Database error'));

      await expect(
        contextAnalyzer.updateReputation(tenantId, userId, 5)
      ).rejects.toThrow('Database error');
    });
  });

  describe('recordCorrection', () => {
    const messageId = 'msg-123';

    it('should record correction successfully', async () => {
      (db.query as jest.Mock)
        .mockResolvedValueOnce([]) // Insert correction
        .mockResolvedValueOnce([{ user_id: userId }]) // Get message user
        .mockResolvedValueOnce([]); // Update corrections count

      await contextAnalyzer.recordCorrection(tenantId, messageId, false, 'Test note');

      expect(db.query).toHaveBeenCalledWith(
        expect.stringContaining('INSERT INTO moderation_corrections'),
        [tenantId, messageId, false, 'Test note']
      );
    });

    it('should record correction without note', async () => {
      (db.query as jest.Mock)
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([{ user_id: userId }])
        .mockResolvedValueOnce([]);

      await contextAnalyzer.recordCorrection(tenantId, messageId, true);

      expect(db.query).toHaveBeenCalledWith(
        expect.stringContaining('INSERT INTO moderation_corrections'),
        [tenantId, messageId, true, null]
      );
    });

    it('should update user corrections count', async () => {
      (db.query as jest.Mock)
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([{ user_id: userId }])
        .mockResolvedValueOnce([]);

      await contextAnalyzer.recordCorrection(tenantId, messageId, false);

      expect(db.query).toHaveBeenCalledWith(
        expect.stringContaining('UPDATE user_reputation'),
        [tenantId, userId]
      );
    });

    it('should throw error on database failure', async () => {
      (db.query as jest.Mock).mockRejectedValueOnce(new Error('Database error'));

      await expect(
        contextAnalyzer.recordCorrection(tenantId, messageId, true)
      ).rejects.toThrow('Database error');
    });
  });

  describe('healthCheck', () => {
    it('should return true when all services are healthy', async () => {
      (db.healthCheck as jest.Mock).mockResolvedValueOnce(true);
      mockAIService.healthCheck.mockResolvedValueOnce(true);

      const result = await contextAnalyzer.healthCheck();

      expect(result).toBe(true);
      expect(db.healthCheck).toHaveBeenCalled();
      expect(mockAIService.healthCheck).toHaveBeenCalled();
    });

    it('should return false when database is unhealthy', async () => {
      (db.healthCheck as jest.Mock).mockResolvedValueOnce(false);
      mockAIService.healthCheck.mockResolvedValueOnce(true);

      const result = await contextAnalyzer.healthCheck();

      expect(result).toBe(false);
    });

    it('should return false when AI service is unhealthy', async () => {
      (db.healthCheck as jest.Mock).mockResolvedValueOnce(true);
      mockAIService.healthCheck.mockResolvedValueOnce(false);

      const result = await contextAnalyzer.healthCheck();

      expect(result).toBe(false);
    });

    it('should return false on error', async () => {
      (db.healthCheck as jest.Mock).mockRejectedValueOnce(new Error('Health check error'));

      const result = await contextAnalyzer.healthCheck();

      expect(result).toBe(false);
    });
  });
});
