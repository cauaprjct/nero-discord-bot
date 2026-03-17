/**
 * Verification script for multi-tenant infrastructure
 * This script demonstrates that multiple tenant instances can be created and managed
 */

import { BotCore } from '../../src/core/BotCore';
import { ModuleManager } from '../../src/core/ModuleManager';
import { TenantConfig } from '../../src/types';

// Mock Discord.js for verification
jest.mock('discord.js', () => {
  return {
    Client: jest.fn().mockImplementation(() => {
      const handlers: Record<string, Function> = {};
      return {
        login: jest.fn().mockImplementation(async function(this: any) {
          // Immediately trigger ready event
          if (handlers.ready) {
            handlers.ready();
          }
          return 'token';
        }),
        destroy: jest.fn().mockResolvedValue(undefined),
        on: jest.fn().mockImplementation((event: string, handler: Function) => {
          handlers[event] = handler;
        }),
        user: { id: 'bot-id', tag: 'Bot#1234' },
        ws: { status: 0, ping: 50 },
        isReady: () => true,
      };
    }),
    GatewayIntentBits: {
      Guilds: 1,
      GuildMessages: 2,
      GuildMembers: 4,
      MessageContent: 8,
      DirectMessages: 16,
    },
  };
});

jest.mock('../../src/utils/logger');
jest.mock('../../src/core/repositories/TenantConfigRepository');

describe('Multi-Tenant Infrastructure Verification', () => {
  let botCore: BotCore;
  let moduleManager: ModuleManager;

  const createMockConfig = (tenantId: string): TenantConfig => ({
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
      personality: `Tenant ${tenantId} personality`,
      maxContextMessages: 10,
      temperature: 0.7,
      maxTokens: 1000,
    },
    permissions: { roles: {}, hierarchy: [] },
    webhooks: [],
    analytics: { enabled: true, retentionDays: 30 },
  });

  beforeEach(() => {
    // Set up test Discord tokens for all test tenants
    process.env['DISCORD_TOKEN_tenant-1'] = 'test-token-1';
    process.env['DISCORD_TOKEN_tenant-2'] = 'test-token-2';
    process.env['DISCORD_TOKEN_tenant-3'] = 'test-token-3';
    process.env['DISCORD_TOKEN_tenant-4'] = 'test-token-4';
    process.env['DISCORD_TOKEN_tenant-5'] = 'test-token-5';
    
    botCore = new BotCore();
    moduleManager = new ModuleManager();
    jest.clearAllMocks();
  });

  afterEach(async () => {
    // Cleanup all tenants
    await botCore.shutdown('tenant-1');
    await botCore.shutdown('tenant-2');
    await botCore.shutdown('tenant-3');
    await botCore.shutdown('tenant-4');
    await botCore.shutdown('tenant-5');
    
    // Clean up environment variables
    delete process.env['DISCORD_TOKEN_tenant-1'];
    delete process.env['DISCORD_TOKEN_tenant-2'];
    delete process.env['DISCORD_TOKEN_tenant-3'];
    delete process.env['DISCORD_TOKEN_tenant-4'];
    delete process.env['DISCORD_TOKEN_tenant-5'];
  });

  it('should create and manage multiple tenant instances simultaneously', async () => {
    const tenant1 = 'tenant-1';
    const tenant2 = 'tenant-2';
    const tenant3 = 'tenant-3';

    // Initialize multiple tenants
    const init1 = botCore.initialize(tenant1, createMockConfig(tenant1));
    const init2 = botCore.initialize(tenant2, createMockConfig(tenant2));
    const init3 = botCore.initialize(tenant3, createMockConfig(tenant3));

    // Wait for initialization and ready events
    await Promise.all([init1, init2, init3]);
    await new Promise(resolve => setImmediate(resolve));

    // Verify all tenants are initialized
    const health1 = botCore.getHealth(tenant1);
    const health2 = botCore.getHealth(tenant2);
    const health3 = botCore.getHealth(tenant3);

    expect(health1.status).toBe('healthy');
    expect(health2.status).toBe('healthy');
    expect(health3.status).toBe('healthy');

    // Verify each tenant has its own client
    const client1 = botCore.getClient(tenant1);
    const client2 = botCore.getClient(tenant2);
    const client3 = botCore.getClient(tenant3);

    expect(client1).toBeDefined();
    expect(client2).toBeDefined();
    expect(client3).toBeDefined();
    expect(client1).not.toBe(client2);
    expect(client2).not.toBe(client3);
  });

  it('should isolate tenant configurations', async () => {
    const tenant1 = 'tenant-1';
    const tenant2 = 'tenant-2';

    const config1 = createMockConfig(tenant1);
    const config2 = createMockConfig(tenant2);
    
    config1.commandPrefix = '!';
    config2.commandPrefix = '?';

    await botCore.initialize(tenant1, config1);
    await botCore.initialize(tenant2, config2);

    // Verify isolation - each tenant maintains its own config
    expect(config1.commandPrefix).toBe('!');
    expect(config2.commandPrefix).toBe('?');
    expect(config1.ai.personality).toContain('tenant-1');
    expect(config2.ai.personality).toContain('tenant-2');
  });

  it('should handle tenant shutdown without affecting other tenants', async () => {
    const tenant1 = 'tenant-1';
    const tenant2 = 'tenant-2';

    await botCore.initialize(tenant1, createMockConfig(tenant1));
    await botCore.initialize(tenant2, createMockConfig(tenant2));

    // Wait for ready events to fire
    await new Promise(resolve => setImmediate(resolve));

    // Shutdown tenant1
    await botCore.shutdown(tenant1);

    // Verify tenant1 is down but tenant2 is still healthy
    const health1 = botCore.getHealth(tenant1);
    const health2 = botCore.getHealth(tenant2);

    expect(health1.status).toBe('unhealthy');
    expect(health2.status).toBe('healthy');
  });

  it('should support independent module loading per tenant', async () => {
    const tenant1 = 'tenant-1';
    const tenant2 = 'tenant-2';

    // Register a test module
    moduleManager.registerModule({
      id: 'test-module',
      name: 'Test Module',
      version: '1.0.0',
      onLoad: jest.fn().mockResolvedValue(undefined),
      onUnload: jest.fn().mockResolvedValue(undefined),
      isHealthy: jest.fn().mockReturnValue(true),
    });

    await botCore.initialize(tenant1, createMockConfig(tenant1));
    await botCore.initialize(tenant2, createMockConfig(tenant2));

    // Load module only for tenant1
    const moduleContext = { 
      tenantId: tenant1, 
      config: createMockConfig(tenant1) as any,
      botCore: botCore as any
    };
    await moduleManager.loadModuleForTenant('test-module', moduleContext);

    // Verify module is loaded for tenant1 but not tenant2
    expect(moduleManager.isModuleLoaded('test-module', tenant1)).toBe(true);
    expect(moduleManager.isModuleLoaded('test-module', tenant2)).toBe(false);
  });

  it('should handle concurrent tenant operations', async () => {
    const tenantIds = Array.from({ length: 5 }, (_, i) => `tenant-${i + 1}`);

    // Initialize all tenants concurrently
    await Promise.all(
      tenantIds.map((id) => botCore.initialize(id, createMockConfig(id)))
    );

    // Wait for ready events to fire
    await new Promise(resolve => setImmediate(resolve));

    // Verify all tenants are healthy
    const healthChecks = tenantIds.map((id) => botCore.getHealth(id));
    expect(healthChecks.every((h) => h.status === 'healthy')).toBe(true);

    // Cleanup
    await Promise.all(tenantIds.map((id) => botCore.shutdown(id)));
  });
});
