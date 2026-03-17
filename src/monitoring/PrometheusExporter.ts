import { Registry, Counter, Histogram, Gauge, collectDefaultMetrics } from 'prom-client';
import logger from '../utils/logger';

/**
 * PrometheusExporter
 *
 * Exports metrics to Prometheus with:
 * - Custom metrics for commands, moderation, API calls
 * - Default Node.js metrics (CPU, memory, event loop)
 * - Per-tenant metric labeling
 * - HTTP endpoint for Prometheus scraping
 */
export class PrometheusExporter {
  private registry: Registry;

  // Command metrics
  public commandsTotal: Counter;
  public commandDuration: Histogram;
  public commandErrors: Counter;

  // Moderation metrics
  public moderationActionsTotal: Counter;
  public moderationViolationsDetected: Counter;
  public moderationFalsePositives: Counter;

  // API call metrics
  public apiCallsTotal: Counter;
  public apiCallDuration: Histogram;
  public apiCallErrors: Counter;
  public apiTokensUsed: Counter;
  public apiCostTotal: Counter;

  // Message metrics
  public messagesProcessed: Counter;
  public messagesPerSecond: Gauge;

  // User metrics
  public activeUsers: Gauge;
  public userJoins: Counter;
  public userLeaves: Counter;

  // System metrics
  public errorRate: Gauge;
  public circuitBreakerState: Gauge;

  constructor() {
    this.registry = new Registry();

    // Collect default metrics (CPU, memory, etc.)
    collectDefaultMetrics({ register: this.registry });

    // Initialize command metrics
    this.commandsTotal = new Counter({
      name: 'nero_commands_total',
      help: 'Total number of commands executed',
      labelNames: ['tenant_id', 'command_name', 'status'],
      registers: [this.registry],
    });

    this.commandDuration = new Histogram({
      name: 'nero_command_duration_seconds',
      help: 'Command execution duration in seconds',
      labelNames: ['tenant_id', 'command_name'],
      buckets: [0.1, 0.5, 1, 2, 5, 10],
      registers: [this.registry],
    });

    this.commandErrors = new Counter({
      name: 'nero_command_errors_total',
      help: 'Total number of command errors',
      labelNames: ['tenant_id', 'command_name', 'error_type'],
      registers: [this.registry],
    });

    // Initialize moderation metrics
    this.moderationActionsTotal = new Counter({
      name: 'nero_moderation_actions_total',
      help: 'Total number of moderation actions taken',
      labelNames: ['tenant_id', 'action_type', 'channel_id'],
      registers: [this.registry],
    });

    this.moderationViolationsDetected = new Counter({
      name: 'nero_moderation_violations_detected_total',
      help: 'Total number of violations detected',
      labelNames: ['tenant_id', 'violation_type', 'confidence_level'],
      registers: [this.registry],
    });

    this.moderationFalsePositives = new Counter({
      name: 'nero_moderation_false_positives_total',
      help: 'Total number of false positive detections',
      labelNames: ['tenant_id', 'violation_type'],
      registers: [this.registry],
    });

    // Initialize API call metrics
    this.apiCallsTotal = new Counter({
      name: 'nero_api_calls_total',
      help: 'Total number of external API calls',
      labelNames: ['tenant_id', 'service', 'endpoint', 'status_code'],
      registers: [this.registry],
    });

    this.apiCallDuration = new Histogram({
      name: 'nero_api_call_duration_seconds',
      help: 'API call duration in seconds',
      labelNames: ['tenant_id', 'service', 'endpoint'],
      buckets: [0.1, 0.5, 1, 2, 5, 10, 30],
      registers: [this.registry],
    });

    this.apiCallErrors = new Counter({
      name: 'nero_api_call_errors_total',
      help: 'Total number of API call errors',
      labelNames: ['tenant_id', 'service', 'error_type'],
      registers: [this.registry],
    });

    this.apiTokensUsed = new Counter({
      name: 'nero_api_tokens_used_total',
      help: 'Total number of API tokens consumed',
      labelNames: ['tenant_id', 'service'],
      registers: [this.registry],
    });

    this.apiCostTotal = new Counter({
      name: 'nero_api_cost_total',
      help: 'Total API cost in USD',
      labelNames: ['tenant_id', 'service'],
      registers: [this.registry],
    });

    // Initialize message metrics
    this.messagesProcessed = new Counter({
      name: 'nero_messages_processed_total',
      help: 'Total number of messages processed',
      labelNames: ['tenant_id', 'channel_id'],
      registers: [this.registry],
    });

    this.messagesPerSecond = new Gauge({
      name: 'nero_messages_per_second',
      help: 'Current messages per second rate',
      labelNames: ['tenant_id'],
      registers: [this.registry],
    });

    // Initialize user metrics
    this.activeUsers = new Gauge({
      name: 'nero_active_users',
      help: 'Number of active users in the last hour',
      labelNames: ['tenant_id'],
      registers: [this.registry],
    });

    this.userJoins = new Counter({
      name: 'nero_user_joins_total',
      help: 'Total number of users who joined',
      labelNames: ['tenant_id', 'guild_id'],
      registers: [this.registry],
    });

    this.userLeaves = new Counter({
      name: 'nero_user_leaves_total',
      help: 'Total number of users who left',
      labelNames: ['tenant_id', 'guild_id'],
      registers: [this.registry],
    });

    // Initialize system metrics
    this.errorRate = new Gauge({
      name: 'nero_error_rate',
      help: 'Current error rate (errors per total actions)',
      labelNames: ['tenant_id'],
      registers: [this.registry],
    });

    this.circuitBreakerState = new Gauge({
      name: 'nero_circuit_breaker_state',
      help: 'Circuit breaker state (0=closed, 1=half-open, 2=open)',
      labelNames: ['tenant_id', 'service'],
      registers: [this.registry],
    });

    logger.info('Prometheus exporter initialized');
  }

  /**
   * Get metrics in Prometheus format
   */
  async getMetrics(): Promise<string> {
    return this.registry.metrics();
  }

  /**
   * Get registry for custom use
   */
  getRegistry(): Registry {
    return this.registry;
  }

  /**
   * Record command execution
   */
  recordCommand(
    tenantId: string,
    commandName: string,
    durationSeconds: number,
    status: 'success' | 'failure'
  ): void {
    this.commandsTotal.inc({ tenant_id: tenantId, command_name: commandName, status });
    this.commandDuration.observe({ tenant_id: tenantId, command_name: commandName }, durationSeconds);
  }

  /**
   * Record command error
   */
  recordCommandError(tenantId: string, commandName: string, errorType: string): void {
    this.commandErrors.inc({ tenant_id: tenantId, command_name: commandName, error_type: errorType });
  }

  /**
   * Record moderation action
   */
  recordModerationAction(tenantId: string, actionType: string, channelId: string): void {
    this.moderationActionsTotal.inc({ tenant_id: tenantId, action_type: actionType, channel_id: channelId });
  }

  /**
   * Record violation detection
   */
  recordViolationDetected(tenantId: string, violationType: string, confidence: number): void {
    const confidenceLevel = confidence >= 0.9 ? 'high' : confidence >= 0.7 ? 'medium' : 'low';
    this.moderationViolationsDetected.inc({
      tenant_id: tenantId,
      violation_type: violationType,
      confidence_level: confidenceLevel,
    });
  }

  /**
   * Record false positive
   */
  recordFalsePositive(tenantId: string, violationType: string): void {
    this.moderationFalsePositives.inc({ tenant_id: tenantId, violation_type: violationType });
  }

  /**
   * Record API call
   */
  recordAPICall(
    tenantId: string,
    service: string,
    endpoint: string,
    durationSeconds: number,
    statusCode: number
  ): void {
    this.apiCallsTotal.inc({
      tenant_id: tenantId,
      service,
      endpoint,
      status_code: String(statusCode),
    });
    this.apiCallDuration.observe({ tenant_id: tenantId, service, endpoint }, durationSeconds);
  }

  /**
   * Record API error
   */
  recordAPIError(tenantId: string, service: string, errorType: string): void {
    this.apiCallErrors.inc({ tenant_id: tenantId, service, error_type: errorType });
  }

  /**
   * Record API tokens used
   */
  recordAPITokens(tenantId: string, service: string, tokens: number): void {
    this.apiTokensUsed.inc({ tenant_id: tenantId, service }, tokens);
  }

  /**
   * Record API cost
   */
  recordAPICost(tenantId: string, service: string, cost: number): void {
    this.apiCostTotal.inc({ tenant_id: tenantId, service }, cost);
  }

  /**
   * Record message processed
   */
  recordMessage(tenantId: string, channelId: string): void {
    this.messagesProcessed.inc({ tenant_id: tenantId, channel_id: channelId });
  }

  /**
   * Update messages per second gauge
   */
  updateMessagesPerSecond(tenantId: string, rate: number): void {
    this.messagesPerSecond.set({ tenant_id: tenantId }, rate);
  }

  /**
   * Update active users gauge
   */
  updateActiveUsers(tenantId: string, count: number): void {
    this.activeUsers.set({ tenant_id: tenantId }, count);
  }

  /**
   * Record user join
   */
  recordUserJoin(tenantId: string, guildId: string): void {
    this.userJoins.inc({ tenant_id: tenantId, guild_id: guildId });
  }

  /**
   * Record user leave
   */
  recordUserLeave(tenantId: string, guildId: string): void {
    this.userLeaves.inc({ tenant_id: tenantId, guild_id: guildId });
  }

  /**
   * Update error rate gauge
   */
  updateErrorRate(tenantId: string, rate: number): void {
    this.errorRate.set({ tenant_id: tenantId }, rate);
  }

  /**
   * Update circuit breaker state
   */
  updateCircuitBreakerState(tenantId: string, service: string, state: 'closed' | 'half-open' | 'open'): void {
    const stateValue = state === 'closed' ? 0 : state === 'half-open' ? 1 : 2;
    this.circuitBreakerState.set({ tenant_id: tenantId, service }, stateValue);
  }
}

export default new PrometheusExporter();
