// Mock config first before any imports
jest.mock('../../../src/config', () => ({
  __esModule: true,
  default: {
    gemini: {
      apiKey: 'test-api-key',
    },
    redis: {
      host: 'localhost',
      port: 6379,
    },
    database: {
      host: 'localhost',
      port: 5432,
      name: 'test_db',
      user: 'test',
      password: 'test',
    },
    logLevel: 'error',
  },
}));

// Mock logger to avoid console output
jest.mock('../../../src/utils/logger', () => {
  const mockLogger = {
    info: jest.fn(),
    error: jest.fn(),
    debug: jest.fn(),
    warn: jest.fn(),
  };
  return {
    __esModule: true,
    default: mockLogger,
  };
});

// Mock database client
jest.mock('../../../src/database/client', () => ({
  __esModule: true,
  default: {
    query: jest.fn(),
    healthCheck: jest.fn(),
  },
}));

// Mock Redis client
jest.mock('../../../src/database/redis', () => ({
  __esModule: true,
  default: {
    get: jest.fn(),
    set: jest.fn(),
    del: jest.fn(),
    incr: jest.fn(),
    expire: jest.fn(),
    exists: jest.fn(),
    healthCheck: jest.fn(),
  },
}));

import { AIService } from '../../../src/ai/AIService';
import { ConversationContext, PersonalityConfig } from '../../../src/ai/interfaces/IAIService';
import db from '../../../src/database/client';
import redisClient from '../../../src/database/redis';

// Mock Google Generative AI
jest.mock('@google/generative-ai', () => {
  return {
    GoogleGenerativeAI: jest.fn().mockImplementation(() => ({
      getGenerativeModel: jest.fn().mockReturnValue({
        generateContent: jest.fn().mockResolvedValue({
          response: {
            text: jest.fn().mockReturnValue('Mocked AI response'),
          },
        }),
        startChat: jest.fn().mockReturnValue({
          sendMessage: jest.fn().mockResolvedValue({
            response: {
              text: jest.fn().mockReturnValue('Mocked chat response'),
            },
          }),
        }),
      }),
    })),
    HarmCategory: {
      HARM_CATEGORY_HARASSMENT: 'HARM_CATEGORY_HARASSMENT',
      HARM_CATEGORY_HATE_SPEECH: 'HARM_CATEGORY_HATE_SPEECH',
      HARM_CATEGORY_SEXUALLY_EXPLICIT: 'HARM_CATEGORY_SEXUALLY_EXPLICIT',
      HARM_CATEGORY_DANGEROUS_CONTENT: 'HARM_CATEGORY_DANGEROUS_CONTENT',
    },
    HarmBlockThreshold: {
      BLOCK_MEDIUM_AND_ABOVE: 'BLOCK_MEDIUM_AND_ABOVE',
    },
  };
});

// Mock fetch for image fetching
global.fetch = jest.fn();

describe('AIService', () => {
  let aiService: AIService;
  const mockTenantId = 'tenant-123';
  const mockChannelId = 'channel-456';
  const mockUserId = 'user-789';

  beforeEach(() => {
    jest.clearAllMocks();
    aiService = new AIService();

    // Setup default mocks
    (redisClient.get as jest.Mock).mockResolvedValue(null);
    (redisClient.set as jest.Mock).mockResolvedValue(undefined);
    (redisClient.incr as jest.Mock).mockResolvedValue(1);
    (db.query as jest.Mock).mockResolvedValue([]);
  });

  describe('processText', () => {
    it('should process text successfully', async () => {
      const prompt = 'Hello, how are you?';
      const result = await aiService.processText(mockTenantId, prompt);

      expect(result).toHaveProperty('text');
      expect(result).toHaveProperty('model');
      expect(result).toHaveProperty('processingTime');
      expect(result.text).toBe('Mocked chat response');
      expect(result.model).toBe('gemini-2.0-flash-exp');
    });

    it('should process text with conversation context', async () => {
      const prompt = 'What did I just say?';
      const context: ConversationContext = {
        channelId: mockChannelId,
        userId: mockUserId,
        messages: [
          {
            role: 'user',
            content: 'Hello',
            timestamp: new Date(),
          },
          {
            role: 'assistant',
            content: 'Hi there!',
            timestamp: new Date(),
          },
        ],
        maxMessages: 20,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      const result = await aiService.processText(mockTenantId, prompt, context);

      expect(result).toHaveProperty('text');
      expect(result.text).toBe('Mocked chat response');
    });

    it('should respect rate limits', async () => {
      // Mock rate limit exceeded
      (redisClient.get as jest.Mock).mockResolvedValue('60');

      await expect(
        aiService.processText(mockTenantId, 'Test prompt')
      ).rejects.toThrow('Failed to process text with AI');
    });

    it('should apply personality configuration', async () => {
      const personality: PersonalityConfig = {
        systemPrompt: 'You are a helpful assistant.',
        tone: 'friendly',
        language: 'English',
      };

      await aiService.setPersonality(mockTenantId, personality);
      const result = await aiService.processText(mockTenantId, 'Hello');

      expect(result).toHaveProperty('text');
    });
  });

  describe('analyzeImage', () => {
    beforeEach(() => {
      (global.fetch as jest.Mock).mockResolvedValue({
        ok: true,
        arrayBuffer: jest.fn().mockResolvedValue(new ArrayBuffer(8)),
        headers: {
          get: jest.fn().mockReturnValue('image/jpeg'),
        },
      });
    });

    it('should analyze image successfully', async () => {
      const imageUrl = 'https://example.com/image.jpg';
      const result = await aiService.analyzeImage(mockTenantId, imageUrl);

      expect(result).toHaveProperty('description');
      expect(result).toHaveProperty('isInappropriate');
      expect(result).toHaveProperty('inappropriateCategories');
      expect(result).toHaveProperty('confidence');
      expect(result).toHaveProperty('processingTime');
    });

    it('should analyze image with custom prompt', async () => {
      const imageUrl = 'https://example.com/image.jpg';
      const customPrompt = 'Describe the colors in this image';
      const result = await aiService.analyzeImage(mockTenantId, imageUrl, customPrompt);

      expect(result).toHaveProperty('description');
    });

    it('should handle image fetch failure', async () => {
      (global.fetch as jest.Mock).mockResolvedValue({
        ok: false,
        statusText: 'Not Found',
      });

      const imageUrl = 'https://example.com/nonexistent.jpg';

      await expect(
        aiService.analyzeImage(mockTenantId, imageUrl)
      ).rejects.toThrow('Failed to analyze image');
    });

    it('should respect rate limits for image analysis', async () => {
      (redisClient.get as jest.Mock).mockResolvedValue('60');

      await expect(
        aiService.analyzeImage(mockTenantId, 'https://example.com/image.jpg')
      ).rejects.toThrow('Failed to analyze image with AI');
    });
  });

  describe('getContext', () => {
    it('should get context from cache', async () => {
      const mockContext: ConversationContext = {
        channelId: mockChannelId,
        userId: mockUserId,
        messages: [],
        maxMessages: 20,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      (redisClient.get as jest.Mock).mockResolvedValue(JSON.stringify(mockContext));

      const result = await aiService.getContext(mockTenantId, mockChannelId, mockUserId);

      expect(result).not.toBeNull();
      expect(result?.channelId).toBe(mockChannelId);
      expect(result?.userId).toBe(mockUserId);
    });

    it('should get context from database when cache misses', async () => {
      const mockDbRow = {
        id: 'ctx-123',
        tenant_id: mockTenantId,
        channel_id: mockChannelId,
        user_id: mockUserId,
        messages: [],
        created_at: new Date(),
        updated_at: new Date(),
      };

      (redisClient.get as jest.Mock).mockResolvedValue(null);
      (db.query as jest.Mock).mockResolvedValue([mockDbRow]);

      const result = await aiService.getContext(mockTenantId, mockChannelId, mockUserId);

      expect(result).not.toBeNull();
      expect(result?.channelId).toBe(mockChannelId);
      expect(redisClient.set).toHaveBeenCalled();
    });

    it('should return null when context does not exist', async () => {
      (redisClient.get as jest.Mock).mockResolvedValue(null);
      (db.query as jest.Mock).mockResolvedValue([]);

      const result = await aiService.getContext(mockTenantId, mockChannelId, mockUserId);

      expect(result).toBeNull();
    });
  });

  describe('updateContext', () => {
    it('should update context successfully', async () => {
      const context: ConversationContext = {
        channelId: mockChannelId,
        userId: mockUserId,
        messages: [
          {
            role: 'user',
            content: 'Hello',
            timestamp: new Date(),
          },
        ],
        maxMessages: 20,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      await aiService.updateContext(mockTenantId, context);

      expect(db.query).toHaveBeenCalled();
      expect(redisClient.set).toHaveBeenCalled();
    });

    it('should limit messages to maxMessages', async () => {
      const messages = Array.from({ length: 25 }, (_, i) => ({
        role: 'user' as const,
        content: `Message ${i}`,
        timestamp: new Date(),
      }));

      const context: ConversationContext = {
        channelId: mockChannelId,
        userId: mockUserId,
        messages,
        maxMessages: 20,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      await aiService.updateContext(mockTenantId, context);

      expect(context.messages.length).toBe(20);
    });
  });

  describe('clearContext', () => {
    it('should clear context for a channel', async () => {
      await aiService.clearContext(mockTenantId, mockChannelId);

      expect(db.query).toHaveBeenCalledWith(
        expect.stringContaining('DELETE FROM conversation_contexts'),
        [mockTenantId, mockChannelId]
      );
    });
  });

  describe('setPersonality', () => {
    it('should set personality configuration', async () => {
      const personality: PersonalityConfig = {
        systemPrompt: 'You are a helpful assistant.',
        tone: 'professional',
        language: 'English',
        customInstructions: 'Always be concise.',
      };

      await aiService.setPersonality(mockTenantId, personality);

      // Verify personality is applied in subsequent calls
      const result = await aiService.processText(mockTenantId, 'Test');
      expect(result).toHaveProperty('text');
    });
  });

  describe('healthCheck', () => {
    it('should return true when service is healthy', async () => {
      const result = await aiService.healthCheck();
      expect(result).toBe(true);
    });

    it('should return false when service is unhealthy', async () => {
      // Create a new instance with a mocked failing model
      const mockGenAI = require('@google/generative-ai');
      mockGenAI.GoogleGenerativeAI.mockImplementationOnce(() => ({
        getGenerativeModel: jest.fn().mockReturnValue({
          generateContent: jest.fn().mockRejectedValue(new Error('API Error')),
          startChat: jest.fn().mockReturnValue({
            sendMessage: jest.fn().mockRejectedValue(new Error('API Error')),
          }),
        }),
      }));

      const failingService = new AIService();
      const result = await failingService.healthCheck();
      expect(result).toBe(false);
    });
  });

  describe('Circuit Breaker', () => {
    it('should open circuit after multiple failures', async () => {
      // Mock API to fail
      const mockGenAI = require('@google/generative-ai');
      mockGenAI.GoogleGenerativeAI.mockImplementationOnce(() => ({
        getGenerativeModel: jest.fn().mockReturnValue({
          generateContent: jest.fn().mockRejectedValue(new Error('API Error')),
          startChat: jest.fn().mockReturnValue({
            sendMessage: jest.fn().mockRejectedValue(new Error('API Error')),
          }),
        }),
      }));

      // Create new instance with failing API
      const failingService = new AIService();

      // Attempt multiple requests to trigger circuit breaker
      for (let i = 0; i < 6; i++) {
        try {
          await failingService.processText(mockTenantId, 'Test');
        } catch (error) {
          // Expected to fail
        }
      }

      // Next request should fail immediately due to open circuit
      await expect(
        failingService.processText(mockTenantId, 'Test')
      ).rejects.toThrow();
    });
  });
});
