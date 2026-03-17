import {
  IAPIUsageTracker,
  APICall,
  UsagePeriod,
  APIUsage,
  APILimits,
  ServiceLimit,
  LimitStatus,
  ServiceLimitStatus,
} from './interfaces/IAPIUsageTracker';
import db from '../database/client';
import redis from '../database/redis';
import logger from '../utils/logger';
import analyticsEngine from '../analytics/AnalyticsEngine';

/**
 * APIUsageTracker Implementation
 *
 * Tracks API usage across external services with:
 * - Real-time call tracking with Redis
 * - Historical data in PostgreSQL
 * - Configurable limits per tenant and service
 * - Automatic alerting when approaching limits
 * - Integration with AnalyticsEngine for reporting
 */
export class APIUsageTracker implements IAPIUsageTracker {
  private readonly REDIS_PREFIX = 'api_usage';
  private readonly ALERT_COOLDOWN_MINUTES = 60; // Don't spam alerts

  /**
   * Record an API call
   */
  async recordAPICall(tenantId: string, apiCall: APICall): Promise<void> {
    try {
      const timestamp = new Date();

      // Store in PostgreSQL for historical analysis
      await db.query(
        `INSERT INTO api_calls 
         (tenant_id, service, endpoint, method, status_code, response_time, tokens_used, cost, metadata, timestamp)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
        [
          tenantId,
          apiCall.service,
          apiCall.endpoint,
          apiCall.method,
          apiCall.statusCode,
          apiCall.responseTime,
          apiCall.tokensUsed || 0,
          apiCall.cost || 0,
          JSON.stringify(apiCall.metadata || {}),
          timestamp,
        ]
      );

      // Update Redis counters for real-time tracking
      await this.updateRedisCounters(tenantId, apiCall, timestamp);

      // Record metric in analytics
      await analyticsEngine.recordMetric(tenantId, {
        type: 'api_call',
        value: 1,
        dimensions: {
          service: apiCall.service,
          endpoint: apiCall.endpoint,
          method: apiCall.method,
          statusCode: String(apiCall.statusCode || 0),
        },
        timestamp,
      });

      // Check limits and alert if necessary
      await this.checkAndAlert(tenantId, apiCall.service);

      logger.debug('API call recorded', {
        tenantId,
        service: apiCall.service,
        endpoint: apiCall.endpoint,
      });
    } catch (error) {
      logger.error('Failed to record API call', { tenantId, apiCall, error });
      // Don't throw - we don't want tracking failures to break the application
    }
  }

  /**
   * Get usage statistics for a tenant
   */
  async getUsage(tenantId: string, period: UsagePeriod): Promise<APIUsage> {
    try {
      const { startDate, endDate } = this.calculatePeriodDates(period);

      const result = await db.query<{
        service: string;
        total_calls: string;
        successful_calls: string;
        failed_calls: string;
        total_tokens: string;
        total_cost: string;
        avg_response_time: string;
      }>(
        `SELECT 
          'all' as service,
          COUNT(*) as total_calls,
          COUNT(*) FILTER (WHERE status_code >= 200 AND status_code < 300) as successful_calls,
          COUNT(*) FILTER (WHERE status_code >= 400 OR status_code IS NULL) as failed_calls,
          COALESCE(SUM(tokens_used), 0) as total_tokens,
          COALESCE(SUM(cost), 0) as total_cost,
          COALESCE(AVG(response_time), 0) as avg_response_time
         FROM api_calls
         WHERE tenant_id = $1 
         AND timestamp BETWEEN $2 AND $3`,
        [tenantId, startDate, endDate]
      );

      const row = result[0] || {
        service: 'all',
        total_calls: '0',
        successful_calls: '0',
        failed_calls: '0',
        total_tokens: '0',
        total_cost: '0',
        avg_response_time: '0',
      };

      return {
        tenantId,
        service: 'all',
        period,
        totalCalls: Number(row.total_calls),
        successfulCalls: Number(row.successful_calls),
        failedCalls: Number(row.failed_calls),
        totalTokens: Number(row.total_tokens),
        totalCost: Number(row.total_cost),
        averageResponseTime: Number(row.avg_response_time),
        startDate,
        endDate,
      };
    } catch (error) {
      logger.error('Failed to get usage', { tenantId, period, error });
      throw error;
    }
  }

  /**
   * Get usage by API service
   */
  async getUsageByService(
    tenantId: string,
    service: string,
    period: UsagePeriod
  ): Promise<APIUsage> {
    try {
      const { startDate, endDate } = this.calculatePeriodDates(period);

      const result = await db.query<{
        total_calls: string;
        successful_calls: string;
        failed_calls: string;
        total_tokens: string;
        total_cost: string;
        avg_response_time: string;
      }>(
        `SELECT 
          COUNT(*) as total_calls,
          COUNT(*) FILTER (WHERE status_code >= 200 AND status_code < 300) as successful_calls,
          COUNT(*) FILTER (WHERE status_code >= 400 OR status_code IS NULL) as failed_calls,
          COALESCE(SUM(tokens_used), 0) as total_tokens,
          COALESCE(SUM(cost), 0) as total_cost,
          COALESCE(AVG(response_time), 0) as avg_response_time
         FROM api_calls
         WHERE tenant_id = $1 
         AND service = $2
         AND timestamp BETWEEN $3 AND $4`,
        [tenantId, service, startDate, endDate]
      );

      const row = result[0] || {
        total_calls: '0',
        successful_calls: '0',
        failed_calls: '0',
        total_tokens: '0',
        total_cost: '0',
        avg_response_time: '0',
      };

      return {
        tenantId,
        service,
        period,
        totalCalls: Number(row.total_calls),
        successfulCalls: Number(row.successful_calls),
        failedCalls: Number(row.failed_calls),
        totalTokens: Number(row.total_tokens),
        totalCost: Number(row.total_cost),
        averageResponseTime: Number(row.avg_response_time),
        startDate,
        endDate,
      };
    } catch (error) {
      logger.error('Failed to get usage by service', { tenantId, service, period, error });
      throw error;
    }
  }

  /**
   * Check if tenant is approaching limits
   */
  async checkLimits(tenantId: string): Promise<LimitStatus> {
    try {
      const limits = await this.getLimits(tenantId);
      const services: ServiceLimitStatus[] = [];
      let overallStatus: 'ok' | 'warning' | 'critical' = 'ok';

      for (const serviceLimit of limits.limits) {
        const status = await this.checkServiceLimit(tenantId, serviceLimit);
        services.push(status);

        // Update overall status
        if (status.status === 'critical' || status.status === 'exceeded') {
          overallStatus = 'critical';
        } else if (status.status === 'warning' && overallStatus === 'ok') {
          overallStatus = 'warning';
        }
      }

      return {
        tenantId,
        services,
        overallStatus,
      };
    } catch (error) {
      logger.error('Failed to check limits', { tenantId, error });
      throw error;
    }
  }

  /**
   * Set usage limits for a tenant
   */
  async setLimits(tenantId: string, limits: APILimits): Promise<void> {
    try {
      // Delete existing limits
      await db.query(`DELETE FROM api_limits WHERE tenant_id = $1`, [tenantId]);

      // Insert new limits
      for (const serviceLimit of limits.limits) {
        await db.query(
          `INSERT INTO api_limits 
           (tenant_id, service, max_calls_per_hour, max_calls_per_day, max_calls_per_month,
            max_tokens_per_day, max_tokens_per_month, max_cost_per_day, max_cost_per_month, alert_threshold)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
          [
            tenantId,
            serviceLimit.service,
            serviceLimit.maxCallsPerHour,
            serviceLimit.maxCallsPerDay,
            serviceLimit.maxCallsPerMonth,
            serviceLimit.maxTokensPerDay,
            serviceLimit.maxTokensPerMonth,
            serviceLimit.maxCostPerDay,
            serviceLimit.maxCostPerMonth,
            serviceLimit.alertThreshold,
          ]
        );
      }

      logger.info('API limits updated', { tenantId, limitsCount: limits.limits.length });
    } catch (error) {
      logger.error('Failed to set limits', { tenantId, limits, error });
      throw error;
    }
  }

  /**
   * Get current limits for a tenant
   */
  async getLimits(tenantId: string): Promise<APILimits> {
    try {
      const result = await db.query<{
        service: string;
        max_calls_per_hour: number | null;
        max_calls_per_day: number | null;
        max_calls_per_month: number | null;
        max_tokens_per_day: number | null;
        max_tokens_per_month: number | null;
        max_cost_per_day: number | null;
        max_cost_per_month: number | null;
        alert_threshold: number;
      }>(
        `SELECT service, max_calls_per_hour, max_calls_per_day, max_calls_per_month,
                max_tokens_per_day, max_tokens_per_month, max_cost_per_day, max_cost_per_month,
                alert_threshold
         FROM api_limits
         WHERE tenant_id = $1`,
        [tenantId]
      );

      const limits: ServiceLimit[] = result.map((row) => ({
        service: row.service,
        maxCallsPerHour: row.max_calls_per_hour ?? undefined,
        maxCallsPerDay: row.max_calls_per_day ?? undefined,
        maxCallsPerMonth: row.max_calls_per_month ?? undefined,
        maxTokensPerDay: row.max_tokens_per_day ?? undefined,
        maxTokensPerMonth: row.max_tokens_per_month ?? undefined,
        maxCostPerDay: row.max_cost_per_day ?? undefined,
        maxCostPerMonth: row.max_cost_per_month ?? undefined,
        alertThreshold: row.alert_threshold,
      }));

      return {
        tenantId,
        limits,
      };
    } catch (error) {
      logger.error('Failed to get limits', { tenantId, error });
      throw error;
    }
  }

  /**
   * Reset usage counters
   */
  async resetUsage(tenantId: string, service?: string): Promise<void> {
    try {
      const pattern = service
        ? `${this.REDIS_PREFIX}:${tenantId}:${service}:*`
        : `${this.REDIS_PREFIX}:${tenantId}:*`;

      const matchedKeys = await redis.keys(pattern);

      if (matchedKeys.length > 0) {
        await redis.del(matchedKeys);
      }

      logger.info('Usage counters reset', { tenantId, service, keysDeleted: matchedKeys.length });
    } catch (error) {
      logger.error('Failed to reset usage', { tenantId, service, error });
      throw error;
    }
  }

  /**
   * Update Redis counters for real-time tracking
   */
  private async updateRedisCounters(
    tenantId: string,
    apiCall: APICall,
    timestamp: Date
  ): Promise<void> {
    const hour = this.getHourKey(timestamp);
    const day = this.getDayKey(timestamp);
    const month = this.getMonthKey(timestamp);

    const service = apiCall.service;

    // Increment call counters
    await redis.incr(`${this.REDIS_PREFIX}:${tenantId}:${service}:calls:hour:${hour}`);
    await redis.incr(`${this.REDIS_PREFIX}:${tenantId}:${service}:calls:day:${day}`);
    await redis.incr(`${this.REDIS_PREFIX}:${tenantId}:${service}:calls:month:${month}`);

    // Set expiry (keep hourly for 2 hours, daily for 2 days, monthly for 2 months)
    await redis.expire(`${this.REDIS_PREFIX}:${tenantId}:${service}:calls:hour:${hour}`, 7200);
    await redis.expire(`${this.REDIS_PREFIX}:${tenantId}:${service}:calls:day:${day}`, 172800);
    await redis.expire(`${this.REDIS_PREFIX}:${tenantId}:${service}:calls:month:${month}`, 5184000);

    // Increment token counters if applicable
    if (apiCall.tokensUsed) {
      await redis.incrBy(
        `${this.REDIS_PREFIX}:${tenantId}:${service}:tokens:day:${day}`,
        apiCall.tokensUsed
      );
      await redis.incrBy(
        `${this.REDIS_PREFIX}:${tenantId}:${service}:tokens:month:${month}`,
        apiCall.tokensUsed
      );
      await redis.expire(`${this.REDIS_PREFIX}:${tenantId}:${service}:tokens:day:${day}`, 172800);
      await redis.expire(
        `${this.REDIS_PREFIX}:${tenantId}:${service}:tokens:month:${month}`,
        5184000
      );
    }

    // Increment cost counters if applicable
    if (apiCall.cost) {
      const costCents = Math.round(apiCall.cost * 100); // Store as cents to avoid floating point issues
      await redis.incrBy(`${this.REDIS_PREFIX}:${tenantId}:${service}:cost:day:${day}`, costCents);
      await redis.incrBy(
        `${this.REDIS_PREFIX}:${tenantId}:${service}:cost:month:${month}`,
        costCents
      );
      await redis.expire(`${this.REDIS_PREFIX}:${tenantId}:${service}:cost:day:${day}`, 172800);
      await redis.expire(
        `${this.REDIS_PREFIX}:${tenantId}:${service}:cost:month:${month}`,
        5184000
      );
    }
  }

  /**
   * Check service limit and return status
   */
  private async checkServiceLimit(
    tenantId: string,
    serviceLimit: ServiceLimit
  ): Promise<ServiceLimitStatus> {
    const now = new Date();
    const hour = this.getHourKey(now);
    const day = this.getDayKey(now);
    const month = this.getMonthKey(now);

    const service = serviceLimit.service;

    // Get current usage from Redis
    const [
      callsPerHour,
      callsPerDay,
      callsPerMonth,
      tokensPerDay,
      tokensPerMonth,
      costPerDay,
      costPerMonth,
    ] = await Promise.all([
      redis.get(`${this.REDIS_PREFIX}:${tenantId}:${service}:calls:hour:${hour}`),
      redis.get(`${this.REDIS_PREFIX}:${tenantId}:${service}:calls:day:${day}`),
      redis.get(`${this.REDIS_PREFIX}:${tenantId}:${service}:calls:month:${month}`),
      redis.get(`${this.REDIS_PREFIX}:${tenantId}:${service}:tokens:day:${day}`),
      redis.get(`${this.REDIS_PREFIX}:${tenantId}:${service}:tokens:month:${month}`),
      redis.get(`${this.REDIS_PREFIX}:${tenantId}:${service}:cost:day:${day}`),
      redis.get(`${this.REDIS_PREFIX}:${tenantId}:${service}:cost:month:${month}`),
    ]);

    const currentUsage = {
      callsPerHour: Number(callsPerHour) || 0,
      callsPerDay: Number(callsPerDay) || 0,
      callsPerMonth: Number(callsPerMonth) || 0,
      tokensPerDay: Number(tokensPerDay) || 0,
      tokensPerMonth: Number(tokensPerMonth) || 0,
      costPerDay: (Number(costPerDay) || 0) / 100, // Convert back from cents
      costPerMonth: (Number(costPerMonth) || 0) / 100,
    };

    // Calculate percentages
    const percentages: ServiceLimitStatus['percentages'] = {};
    const alerts: string[] = [];
    let status: ServiceLimitStatus['status'] = 'ok';

    // Helper to upgrade status without downgrading from 'exceeded'
    const upgradeStatus = (newStatus: ServiceLimitStatus['status']): void => {
      if (status !== 'exceeded') status = newStatus;
    };

    if (serviceLimit.maxCallsPerHour) {
      const pct = (currentUsage.callsPerHour / serviceLimit.maxCallsPerHour) * 100;
      percentages.callsPerHour = pct;
      if (pct >= 100) {
        status = 'exceeded';
        alerts.push(
          `Hourly call limit exceeded: ${currentUsage.callsPerHour}/${serviceLimit.maxCallsPerHour}`
        );
      } else if (pct >= serviceLimit.alertThreshold) {
        upgradeStatus(pct >= 95 ? 'critical' : 'warning');
        alerts.push(
          `Approaching hourly call limit: ${currentUsage.callsPerHour}/${serviceLimit.maxCallsPerHour} (${pct.toFixed(1)}%)`
        );
      }
    }

    if (serviceLimit.maxCallsPerDay) {
      const pct = (currentUsage.callsPerDay / serviceLimit.maxCallsPerDay) * 100;
      percentages.callsPerDay = pct;
      if (pct >= 100) {
        status = 'exceeded';
        alerts.push(
          `Daily call limit exceeded: ${currentUsage.callsPerDay}/${serviceLimit.maxCallsPerDay}`
        );
      } else if (pct >= serviceLimit.alertThreshold) {
        upgradeStatus(pct >= 95 ? 'critical' : 'warning');
        alerts.push(
          `Approaching daily call limit: ${currentUsage.callsPerDay}/${serviceLimit.maxCallsPerDay} (${pct.toFixed(1)}%)`
        );
      }
    }

    if (serviceLimit.maxCallsPerMonth) {
      const pct = (currentUsage.callsPerMonth / serviceLimit.maxCallsPerMonth) * 100;
      percentages.callsPerMonth = pct;
      if (pct >= 100) {
        status = 'exceeded';
        alerts.push(
          `Monthly call limit exceeded: ${currentUsage.callsPerMonth}/${serviceLimit.maxCallsPerMonth}`
        );
      } else if (pct >= serviceLimit.alertThreshold) {
        upgradeStatus(pct >= 95 ? 'critical' : 'warning');
        alerts.push(
          `Approaching monthly call limit: ${currentUsage.callsPerMonth}/${serviceLimit.maxCallsPerMonth} (${pct.toFixed(1)}%)`
        );
      }
    }

    if (serviceLimit.maxTokensPerDay) {
      const pct = (currentUsage.tokensPerDay / serviceLimit.maxTokensPerDay) * 100;
      percentages.tokensPerDay = pct;
      if (pct >= 100) {
        status = 'exceeded';
        alerts.push(
          `Daily token limit exceeded: ${currentUsage.tokensPerDay}/${serviceLimit.maxTokensPerDay}`
        );
      } else if (pct >= serviceLimit.alertThreshold) {
        upgradeStatus(pct >= 95 ? 'critical' : 'warning');
        alerts.push(
          `Approaching daily token limit: ${currentUsage.tokensPerDay}/${serviceLimit.maxTokensPerDay} (${pct.toFixed(1)}%)`
        );
      }
    }

    if (serviceLimit.maxTokensPerMonth) {
      const pct = (currentUsage.tokensPerMonth / serviceLimit.maxTokensPerMonth) * 100;
      percentages.tokensPerMonth = pct;
      if (pct >= 100) {
        status = 'exceeded';
        alerts.push(
          `Monthly token limit exceeded: ${currentUsage.tokensPerMonth}/${serviceLimit.maxTokensPerMonth}`
        );
      } else if (pct >= serviceLimit.alertThreshold) {
        upgradeStatus(pct >= 95 ? 'critical' : 'warning');
        alerts.push(
          `Approaching monthly token limit: ${currentUsage.tokensPerMonth}/${serviceLimit.maxTokensPerMonth} (${pct.toFixed(1)}%)`
        );
      }
    }

    if (serviceLimit.maxCostPerDay) {
      const pct = (currentUsage.costPerDay / serviceLimit.maxCostPerDay) * 100;
      percentages.costPerDay = pct;
      if (pct >= 100) {
        status = 'exceeded';
        alerts.push(
          `Daily cost limit exceeded: $${currentUsage.costPerDay.toFixed(2)}/$${serviceLimit.maxCostPerDay.toFixed(2)}`
        );
      } else if (pct >= serviceLimit.alertThreshold) {
        upgradeStatus(pct >= 95 ? 'critical' : 'warning');
        alerts.push(
          `Approaching daily cost limit: $${currentUsage.costPerDay.toFixed(2)}/$${serviceLimit.maxCostPerDay.toFixed(2)} (${pct.toFixed(1)}%)`
        );
      }
    }

    if (serviceLimit.maxCostPerMonth) {
      const pct = (currentUsage.costPerMonth / serviceLimit.maxCostPerMonth) * 100;
      percentages.costPerMonth = pct;
      if (pct >= 100) {
        status = 'exceeded';
        alerts.push(
          `Monthly cost limit exceeded: $${currentUsage.costPerMonth.toFixed(2)}/$${serviceLimit.maxCostPerMonth.toFixed(2)}`
        );
      } else if (pct >= serviceLimit.alertThreshold) {
        upgradeStatus(pct >= 95 ? 'critical' : 'warning');
        alerts.push(
          `Approaching monthly cost limit: $${currentUsage.costPerMonth.toFixed(2)}/$${serviceLimit.maxCostPerMonth.toFixed(2)} (${pct.toFixed(1)}%)`
        );
      }
    }

    return {
      service,
      status,
      currentUsage,
      limits: serviceLimit,
      percentages,
      alerts,
    };
  }

  /**
   * Check limits and send alerts if necessary
   */
  private async checkAndAlert(tenantId: string, service: string): Promise<void> {
    try {
      // Check if we've sent an alert recently (cooldown)
      const alertKey = `${this.REDIS_PREFIX}:alert:${tenantId}:${service}`;
      const recentAlert = await redis.get(alertKey);

      if (recentAlert) {
        return; // Don't spam alerts
      }

      const limits = await this.getLimits(tenantId);
      const serviceLimit = limits.limits.find((l) => l.service === service);

      if (!serviceLimit) {
        return; // No limits configured for this service
      }

      const status = await this.checkServiceLimit(tenantId, serviceLimit);

      if (
        status.status === 'warning' ||
        status.status === 'critical' ||
        status.status === 'exceeded'
      ) {
        // Log alerts
        for (const alert of status.alerts) {
          logger.warn('API usage alert', {
            tenantId,
            service,
            status: status.status,
            alert,
          });
        }

        // Set cooldown
        await redis.set(alertKey, '1', this.ALERT_COOLDOWN_MINUTES * 60);

        // In a real implementation, you would also:
        // - Send notification to tenant admins
        // - Trigger webhook
        // - Update dashboard
      }
    } catch (error) {
      logger.error('Failed to check and alert', { tenantId, service, error });
      // Don't throw - alerting failures shouldn't break the application
    }
  }

  /**
   * Calculate period dates
   */
  private calculatePeriodDates(period: UsagePeriod): { startDate: Date; endDate: Date } {
    const endDate = new Date();
    const startDate = new Date();

    switch (period) {
      case 'hourly':
        startDate.setHours(endDate.getHours() - 1);
        break;
      case 'daily':
        startDate.setDate(endDate.getDate() - 1);
        break;
      case 'weekly':
        startDate.setDate(endDate.getDate() - 7);
        break;
      case 'monthly':
        startDate.setMonth(endDate.getMonth() - 1);
        break;
    }

    return { startDate, endDate };
  }

  /**
   * Get hour key for Redis
   */
  private getHourKey(date: Date): string {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}-${String(date.getHours()).padStart(2, '0')}`;
  }

  /**
   * Get day key for Redis
   */
  private getDayKey(date: Date): string {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  }

  /**
   * Get month key for Redis
   */
  private getMonthKey(date: Date): string {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
  }
}

export default new APIUsageTracker();
