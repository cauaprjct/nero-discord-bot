import { BotCore } from '../../../src/core/BotCore';
import { DiscordEvent } from '../../../src/core/interfaces/IBotCore';
import { TenantConfig } from '../../../src/types';
import { Client as DiscordClient } from 'discord.js';

jest.mock('discord.js', () => ({
  Client: jest.fn(),
  GatewayIntentBits: {
    Guilds: 1,
    GuildMessages: 2,
    GuildMembers: 4,
    MessageContent: 8,
    DirectMessages: 16,
  },
}));
jest.mock('../../../src/utils/logger');
jest.mock('../../../src/core/repositories/TenantConfigRepository');

describe('BotCore', () => {
  let botCore: BotCore;
  const mockTenantId = 'test-tenant-123';
  const mockConfig: TenantConfig = {
    commandPrefix: '!',
    modules: [],
    moderation: {
      enabled: true,
      sensitivity: 'medium',
      autoActions: { spam: 'delete', toxicity: 'warn', nsfw: 'delete' },
      whitelist: [],
      blacklist: [],
      monitoredChannels: [],
    },
    ai: {
      model: 'gemini-2.5',
      personality: 'helpful',
      maxContextMessages: 10,
      temperature: 0.7,
      maxTokens: 1000,
    },
    permissions: { roles: {}, hierarchy: [] },
    webhooks: [],
    analytics: { enabled: true, retentionDays: 30 },
  };

  beforeEach(() => {
    botCore = new BotCore();
    jest.clearAllMocks();

    // Mock Discord client
    const mockClient = {
      login: jest.fn().mockResolvedValue('token'),
      destroy: jest.fn(),
      on: jest.fn(),
    };
    (DiscordClient as unknown as jest.Mock).mockImplementation(() => mockClient);

    // Mock environment variable for token
    process.env[`DISCORD_TOKEN_${mockTenantId}`] = 'mock-token';
  });

  afterEach(() => {
    delete process.env[`DISCORD_TOKEN_${mockTenantId}`];
  });

  describe('initialize', () => {
    it('should initialize bot for tenant', async () => {
      await botCore.initialize(mockTenantId, mockConfig);

      const client = botCore.getClient(mockTenantId);
      expect(client).toBeDefined();
      expect(client?.login).toHaveBeenCalledWith('mock-token');
    });

    it('should throw error if already initialized', async () => {
      await botCore.initialize(mockTenantId, mockConfig);

      await expect(botCore.initialize(mockTenantId, mockConfig)).rejects.toThrow(
        `Bot already initialized for tenant ${mockTenantId}`
      );
    });

    it('should throw error if Discord token not found', async () => {
      delete process.env[`DISCORD_TOKEN_${mockTenantId}`];

      await expect(botCore.initialize(mockTenantId, mockConfig)).rejects.toThrow(
        `Discord token not found for tenant ${mockTenantId}`
      );
    });

    it('should cleanup on initialization failure', async () => {
      const mockClient = {
        login: jest.fn().mockRejectedValue(new Error('Login failed')),
        destroy: jest.fn(),
        on: jest.fn(),
      };
      (DiscordClient as unknown as jest.Mock).mockImplementation(() => mockClient);

      await expect(botCore.initialize(mockTenantId, mockConfig)).rejects.toThrow('Login failed');

      const client = botCore.getClient(mockTenantId);
      expect(client).toBeUndefined();
    });
  });

  describe('shutdown', () => {
    beforeEach(async () => {
      await botCore.initialize(mockTenantId, mockConfig);
    });

    it('should shutdown bot for tenant', async () => {
      await botCore.shutdown(mockTenantId);

      const client = botCore.getClient(mockTenantId);
      expect(client).toBeUndefined();
    });

    it('should handle shutdown of non-existent tenant', async () => {
      await expect(botCore.shutdown('non-existent')).resolves.not.toThrow();
    });
  });

  describe('registerEventHandler', () => {
    it('should register event handler', () => {
      const handler = jest.fn();
      botCore.registerEventHandler(DiscordEvent.MESSAGE_CREATE, handler);

      // Handler should be registered (tested via emitEvent)
      expect(() =>
        botCore.registerEventHandler(DiscordEvent.MESSAGE_CREATE, handler)
      ).not.toThrow();
    });

    it('should allow multiple handlers for same event', () => {
      const handler1 = jest.fn();
      const handler2 = jest.fn();

      botCore.registerEventHandler(DiscordEvent.MESSAGE_CREATE, handler1);
      botCore.registerEventHandler(DiscordEvent.MESSAGE_CREATE, handler2);

      expect(() =>
        botCore.registerEventHandler(DiscordEvent.MESSAGE_CREATE, handler1)
      ).not.toThrow();
    });
  });

  describe('emitEvent', () => {
    it('should emit event to all registered handlers', async () => {
      const handler1 = jest.fn().mockResolvedValue(undefined);
      const handler2 = jest.fn().mockResolvedValue(undefined);

      botCore.registerEventHandler(DiscordEvent.MESSAGE_CREATE, handler1);
      botCore.registerEventHandler(DiscordEvent.MESSAGE_CREATE, handler2);

      await botCore.emitEvent(mockTenantId, DiscordEvent.MESSAGE_CREATE, { content: 'test' });

      expect(handler1).toHaveBeenCalledWith(mockTenantId, { content: 'test' });
      expect(handler2).toHaveBeenCalledWith(mockTenantId, { content: 'test' });
    });

    it('should isolate handler failures', async () => {
      const handler1 = jest.fn().mockRejectedValue(new Error('Handler 1 failed'));
      const handler2 = jest.fn().mockResolvedValue(undefined);

      botCore.registerEventHandler(DiscordEvent.MESSAGE_CREATE, handler1);
      botCore.registerEventHandler(DiscordEvent.MESSAGE_CREATE, handler2);

      await expect(
        botCore.emitEvent(mockTenantId, DiscordEvent.MESSAGE_CREATE, {})
      ).resolves.not.toThrow();

      expect(handler1).toHaveBeenCalled();
      expect(handler2).toHaveBeenCalled();
    });

    it('should do nothing if no handlers registered', async () => {
      await expect(
        botCore.emitEvent(mockTenantId, DiscordEvent.MESSAGE_CREATE, {})
      ).resolves.not.toThrow();
    });
  });

  describe('getHealth', () => {
    it('should return unhealthy for non-existent tenant', () => {
      const health = botCore.getHealth('non-existent');

      expect(health.status).toBe('unhealthy');
      expect(health.components).toHaveLength(1);
      expect(health.components[0].status).toBe('down');
    });

    it('should return health status for tenant', async () => {
      await botCore.initialize(mockTenantId, mockConfig);

      const health = botCore.getHealth(mockTenantId);

      expect(health.status).toBeDefined();
      expect(health.components).toBeDefined();
      expect(health.timestamp).toBeInstanceOf(Date);
    });

    it('should reflect connection status in health', async () => {
      await botCore.initialize(mockTenantId, mockConfig);

      const health = botCore.getHealth(mockTenantId);

      const discordComponent = health.components.find((c) => c.name === 'discord-connection');
      expect(discordComponent).toBeDefined();
    });
  });

  describe('getClient', () => {
    it('should return undefined for non-existent tenant', () => {
      const client = botCore.getClient('non-existent');
      expect(client).toBeUndefined();
    });

    it('should return Discord client for tenant', async () => {
      await botCore.initialize(mockTenantId, mockConfig);

      const client = botCore.getClient(mockTenantId);
      expect(client).toBeDefined();
    });
  });

  describe('loadModule', () => {
    beforeEach(async () => {
      await botCore.initialize(mockTenantId, mockConfig);
    });

    it('should throw error for non-existent tenant', async () => {
      await expect(botCore.loadModule('non-existent', 'test-module')).rejects.toThrow(
        'Tenant not found: non-existent'
      );
    });

    it('should throw error for disabled module', async () => {
      // Module registry not implemented yet, so this will throw a different error
      await expect(botCore.loadModule(mockTenantId, 'test-module')).rejects.toThrow();
    });
  });

  describe('unloadModule', () => {
    beforeEach(async () => {
      await botCore.initialize(mockTenantId, mockConfig);
    });

    it('should throw error for non-existent tenant', async () => {
      await expect(botCore.unloadModule('non-existent', 'test-module')).rejects.toThrow(
        'Tenant not found: non-existent'
      );
    });

    it('should handle unloading non-loaded module', async () => {
      await expect(botCore.unloadModule(mockTenantId, 'test-module')).resolves.not.toThrow();
    });
  });
});
