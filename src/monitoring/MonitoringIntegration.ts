import prometheusExporter from './PrometheusExporter';
import analyticsEngine from '../analytics/AnalyticsEngine';
import apiUsageTracker from '../usage/APIUsageTracker';
import auditLogger from '../audit/AuditLogger';
import logger from '../utils/logger';

/**
 * MonitoringIntegration
 *
 * Integrates Prometheus metrics with existing analytics, usage tracking, and audit logging
 */
export class MonitoringIntegration {
  /**
   * Initialize monitoring integration
   */
  async initialize(): Promise<void> {
    logger.info('Initializing monitoring integration');

    // Start periodic metric updates
    this.startPeriodicUpdates();

    logger.info('Monitoring integration initialized');
  }

  /**
   * Start periodic metric updates
   */
  private startPeriodicUpdates(): void {
    // Update gauges every 30 seconds
    setInterval(() => {
      this.updateGaugeMetrics().catch((error) => {
        logger.error('Failed to update gauge metrics', { error });
      });
    }, 30000);
  }

  /**
   * Update gauge metrics from analytics data
   */
  private async updateGaugeMetrics(): Promise<void> {
    try {
      // This would typically query all active tenants
      // For now, we'll skip the implementation as it requires tenant management
      logger.debug('Gauge metrics update skipped - requires tenant management');
    } catch (error) {
      logger.error('Failed to update gauge metrics', { error });
    }
  }

  /**
   * Record command execution with both Prometheus and Analytics
   */
  async recordCommand(
    tenantId: string,
    commandName: string,
    executionTime: number,
    status: 'success' | 'failure',
    error?: string
  ): Promise<void> {
    try {
      // Record in Prometheus
      prometheusExporter.recordCommand(tenantId, commandName, executionTime / 1000, status);

      if (status === 'failure' && error) {
        prometheusExporter.recordCommandError(tenantId, commandName, error);
      }

      // Record in Analytics Engine
      await analyticsEngine.recordMetric(tenantId, {
        type: 'command_executed',
        value: 1,
        dimensions: {
          commandName,
          status,
          executionTime: String(executionTime),
        },
        timestamp: new Date(),
      });
    } catch (error) {
      logger.error('Failed to record command metrics', { tenantId, commandName, error });
    }
  }

  /**
   * Record moderation action with both Prometheus and Analytics
   */
  async recordModerationAction(
    tenantId: string,
    actionType: string,
    channelId: string,
    violationType?: string,
    confidence?: number
  ): Promise<void> {
    try {
      // Record in Prometheus
      prometheusExporter.recordModerationAction(tenantId, actionType, channelId);

      if (violationType && confidence !== undefined) {
        prometheusExporter.recordViolationDetected(tenantId, violationType, confidence);
      }

      // Record in Analytics Engine
      await analyticsEngine.recordMetric(tenantId, {
        type: 'moderation_action',
        value: 1,
        dimensions: {
          actionType,
          channelId,
          violationType: violationType || 'unknown',
          confidence: confidence ? String(confidence) : 'unknown',
        },
        timestamp: new Date(),
      });
    } catch (error) {
      logger.error('Failed to record moderation metrics', { tenantId, actionType, error });
    }
  }

  /**
   * Record API call with Prometheus, Analytics, and Usage Tracker
   */
  async recordAPICall(
    tenantId: string,
    service: string,
    endpoint: string,
    method: string,
    statusCode: number,
    responseTime: number,
    tokensUsed?: number,
    cost?: number
  ): Promise<void> {
    try {
      // Record in Prometheus
      prometheusExporter.recordAPICall(tenantId, service, endpoint, responseTime / 1000, statusCode);

      if (tokensUsed) {
        prometheusExporter.recordAPITokens(tenantId, service, tokensUsed);
      }

      if (cost) {
        prometheusExporter.recordAPICost(tenantId, service, cost);
      }

      if (statusCode >= 400) {
        prometheusExporter.recordAPIError(tenantId, service, `http_${statusCode}`);
      }

      // Record in API Usage Tracker
      await apiUsageTracker.recordAPICall(tenantId, {
        service,
        endpoint,
        method,
        statusCode,
        responseTime,
        tokensUsed,
        cost,
      });

      // Record in Analytics Engine
      await analyticsEngine.recordMetric(tenantId, {
        type: 'api_call',
        value: 1,
        dimensions: {
          service,
          endpoint,
          method,
          statusCode: String(statusCode),
        },
        timestamp: new Date(),
      });
    } catch (error) {
      logger.error('Failed to record API call metrics', { tenantId, service, error });
    }
  }

  /**
   * Record message processing
   */
  async recordMessage(tenantId: string, channelId: string): Promise<void> {
    try {
      // Record in Prometheus
      prometheusExporter.recordMessage(tenantId, channelId);

      // Record in Analytics Engine
      await analyticsEngine.recordMetric(tenantId, {
        type: 'message_processed',
        value: 1,
        dimensions: {
          channelId,
        },
        timestamp: new Date(),
      });
    } catch (error) {
      logger.error('Failed to record message metrics', { tenantId, channelId, error });
    }
  }

  /**
   * Record user join
   */
  async recordUserJoin(tenantId: string, guildId: string): Promise<void> {
    try {
      // Record in Prometheus
      prometheusExporter.recordUserJoin(tenantId, guildId);

      // Record in Analytics Engine
      await analyticsEngine.recordMetric(tenantId, {
        type: 'user_joined',
        value: 1,
        dimensions: {
          guildId,
        },
        timestamp: new Date(),
      });
    } catch (error) {
      logger.error('Failed to record user join metrics', { tenantId, guildId, error });
    }
  }

  /**
   * Record user leave
   */
  async recordUserLeave(tenantId: string, guildId: string): Promise<void> {
    try {
      // Record in Prometheus
      prometheusExporter.recordUserLeave(tenantId, guildId);

      // Record in Analytics Engine
      await analyticsEngine.recordMetric(tenantId, {
        type: 'user_left',
        value: 1,
        dimensions: {
          guildId,
        },
        timestamp: new Date(),
      });
    } catch (error) {
      logger.error('Failed to record user leave metrics', { tenantId, guildId, error });
    }
  }

  /**
   * Record error
   */
  async recordError(tenantId: string, error: Error, context?: Record<string, unknown>): Promise<void> {
    try {
      // Record in Audit Logger
      await auditLogger.logError(tenantId, error, context);

      // Record in Analytics Engine
      await analyticsEngine.recordMetric(tenantId, {
        type: 'error_occurred',
        value: 1,
        dimensions: {
          errorName: error.name,
          errorMessage: error.message,
        },
        timestamp: new Date(),
      });
    } catch (logError) {
      logger.error('Failed to record error metrics', { tenantId, error, logError });
    }
  }

  /**
   * Update circuit breaker state
   */
  updateCircuitBreakerState(
    tenantId: string,
    service: string,
    state: 'closed' | 'half-open' | 'open'
  ): void {
    try {
      prometheusExporter.updateCircuitBreakerState(tenantId, service, state);
    } catch (error) {
      logger.error('Failed to update circuit breaker state', { tenantId, service, state, error });
    }
  }
}

export default new MonitoringIntegration();
