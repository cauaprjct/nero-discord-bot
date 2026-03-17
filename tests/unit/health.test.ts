import { getHealthStatus } from '../../src/health';
import db from '../../src/database/client';
import redis from '../../src/database/redis';

jest.mock('../../src/database/client');
jest.mock('../../src/database/redis');

describe('Health Check', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('should return healthy status when all components are up', async () => {
    (db.healthCheck as jest.Mock).mockResolvedValue(true);
    (redis.healthCheck as jest.Mock).mockResolvedValue(true);

    const health = await getHealthStatus();

    expect(health.status).toBe('healthy');
    expect(health.components).toHaveLength(2);
    expect(health.components[0].status).toBe('up');
    expect(health.components[1].status).toBe('up');
  });

  it('should return unhealthy status when database is down', async () => {
    (db.healthCheck as jest.Mock).mockResolvedValue(false);
    (redis.healthCheck as jest.Mock).mockResolvedValue(true);

    const health = await getHealthStatus();

    expect(health.status).toBe('unhealthy');
    expect(health.components[0].status).toBe('down');
    expect(health.components[0].error).toBeDefined();
  });

  it('should return unhealthy status when redis is down', async () => {
    (db.healthCheck as jest.Mock).mockResolvedValue(true);
    (redis.healthCheck as jest.Mock).mockResolvedValue(false);

    const health = await getHealthStatus();

    expect(health.status).toBe('unhealthy');
    expect(health.components[1].status).toBe('down');
  });

  it('should include latency measurements', async () => {
    (db.healthCheck as jest.Mock).mockResolvedValue(true);
    (redis.healthCheck as jest.Mock).mockResolvedValue(true);

    const health = await getHealthStatus();

    expect(health.components[0].latency).toBeGreaterThanOrEqual(0);
    expect(health.components[1].latency).toBeGreaterThanOrEqual(0);
  });

  it('should include timestamp', async () => {
    (db.healthCheck as jest.Mock).mockResolvedValue(true);
    (redis.healthCheck as jest.Mock).mockResolvedValue(true);

    const health = await getHealthStatus();

    expect(health.timestamp).toBeInstanceOf(Date);
  });
});
