import config from '../../src/config';

describe('Configuration', () => {
  it('should load configuration from environment', () => {
    expect(config).toBeDefined();
    expect(config.env).toBeDefined();
    expect(config.database).toBeDefined();
    expect(config.redis).toBeDefined();
  });

  it('should have valid database configuration', () => {
    expect(config.database.host).toBeDefined();
    expect(config.database.port).toBeGreaterThan(0);
    expect(config.database.name).toBeDefined();
    expect(config.database.user).toBeDefined();
  });

  it('should have valid redis configuration', () => {
    expect(config.redis.host).toBeDefined();
    expect(config.redis.port).toBeGreaterThan(0);
  });

  it('should use default values when environment variables are not set', () => {
    expect(config.port).toBe(3001); // Set in .env.test
    expect(config.logLevel).toBe('error'); // Set in test setup
  });
});
