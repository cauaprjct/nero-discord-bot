import db from '../database/client';
import redis from '../database/redis';
import { HealthStatus, ComponentHealth } from '../types';
import logger from '../utils/logger';

export async function getHealthStatus(): Promise<HealthStatus> {
  const components: ComponentHealth[] = [];

  // Check database
  const dbStart = Date.now();
  const dbHealthy = await db.healthCheck();
  const dbLatency = Date.now() - dbStart;
  components.push({
    name: 'database',
    status: dbHealthy ? 'up' : 'down',
    latency: dbLatency,
    error: dbHealthy ? undefined : 'Database connection failed',
  });

  // Check Redis
  const redisStart = Date.now();
  const redisHealthy = await redis.healthCheck();
  const redisLatency = Date.now() - redisStart;
  components.push({
    name: 'redis',
    status: redisHealthy ? 'up' : 'down',
    latency: redisLatency,
    error: redisHealthy ? undefined : 'Redis connection failed',
  });

  // Determine overall status
  const allUp = components.every((c) => c.status === 'up');
  const anyDown = components.some((c) => c.status === 'down');

  let status: HealthStatus['status'];
  if (allUp) {
    status = 'healthy';
  } else if (anyDown) {
    status = 'unhealthy';
  } else {
    status = 'degraded';
  }

  const healthStatus: HealthStatus = {
    status,
    components,
    timestamp: new Date(),
  };

  if (status !== 'healthy') {
    logger.warn('Health check failed', { healthStatus });
  }

  return healthStatus;
}
