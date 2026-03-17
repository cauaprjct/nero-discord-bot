/**
 * Webhook Handler Interface
 *
 * Manages webhooks for external integrations with support for:
 * - Webhook registration and management
 * - Event sending with custom authentication
 * - Exponential backoff retry logic (up to 3 attempts)
 * - Comprehensive audit logging of all attempts
 */

export interface IWebhookHandler {
  /**
   * Register a new webhook for a tenant
   * @returns The webhook ID
   */
  registerWebhook(tenantId: string, webhook: WebhookConfig): Promise<string>;

  /**
   * Unregister a webhook
   */
  unregisterWebhook(tenantId: string, webhookId: string): Promise<void>;

  /**
   * Update an existing webhook configuration
   */
  updateWebhook(
    tenantId: string,
    webhookId: string,
    webhook: Partial<WebhookConfig>
  ): Promise<void>;

  /**
   * Get webhook configuration
   */
  getWebhook(tenantId: string, webhookId: string): Promise<WebhookConfig | null>;

  /**
   * List all webhooks for a tenant
   */
  listWebhooks(tenantId: string): Promise<WebhookConfig[]>;

  /**
   * Send an event to a specific webhook
   */
  sendEvent(tenantId: string, webhookId: string, event: WebhookEvent): Promise<WebhookResult>;

  /**
   * Send an event to all webhooks subscribed to that event type
   */
  broadcastEvent(tenantId: string, event: WebhookEvent): Promise<WebhookResult[]>;

  /**
   * Retry a failed webhook attempt
   */
  retryFailedWebhook(tenantId: string, attemptId: string): Promise<void>;

  /**
   * Get webhook attempt history
   */
  getWebhookAttempts(
    tenantId: string,
    webhookId: string,
    limit?: number
  ): Promise<WebhookAttempt[]>;
}

export interface WebhookConfig {
  id?: string;
  url: string;
  events: string[];
  headers?: Record<string, string>;
  retryPolicy: RetryPolicy;
  enabled?: boolean;
  createdAt?: Date;
}

export interface RetryPolicy {
  maxAttempts: number;
  backoffMultiplier: number;
  initialDelay: number; // in milliseconds
}

export interface WebhookEvent {
  type: string;
  timestamp: Date;
  data: Record<string, unknown>;
}

export interface WebhookResult {
  success: boolean;
  webhookId: string;
  statusCode?: number;
  response?: string;
  error?: string;
  attemptNumber: number;
  timestamp: Date;
}

export interface WebhookAttempt {
  id: string;
  webhookId: string;
  eventType: string;
  payload: Record<string, unknown>;
  statusCode?: number;
  response?: string;
  attemptNumber: number;
  timestamp: Date;
  success: boolean;
}
