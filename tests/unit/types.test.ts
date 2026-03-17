import type { Tenant, ModerationConfig } from '../../src/types';

describe('Type Definitions', () => {
  it('should create a valid Tenant object', () => {
    const tenant: Tenant = {
      id: '123e4567-e89b-12d3-a456-426614174000',
      name: 'Test Tenant',
      discordToken: 'test-token',
      status: 'active',
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    expect(tenant.id).toBeDefined();
    expect(tenant.name).toBe('Test Tenant');
    expect(tenant.status).toBe('active');
  });

  it('should create a valid ModerationConfig object', () => {
    const moderationConfig: ModerationConfig = {
      enabled: true,
      sensitivity: 'medium',
      autoActions: {
        spam: 'delete',
        toxicity: 'warn',
        nsfw: 'ban',
      },
      whitelist: ['test'],
      blacklist: ['bad'],
      monitoredChannels: ['channel1'],
    };

    expect(moderationConfig.enabled).toBe(true);
    expect(moderationConfig.sensitivity).toBe('medium');
    expect(moderationConfig.autoActions.spam).toBe('delete');
  });

  it('should enforce tenant status enum', () => {
    const validStatuses: Array<Tenant['status']> = ['active', 'suspended', 'inactive'];
    
    validStatuses.forEach((status) => {
      const tenant: Tenant = {
        id: '123',
        name: 'Test',
        discordToken: 'token',
        status,
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      expect(tenant.status).toBe(status);
    });
  });
});
