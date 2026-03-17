/**
 * Analytics Engine Interface
 *
 * Provides comprehensive analytics and reporting capabilities for the Nero Discord Bot.
 * Supports metrics collection, report generation, statistics calculation, and export functionality.
 */

export interface IAnalyticsEngine {
  /**
   * Record a metric
   */
  recordMetric(tenantId: string, metric: Metric): Promise<void>;

  /**
   * Generate a report for a specific period
   */
  generateReport(tenantId: string, period: ReportPeriod, type: ReportType): Promise<Report>;

  /**
   * Get statistics for a specific query
   */
  getStatistics(tenantId: string, query: StatisticsQuery): Promise<Statistics>;

  /**
   * Export a report in specified format
   */
  exportReport(tenantId: string, reportId: string, format: 'pdf' | 'csv'): Promise<Buffer>;

  /**
   * Get real-time metrics for dashboard
   */
  getRealTimeMetrics(tenantId: string): Promise<RealTimeMetrics>;

  /**
   * Clean up old metrics based on retention policy
   */
  cleanupOldMetrics(tenantId: string, retentionDays: number): Promise<number>;
}

export type MetricType =
  | 'command_executed'
  | 'message_processed'
  | 'moderation_action'
  | 'ai_request'
  | 'error_occurred'
  | 'user_joined'
  | 'user_left'
  | 'ticket_created'
  | 'ticket_closed'
  | 'webhook_sent'
  | 'plugin_loaded'
  | 'api_call';

export interface Metric {
  type: MetricType;
  value: number;
  dimensions: Record<string, string>;
  timestamp?: Date;
}

export type ReportPeriod = 'daily' | 'weekly' | 'monthly';
export type ReportType = 'usage' | 'moderation' | 'performance' | 'users';

export interface Report {
  id: string;
  tenantId: string;
  period: ReportPeriod;
  type: ReportType;
  data: ReportData;
  generatedAt: Date;
  startDate: Date;
  endDate: Date;
}

export interface ReportData {
  summary: Record<string, number>;
  details: Record<string, unknown>;
  charts?: ChartData[];
}

export interface ChartData {
  type: 'line' | 'bar' | 'pie';
  title: string;
  data: Record<string, number>;
}

export interface StatisticsQuery {
  startDate?: Date;
  endDate?: Date;
  metricTypes?: MetricType[];
  dimensions?: Record<string, string>;
  groupBy?: string;
}

export interface Statistics {
  totalCount: number;
  averageValue: number;
  minValue: number;
  maxValue: number;
  breakdown: Record<string, number>;
  timeSeries?: TimeSeriesData[];
}

export interface TimeSeriesData {
  timestamp: Date;
  value: number;
}

export interface RealTimeMetrics {
  activeUsers: number;
  commandsPerMinute: number;
  messagesPerMinute: number;
  moderationActionsPerHour: number;
  aiRequestsPerMinute: number;
  errorRate: number;
  averageResponseTime: number;
}
