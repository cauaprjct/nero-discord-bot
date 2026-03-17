/**
 * API Usage Tracker Interface
 *
 * Tracks API calls to external services and provides usage monitoring,
 * alerting when approaching limits, and integration with analytics.
 */

export interface IAPIUsageTracker {
  /**
   * Record an API call
   */
  recordAPICall(tenantId: string, apiCall: APICall): Promise<void>;

  /**
   * Get usage statistics for a tenant
   */
  getUsage(tenantId: string, period: UsagePeriod): Promise<APIUsage>;

  /**
   * Get usage by API service
   */
  getUsageByService(tenantId: string, service: string, period: UsagePeriod): Promise<APIUsage>;

  /**
   * Check if tenant is approaching limits
   */
  checkLimits(tenantId: string): Promise<LimitStatus>;

  /**
   * Set usage limits for a tenant
   */
  setLimits(tenantId: string, limits: APILimits): Promise<void>;

  /**
   * Get current limits for a tenant
   */
  getLimits(tenantId: string): Promise<APILimits>;

  /**
   * Reset usage counters (typically called at period boundaries)
   */
  resetUsage(tenantId: string, service?: string): Promise<void>;
}

export interface APICall {
  service: string; // 'gemini', 'discord', 'openai', etc.
  endpoint: string;
  method: string;
  statusCode?: number;
  responseTime?: number;
  tokensUsed?: number;
  cost?: number;
  metadata?: Record<string, unknown>;
}

export type UsagePeriod = 'hourly' | 'daily' | 'weekly' | 'monthly';

export interface APIUsage {
  tenantId: string;
  service: string;
  period: UsagePeriod;
  totalCalls: number;
  successfulCalls: number;
  failedCalls: number;
  totalTokens: number;
  totalCost: number;
  averageResponseTime: number;
  startDate: Date;
  endDate: Date;
}

export interface APILimits {
  tenantId: string;
  limits: ServiceLimit[];
}

export interface ServiceLimit {
  service: string;
  maxCallsPerHour?: number;
  maxCallsPerDay?: number;
  maxCallsPerMonth?: number;
  maxTokensPerDay?: number;
  maxTokensPerMonth?: number;
  maxCostPerDay?: number;
  maxCostPerMonth?: number;
  alertThreshold: number; // Percentage (e.g., 80 means alert at 80% of limit)
}

export interface LimitStatus {
  tenantId: string;
  services: ServiceLimitStatus[];
  overallStatus: 'ok' | 'warning' | 'critical';
}

export interface ServiceLimitStatus {
  service: string;
  status: 'ok' | 'warning' | 'critical' | 'exceeded';
  currentUsage: {
    callsPerHour: number;
    callsPerDay: number;
    callsPerMonth: number;
    tokensPerDay: number;
    tokensPerMonth: number;
    costPerDay: number;
    costPerMonth: number;
  };
  limits: ServiceLimit;
  percentages: {
    callsPerHour?: number;
    callsPerDay?: number;
    callsPerMonth?: number;
    tokensPerDay?: number;
    tokensPerMonth?: number;
    costPerDay?: number;
    costPerMonth?: number;
  };
  alerts: string[];
}
