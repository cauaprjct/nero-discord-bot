import {
  IAnalyticsEngine,
  Metric,
  ReportPeriod,
  ReportType,
  Report,
  StatisticsQuery,
  Statistics,
  RealTimeMetrics,
  ReportData,
  ChartData,
} from './interfaces/IAnalyticsEngine';
import db from '../database/client';
import logger from '../utils/logger';
import { v4 as uuidv4 } from 'uuid';

/**
 * AnalyticsEngine Implementation
 *
 * Provides comprehensive analytics with support for:
 * - Metrics collection with dimensions
 * - Report generation (daily, weekly, monthly)
 * - Statistics calculation with aggregation
 * - Export to PDF and CSV formats
 * - Real-time metrics for dashboards
 * - Privacy-respecting data aggregation
 */
export class AnalyticsEngine implements IAnalyticsEngine {
  /**
   * Record a metric
   */
  async recordMetric(tenantId: string, metric: Metric): Promise<void> {
    try {
      const timestamp = metric.timestamp || new Date();

      await db.query(
        `INSERT INTO metrics (tenant_id, metric_type, value, dimensions, timestamp)
         VALUES ($1, $2, $3, $4, $5)`,
        [tenantId, metric.type, metric.value, JSON.stringify(metric.dimensions), timestamp]
      );

      logger.debug('Metric recorded', {
        tenantId,
        type: metric.type,
        value: metric.value,
      });
    } catch (error) {
      logger.error('Failed to record metric', { tenantId, metric, error });
      throw error;
    }
  }

  /**
   * Generate a report for a specific period
   */
  async generateReport(tenantId: string, period: ReportPeriod, type: ReportType): Promise<Report> {
    try {
      const { startDate, endDate } = this.calculatePeriodDates(period);
      const reportId = uuidv4();

      let data: ReportData;

      switch (type) {
        case 'usage':
          data = await this.generateUsageReport(tenantId, startDate, endDate);
          break;
        case 'moderation':
          data = await this.generateModerationReport(tenantId, startDate, endDate);
          break;
        case 'performance':
          data = await this.generatePerformanceReport(tenantId, startDate, endDate);
          break;
        case 'users':
          data = await this.generateUsersReport(tenantId, startDate, endDate);
          break;
        default:
          throw new Error(`Unknown report type: ${type as string}`);
      }

      const report: Report = {
        id: reportId,
        tenantId,
        period,
        type,
        data,
        generatedAt: new Date(),
        startDate,
        endDate,
      };

      logger.info('Report generated', {
        tenantId,
        reportId,
        period,
        type,
      });

      return report;
    } catch (error) {
      logger.error('Failed to generate report', { tenantId, period, type, error });
      throw error;
    }
  }

  /**
   * Get statistics for a specific query
   */
  async getStatistics(tenantId: string, query: StatisticsQuery): Promise<Statistics> {
    try {
      const conditions: string[] = ['tenant_id = $1'];
      const params: unknown[] = [tenantId];
      let paramIndex = 2;

      // Build WHERE clause
      if (query.startDate) {
        conditions.push(`timestamp >= $${paramIndex}`);
        params.push(query.startDate);
        paramIndex++;
      }

      if (query.endDate) {
        conditions.push(`timestamp <= $${paramIndex}`);
        params.push(query.endDate);
        paramIndex++;
      }

      if (query.metricTypes && query.metricTypes.length > 0) {
        conditions.push(`metric_type = ANY($${paramIndex})`);
        params.push(query.metricTypes);
        paramIndex++;
      }

      if (query.dimensions) {
        for (const [key, value] of Object.entries(query.dimensions)) {
          conditions.push(`dimensions->>'${key}' = $${paramIndex}`);
          params.push(value);
          paramIndex++;
        }
      }

      const whereClause = conditions.join(' AND ');

      // Get aggregate statistics
      const aggregateResult = await db.query<{
        total_count: string;
        avg_value: string;
        min_value: string;
        max_value: string;
      }>(
        `SELECT 
          COUNT(*) as total_count,
          AVG(value) as avg_value,
          MIN(value) as min_value,
          MAX(value) as max_value
         FROM metrics
         WHERE ${whereClause}`,
        params
      );

      const aggregate = aggregateResult[0] || {
        total_count: '0',
        avg_value: '0',
        min_value: '0',
        max_value: '0',
      };

      // Get breakdown by group
      let breakdown: Record<string, number> = {};

      if (query.groupBy) {
        const groupByKey = query.groupBy;
        const breakdownResult = await db.query<{
          group_key: string;
          total: string;
        }>(
          `SELECT 
            dimensions->>'${groupByKey}' as group_key,
            SUM(value) as total
           FROM metrics
           WHERE ${whereClause}
           GROUP BY dimensions->>'${groupByKey}'
           ORDER BY total DESC
           LIMIT 20`,
          params
        );

        breakdown = breakdownResult.reduce(
          (acc, row) => {
            acc[row.group_key || 'unknown'] = Number(row.total);
            return acc;
          },
          {} as Record<string, number>
        );
      }

      const statistics: Statistics = {
        totalCount: Number(aggregate.total_count),
        averageValue: Number(aggregate.avg_value) || 0,
        minValue: Number(aggregate.min_value) || 0,
        maxValue: Number(aggregate.max_value) || 0,
        breakdown,
      };

      logger.debug('Statistics calculated', { tenantId, query });

      return statistics;
    } catch (error) {
      logger.error('Failed to get statistics', { tenantId, query, error });
      throw error;
    }
  }

  /**
   * Export a report in specified format
   */
  async exportReport(tenantId: string, reportId: string, format: 'pdf' | 'csv'): Promise<Buffer> {
    try {
      // In a real implementation, you would retrieve the report from storage
      // For now, we'll generate a new report and export it
      const report = await this.generateReport(tenantId, 'daily', 'usage');

      if (format === 'csv') {
        return this.exportAsCsv(report);
      } else {
        return this.exportAsPdf(report);
      }
    } catch (error) {
      logger.error('Failed to export report', { tenantId, reportId, format, error });
      throw error;
    }
  }

  /**
   * Get real-time metrics for dashboard
   */
  async getRealTimeMetrics(tenantId: string): Promise<RealTimeMetrics> {
    try {
      const now = new Date();
      const oneMinuteAgo = new Date(now.getTime() - 60 * 1000);
      const oneHourAgo = new Date(now.getTime() - 60 * 60 * 1000);

      // Active users (last hour)
      const activeUsersResult = await db.query<{ count: number }>(
        `SELECT COUNT(DISTINCT dimensions->>'userId') as count
         FROM metrics
         WHERE tenant_id = $1 
         AND timestamp >= $2
         AND dimensions->>'userId' IS NOT NULL`,
        [tenantId, oneHourAgo]
      );

      // Commands per minute
      const commandsResult = await db.query<{ count: number }>(
        `SELECT COUNT(*) as count
         FROM metrics
         WHERE tenant_id = $1 
         AND metric_type = 'command_executed'
         AND timestamp >= $2`,
        [tenantId, oneMinuteAgo]
      );

      // Messages per minute
      const messagesResult = await db.query<{ count: number }>(
        `SELECT COUNT(*) as count
         FROM metrics
         WHERE tenant_id = $1 
         AND metric_type = 'message_processed'
         AND timestamp >= $2`,
        [tenantId, oneMinuteAgo]
      );

      // Moderation actions per hour
      const moderationResult = await db.query<{ count: number }>(
        `SELECT COUNT(*) as count
         FROM metrics
         WHERE tenant_id = $1 
         AND metric_type = 'moderation_action'
         AND timestamp >= $2`,
        [tenantId, oneHourAgo]
      );

      // AI requests per minute
      const aiRequestsResult = await db.query<{ count: number }>(
        `SELECT COUNT(*) as count
         FROM metrics
         WHERE tenant_id = $1 
         AND metric_type = 'ai_request'
         AND timestamp >= $2`,
        [tenantId, oneMinuteAgo]
      );

      // Error rate (errors per total actions in last hour)
      const errorsResult = await db.query<{ count: number }>(
        `SELECT COUNT(*) as count
         FROM metrics
         WHERE tenant_id = $1 
         AND metric_type = 'error_occurred'
         AND timestamp >= $2`,
        [tenantId, oneHourAgo]
      );

      const totalActionsResult = await db.query<{ count: number }>(
        `SELECT COUNT(*) as count
         FROM metrics
         WHERE tenant_id = $1 
         AND timestamp >= $2`,
        [tenantId, oneHourAgo]
      );

      const errorCount = Number(errorsResult[0]?.count || 0);
      const totalActions = Number(totalActionsResult[0]?.count || 0);
      const errorRate = totalActions > 0 ? errorCount / totalActions : 0;

      // Average response time (from performance metrics)
      const responseTimeResult = await db.query<{ avg_time: number }>(
        `SELECT AVG(value) as avg_time
         FROM metrics
         WHERE tenant_id = $1 
         AND metric_type = 'command_executed'
         AND dimensions->>'executionTime' IS NOT NULL
         AND timestamp >= $2`,
        [tenantId, oneHourAgo]
      );

      const metrics: RealTimeMetrics = {
        activeUsers: Number(activeUsersResult[0]?.count || 0),
        commandsPerMinute: Number(commandsResult[0]?.count || 0),
        messagesPerMinute: Number(messagesResult[0]?.count || 0),
        moderationActionsPerHour: Number(moderationResult[0]?.count || 0),
        aiRequestsPerMinute: Number(aiRequestsResult[0]?.count || 0),
        errorRate: errorRate,
        averageResponseTime: Number(responseTimeResult[0]?.avg_time || 0),
      };

      logger.debug('Real-time metrics retrieved', { tenantId });

      return metrics;
    } catch (error) {
      logger.error('Failed to get real-time metrics', { tenantId, error });
      throw error;
    }
  }

  /**
   * Clean up old metrics based on retention policy
   */
  async cleanupOldMetrics(tenantId: string, retentionDays: number): Promise<number> {
    try {
      const cutoffDate = new Date();
      cutoffDate.setDate(cutoffDate.getDate() - retentionDays);

      const result = await db.query<{ id: string }>(
        `DELETE FROM metrics
         WHERE tenant_id = $1 AND timestamp < $2
         RETURNING id`,
        [tenantId, cutoffDate]
      );

      const deletedCount = result.length;

      logger.info('Cleaned up old metrics', {
        tenantId,
        retentionDays,
        deletedCount,
        cutoffDate,
      });

      return deletedCount;
    } catch (error) {
      logger.error('Failed to cleanup old metrics', { tenantId, retentionDays, error });
      throw error;
    }
  }

  /**
   * Calculate period dates
   */
  private calculatePeriodDates(period: ReportPeriod): { startDate: Date; endDate: Date } {
    const endDate = new Date();
    const startDate = new Date();

    switch (period) {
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
   * Generate usage report
   */
  private async generateUsageReport(
    tenantId: string,
    startDate: Date,
    endDate: Date
  ): Promise<ReportData> {
    // Total commands executed
    const commandsResult = await db.query<{ count: number }>(
      `SELECT COUNT(*) as count
       FROM metrics
       WHERE tenant_id = $1 
       AND metric_type = 'command_executed'
       AND timestamp BETWEEN $2 AND $3`,
      [tenantId, startDate, endDate]
    );

    // Total messages processed
    const messagesResult = await db.query<{ count: number }>(
      `SELECT COUNT(*) as count
       FROM metrics
       WHERE tenant_id = $1 
       AND metric_type = 'message_processed'
       AND timestamp BETWEEN $2 AND $3`,
      [tenantId, startDate, endDate]
    );

    // Top commands
    const topCommandsResult = await db.query<{ command: string; count: number }>(
      `SELECT dimensions->>'commandName' as command, COUNT(*) as count
       FROM metrics
       WHERE tenant_id = $1 
       AND metric_type = 'command_executed'
       AND timestamp BETWEEN $2 AND $3
       GROUP BY dimensions->>'commandName'
       ORDER BY count DESC
       LIMIT 10`,
      [tenantId, startDate, endDate]
    );

    // Active channels
    const activeChannelsResult = await db.query<{ count: number }>(
      `SELECT COUNT(DISTINCT dimensions->>'channelId') as count
       FROM metrics
       WHERE tenant_id = $1 
       AND timestamp BETWEEN $2 AND $3
       AND dimensions->>'channelId' IS NOT NULL`,
      [tenantId, startDate, endDate]
    );

    const topCommands = topCommandsResult.reduce(
      (acc, row) => {
        acc[row.command || 'unknown'] = Number(row.count);
        return acc;
      },
      {} as Record<string, number>
    );

    const charts: ChartData[] = [
      {
        type: 'bar',
        title: 'Top Commands',
        data: topCommands,
      },
    ];

    return {
      summary: {
        totalCommands: Number(commandsResult[0]?.count || 0),
        totalMessages: Number(messagesResult[0]?.count || 0),
        activeChannels: Number(activeChannelsResult[0]?.count || 0),
      },
      details: {
        topCommands,
      },
      charts,
    };
  }

  /**
   * Generate moderation report
   */
  private async generateModerationReport(
    tenantId: string,
    startDate: Date,
    endDate: Date
  ): Promise<ReportData> {
    // Total moderation actions
    const actionsResult = await db.query<{ count: number }>(
      `SELECT COUNT(*) as count
       FROM metrics
       WHERE tenant_id = $1 
       AND metric_type = 'moderation_action'
       AND timestamp BETWEEN $2 AND $3`,
      [tenantId, startDate, endDate]
    );

    // Actions by type
    const actionsByTypeResult = await db.query<{ action_type: string; count: number }>(
      `SELECT dimensions->>'actionType' as action_type, COUNT(*) as count
       FROM metrics
       WHERE tenant_id = $1 
       AND metric_type = 'moderation_action'
       AND timestamp BETWEEN $2 AND $3
       GROUP BY dimensions->>'actionType'
       ORDER BY count DESC`,
      [tenantId, startDate, endDate]
    );

    const actionsByType = actionsByTypeResult.reduce(
      (acc, row) => {
        acc[row.action_type || 'unknown'] = Number(row.count);
        return acc;
      },
      {} as Record<string, number>
    );

    const charts: ChartData[] = [
      {
        type: 'pie',
        title: 'Moderation Actions by Type',
        data: actionsByType,
      },
    ];

    return {
      summary: {
        totalActions: Number(actionsResult[0]?.count || 0),
      },
      details: {
        actionsByType,
      },
      charts,
    };
  }

  /**
   * Generate performance report
   */
  private async generatePerformanceReport(
    tenantId: string,
    startDate: Date,
    endDate: Date
  ): Promise<ReportData> {
    // Average response time
    const responseTimeResult = await db.query<{ avg_time: number }>(
      `SELECT AVG(value) as avg_time
       FROM metrics
       WHERE tenant_id = $1 
       AND metric_type = 'command_executed'
       AND timestamp BETWEEN $2 AND $3`,
      [tenantId, startDate, endDate]
    );

    // Error count
    const errorsResult = await db.query<{ count: number }>(
      `SELECT COUNT(*) as count
       FROM metrics
       WHERE tenant_id = $1 
       AND metric_type = 'error_occurred'
       AND timestamp BETWEEN $2 AND $3`,
      [tenantId, startDate, endDate]
    );

    // API calls
    const apiCallsResult = await db.query<{ count: number }>(
      `SELECT COUNT(*) as count
       FROM metrics
       WHERE tenant_id = $1 
       AND metric_type = 'api_call'
       AND timestamp BETWEEN $2 AND $3`,
      [tenantId, startDate, endDate]
    );

    return {
      summary: {
        averageResponseTime: Number(responseTimeResult[0]?.avg_time || 0),
        totalErrors: Number(errorsResult[0]?.count || 0),
        totalApiCalls: Number(apiCallsResult[0]?.count || 0),
      },
      details: {},
      charts: [],
    };
  }

  /**
   * Generate users report
   */
  private async generateUsersReport(
    tenantId: string,
    startDate: Date,
    endDate: Date
  ): Promise<ReportData> {
    // Total active users
    const activeUsersResult = await db.query<{ count: number }>(
      `SELECT COUNT(DISTINCT dimensions->>'userId') as count
       FROM metrics
       WHERE tenant_id = $1 
       AND timestamp BETWEEN $2 AND $3
       AND dimensions->>'userId' IS NOT NULL`,
      [tenantId, startDate, endDate]
    );

    // New users joined
    const newUsersResult = await db.query<{ count: number }>(
      `SELECT COUNT(*) as count
       FROM metrics
       WHERE tenant_id = $1 
       AND metric_type = 'user_joined'
       AND timestamp BETWEEN $2 AND $3`,
      [tenantId, startDate, endDate]
    );

    // Users left
    const leftUsersResult = await db.query<{ count: number }>(
      `SELECT COUNT(*) as count
       FROM metrics
       WHERE tenant_id = $1 
       AND metric_type = 'user_left'
       AND timestamp BETWEEN $2 AND $3`,
      [tenantId, startDate, endDate]
    );

    return {
      summary: {
        activeUsers: Number(activeUsersResult[0]?.count || 0),
        newUsers: Number(newUsersResult[0]?.count || 0),
        leftUsers: Number(leftUsersResult[0]?.count || 0),
      },
      details: {},
      charts: [],
    };
  }

  /**
   * Export report as CSV
   */
  private exportAsCsv(report: Report): Buffer {
    const lines: string[] = [];

    // Header
    lines.push(`Report ID: ${report.id}`);
    lines.push(`Tenant ID: ${report.tenantId}`);
    lines.push(`Period: ${report.period}`);
    lines.push(`Type: ${report.type}`);
    lines.push(`Generated At: ${report.generatedAt.toISOString()}`);
    lines.push(`Start Date: ${report.startDate.toISOString()}`);
    lines.push(`End Date: ${report.endDate.toISOString()}`);
    lines.push('');

    // Summary
    lines.push('Summary');
    for (const [key, value] of Object.entries(report.data.summary)) {
      lines.push(`${key},${value}`);
    }
    lines.push('');

    // Details
    if (Object.keys(report.data.details).length > 0) {
      lines.push('Details');
      for (const [key, value] of Object.entries(report.data.details)) {
        const valueStr = typeof value === 'object' ? JSON.stringify(value) : String(value);
        lines.push(`${key},${valueStr}`);
      }
    }

    return Buffer.from(lines.join('\n'), 'utf-8');
  }

  /**
   * Export report as PDF
   */
  private exportAsPdf(report: Report): Buffer {
    // In a real implementation, you would use a PDF library like pdfkit or puppeteer
    // For now, we'll return a simple text representation
    const text = `
Nero Discord Bot - Analytics Report

Report ID: ${report.id}
Tenant ID: ${report.tenantId}
Period: ${report.period}
Type: ${report.type}
Generated At: ${report.generatedAt.toISOString()}
Start Date: ${report.startDate.toISOString()}
End Date: ${report.endDate.toISOString()}

Summary:
${Object.entries(report.data.summary)
  .map(([key, value]) => `  ${key}: ${value}`)
  .join('\n')}

Details:
${Object.entries(report.data.details)
  .map(([key, value]) => `  ${key}: ${JSON.stringify(value)}`)
  .join('\n')}
    `.trim();

    return Buffer.from(text, 'utf-8');
  }
}

export default new AnalyticsEngine();
