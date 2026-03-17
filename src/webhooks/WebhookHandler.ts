import { IWebhookHandler, WebhookConfig, WebhookEvent, WebhookResult, WebhookAttempt, RetryPolicy } from './interfaces/IWebhookHandler';
import { IAuditLogger } from '../audit/interfaces/IAuditLogger';
import db from '../database/client';
import logger from '../utils/logger';

/**
 * WebhookHandler Implementation
 *
 * Manages webhooks for external integrations with:
 * - Registration and management of webhooks per tenant
 * - Event sending with custom authentication headers
 * - Exponential backoff retry logic (up to 3 attempts by default)
 * - Comprehensive audit logging of all webhook attempts
 *
 * Requirements: 10.1, 10.2, 10.3, 10.4, 10.5, 10.6
 */
export class WebhookHandler implements IWebhookHandler {
  private auditLogger: IAuditLogger;

  constructor(auditLogger: IAuditLogger) {
    this.auditLogger = auditLogger;
  }

  /**
   * Register a new webhook for a tenant
   * Requirement 10.1: Support webhook registration
   */
  async registerWebhook(tenantId: string, webhook: WebhookConfig): Promise<string> {
    try {
      const query = `
        INSERT INTO webhooks (tenant_id, url, events, headers, retry_policy, enabled)
        VALUES ($1, $2, $3, $4, $5, $6)
        RETURNING id
      `;

      const result = await db.query<{ id: string }>(query, [
        tenantId,
        webhook.url,
        webhook.events,
        JSON.stringify(webhook.headers || {}),
        JSON.stringify(webhook.retryPolicy),
        webhook.enabled !== false,
      ]);

      const webhookId = result[0].id;

      // Log webhook registration
      await this.auditLogger.logAction(tenantId, {
        type: 'webhook',
        actor: 'system',
        target: webhookId,
        details: {
          action: 'register',
          url: webhook.url,
          events: webhook.events,
        },
        result: 'success',
      });

      logger.info('Webhook registered', { tenantId, webhookId, url: webhook.url });

      return webhookId;
    } catch (error) {
      logger.error('Failed to register webhook', { tenantId, error });
      throw new Error(`Failed to register webhook: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  /**
   * Unregister a webhook
   * Requirement 10.1: Support webhook management
   */
  async unregisterWebhook(tenantId: string, webhookId: string): Promise<void> {
    try {
      const query = `
        DELETE FROM webhooks
        WHERE id = $1 AND tenant_id = $2
      `;

      await db.query(query, [webhookId, tenantId]);

      // Log webhook unregistration
      await this.auditLogger.logAction(tenantId, {
        type: 'webhook',
        actor: 'system',
        target: webhookId,
        details: {
          action: 'unregister',
        },
        result: 'success',
      });

      logger.info('Webhook unregistered', { tenantId, webhookId });
    } catch (error) {
      logger.error('Failed to unregister webhook', { tenantId, webhookId, error });
      throw new Error(`Failed to unregister webhook: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  /**
   * Update an existing webhook configuration
   */
  async updateWebhook(tenantId: string, webhookId: string, webhook: Partial<WebhookConfig>): Promise<void> {
    try {
      const updates: string[] = [];
      const values: unknown[] = [];
      let paramIndex = 1;

      if (webhook.url !== undefined) {
        updates.push(`url = $${paramIndex++}`);
        values.push(webhook.url);
      }

      if (webhook.events !== undefined) {
        updates.push(`events = $${paramIndex++}`);
        values.push(webhook.events);
      }

      if (webhook.headers !== undefined) {
        updates.push(`headers = $${paramIndex++}`);
        values.push(JSON.stringify(webhook.headers));
      }

      if (webhook.retryPolicy !== undefined) {
        updates.push(`retry_policy = $${paramIndex++}`);
        values.push(JSON.stringify(webhook.retryPolicy));
      }

      if (webhook.enabled !== undefined) {
        updates.push(`enabled = $${paramIndex++}`);
        values.push(webhook.enabled);
      }

      if (updates.length === 0) {
        return;
      }

      values.push(webhookId, tenantId);

      const query = `
        UPDATE webhooks
        SET ${updates.join(', ')}
        WHERE id = $${paramIndex++} AND tenant_id = $${paramIndex++}
      `;

      await db.query(query, values);

      // Log webhook update
      await this.auditLogger.logAction(tenantId, {
        type: 'webhook',
        actor: 'system',
        target: webhookId,
        details: {
          action: 'update',
          changes: webhook,
        },
        result: 'success',
      });

      logger.info('Webhook updated', { tenantId, webhookId });
    } catch (error) {
      logger.error('Failed to update webhook', { tenantId, webhookId, error });
      throw new Error(`Failed to update webhook: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  /**
   * Get webhook configuration
   */
  async getWebhook(tenantId: string, webhookId: string): Promise<WebhookConfig | null> {
    try {
      const query = `
        SELECT id, url, events, headers, retry_policy, enabled, created_at
        FROM webhooks
        WHERE id = $1 AND tenant_id = $2
      `;

      const result = await db.query<{
        id: string;
        url: string;
        events: string[];
        headers: string;
        retry_policy: string;
        enabled: boolean;
        created_at: Date;
      }>(query, [webhookId, tenantId]);

      if (result.length === 0) {
        return null;
      }

      const row = result[0];
      return {
        id: row.id,
        url: row.url,
        events: row.events,
        headers: JSON.parse(row.headers),
        retryPolicy: JSON.parse(row.retry_policy),
        enabled: row.enabled,
        createdAt: row.created_at,
      };
    } catch (error) {
      logger.error('Failed to get webhook', { tenantId, webhookId, error });
      throw new Error(`Failed to get webhook: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  /**
   * List all webhooks for a tenant
   */
  async listWebhooks(tenantId: string): Promise<WebhookConfig[]> {
    try {
      const query = `
        SELECT id, url, events, headers, retry_policy, enabled, created_at
        FROM webhooks
        WHERE tenant_id = $1
        ORDER BY created_at DESC
      `;

      const result = await db.query<{
        id: string;
        url: string;
        events: string[];
        headers: string;
        retry_policy: string;
        enabled: boolean;
        created_at: Date;
      }>(query, [tenantId]);

      return result.map((row) => ({
        id: row.id,
        url: row.url,
        events: row.events,
        headers: JSON.parse(row.headers),
        retryPolicy: JSON.parse(row.retry_policy),
        enabled: row.enabled,
        createdAt: row.created_at,
      }));
    } catch (error) {
      logger.error('Failed to list webhooks', { tenantId, error });
      throw new Error(`Failed to list webhooks: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  /**
   * Send an event to a specific webhook
   * Requirements: 10.2, 10.3, 10.4, 10.5, 10.6
   */
  async sendEvent(tenantId: string, webhookId: string, event: WebhookEvent): Promise<WebhookResult> {
    const webhook = await this.getWebhook(tenantId, webhookId);

    if (!webhook) {
      throw new Error(`Webhook ${webhookId} not found`);
    }

    if (!webhook.enabled) {
      throw new Error(`Webhook ${webhookId} is disabled`);
    }

    // Check if webhook is subscribed to this event type
    if (!webhook.events.includes(event.type) && !webhook.events.includes('*')) {
      logger.debug('Webhook not subscribed to event type', {
        webhookId,
        eventType: event.type,
        subscribedEvents: webhook.events,
      });
      return {
        success: false,
        webhookId,
        error: 'Webhook not subscribed to this event type',
        attemptNumber: 0,
        timestamp: new Date(),
      };
    }

    return this.sendWithRetry(tenantId, webhook, event, 1);
  }

  /**
   * Send event with retry logic using exponential backoff
   * Requirement 10.4: Retry with exponential backoff (up to 3 attempts)
   * Requirement 10.6: Log all attempts
   */
  private async sendWithRetry(
    tenantId: string,
    webhook: WebhookConfig,
    event: WebhookEvent,
    attemptNumber: number
  ): Promise<WebhookResult> {
    const startTime = Date.now();

    try {
      // Requirement 10.2: Send event to configured URL
      // Requirement 10.3: Support custom authentication headers
      const response = await fetch(webhook.url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...webhook.headers,
        },
        body: JSON.stringify({
          event: event.type,
          timestamp: event.timestamp.toISOString(),
          data: event.data,
        }),
      });

      const responseText = await response.text();
      const success = response.ok;

      // Record attempt in database
      await this.recordAttempt(webhook.id!, event, attemptNumber, response.status, responseText, success);

      // Log to audit logger
      await this.auditLogger.logAction(tenantId, {
        type: 'webhook',
        actor: 'system',
        target: webhook.id,
        details: {
          action: 'send_event',
          eventType: event.type,
          attemptNumber,
          statusCode: response.status,
          duration: Date.now() - startTime,
        },
        result: success ? 'success' : 'failure',
      });

      const result: WebhookResult = {
        success,
        webhookId: webhook.id!,
        statusCode: response.status,
        response: responseText,
        attemptNumber,
        timestamp: new Date(),
      };

      // If failed and we have retries left, retry with backoff
      if (!success && attemptNumber < webhook.retryPolicy.maxAttempts) {
        const delay = this.calculateBackoffDelay(webhook.retryPolicy, attemptNumber);
        logger.info('Webhook failed, retrying after delay', {
          webhookId: webhook.id,
          attemptNumber,
          nextAttempt: attemptNumber + 1,
          delay,
        });

        await this.sleep(delay);
        return this.sendWithRetry(tenantId, webhook, event, attemptNumber + 1);
      }

      if (success) {
        logger.info('Webhook sent successfully', {
          webhookId: webhook.id,
          eventType: event.type,
          attemptNumber,
          statusCode: response.status,
        });
      } else {
        logger.error('Webhook failed after all retries', {
          webhookId: webhook.id,
          eventType: event.type,
          attempts: attemptNumber,
          statusCode: response.status,
        });
      }

      return result;
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';

      // Record failed attempt
      await this.recordAttempt(webhook.id!, event, attemptNumber, undefined, errorMessage, false);

      // Log to audit logger
      await this.auditLogger.logAction(tenantId, {
        type: 'webhook',
        actor: 'system',
        target: webhook.id,
        details: {
          action: 'send_event',
          eventType: event.type,
          attemptNumber,
          error: errorMessage,
          duration: Date.now() - startTime,
        },
        result: 'failure',
      });

      // Retry if we have attempts left
      if (attemptNumber < webhook.retryPolicy.maxAttempts) {
        const delay = this.calculateBackoffDelay(webhook.retryPolicy, attemptNumber);
        logger.info('Webhook error, retrying after delay', {
          webhookId: webhook.id,
          attemptNumber,
          nextAttempt: attemptNumber + 1,
          delay,
          error: errorMessage,
        });

        await this.sleep(delay);
        return this.sendWithRetry(tenantId, webhook, event, attemptNumber + 1);
      }

      logger.error('Webhook failed after all retries', {
        webhookId: webhook.id,
        eventType: event.type,
        attempts: attemptNumber,
        error: errorMessage,
      });

      return {
        success: false,
        webhookId: webhook.id!,
        error: errorMessage,
        attemptNumber,
        timestamp: new Date(),
      };
    }
  }

  /**
   * Calculate exponential backoff delay
   * Requirement 10.4: Exponential backoff
   */
  private calculateBackoffDelay(retryPolicy: RetryPolicy, attemptNumber: number): number {
    return retryPolicy.initialDelay * Math.pow(retryPolicy.backoffMultiplier, attemptNumber - 1);
  }

  /**
   * Sleep utility for retry delays
   */
  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  /**
   * Record webhook attempt in database
   * Requirement 10.6: Log all webhook attempts
   */
  private async recordAttempt(
    webhookId: string,
    event: WebhookEvent,
    attemptNumber: number,
    statusCode: number | undefined,
    response: string,
    _success: boolean
  ): Promise<void> {
    try {
      const query = `
        INSERT INTO webhook_attempts (webhook_id, event_type, payload, status_code, response, attempt_number, timestamp)
        VALUES ($1, $2, $3, $4, $5, $6, NOW())
      `;

      await db.query(query, [
        webhookId,
        event.type,
        JSON.stringify(event.data),
        statusCode,
        response.substring(0, 1000), // Limit response length
        attemptNumber,
      ]);
    } catch (error) {
      logger.error('Failed to record webhook attempt', { webhookId, error });
      // Don't throw - we don't want to fail the webhook send because of logging issues
    }
  }

  /**
   * Send an event to all webhooks subscribed to that event type
   * Requirement 10.5: Support event broadcasting
   */
  async broadcastEvent(tenantId: string, event: WebhookEvent): Promise<WebhookResult[]> {
    try {
      const webhooks = await this.listWebhooks(tenantId);

      // Filter webhooks that are enabled and subscribed to this event
      const subscribedWebhooks = webhooks.filter(
        (webhook) =>
          webhook.enabled && (webhook.events.includes(event.type) || webhook.events.includes('*'))
      );

      if (subscribedWebhooks.length === 0) {
        logger.debug('No webhooks subscribed to event', { tenantId, eventType: event.type });
        return [];
      }

      logger.info('Broadcasting event to webhooks', {
        tenantId,
        eventType: event.type,
        webhookCount: subscribedWebhooks.length,
      });

      // Send to all webhooks in parallel
      const results = await Promise.all(
        subscribedWebhooks.map((webhook) =>
          this.sendWithRetry(tenantId, webhook, event, 1).catch((error) => ({
            success: false,
            webhookId: webhook.id!,
            error: error instanceof Error ? error.message : 'Unknown error',
            attemptNumber: 0,
            timestamp: new Date(),
          }))
        )
      );

      return results;
    } catch (error) {
      logger.error('Failed to broadcast event', { tenantId, eventType: event.type, error });
      throw new Error(`Failed to broadcast event: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  /**
   * Retry a failed webhook attempt
   * Requirement 10.4: Support manual retry
   */
  async retryFailedWebhook(tenantId: string, attemptId: string): Promise<void> {
    try {
      // Get the failed attempt
      const query = `
        SELECT wa.webhook_id, wa.event_type, wa.payload, wa.timestamp
        FROM webhook_attempts wa
        JOIN webhooks w ON wa.webhook_id = w.id
        WHERE wa.id = $1 AND w.tenant_id = $2
      `;

      const result = await db.query<{
        webhook_id: string;
        event_type: string;
        payload: string;
        timestamp: Date;
      }>(query, [attemptId, tenantId]);

      if (result.length === 0) {
        throw new Error(`Webhook attempt ${attemptId} not found`);
      }

      const attempt = result[0];

      // Reconstruct the event
      const event: WebhookEvent = {
        type: attempt.event_type,
        timestamp: attempt.timestamp,
        data: JSON.parse(attempt.payload),
      };

      // Retry the webhook
      await this.sendEvent(tenantId, attempt.webhook_id, event);

      logger.info('Webhook retry initiated', { tenantId, attemptId, webhookId: attempt.webhook_id });
    } catch (error) {
      logger.error('Failed to retry webhook', { tenantId, attemptId, error });
      throw new Error(`Failed to retry webhook: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  /**
   * Get webhook attempt history
   */
  async getWebhookAttempts(
    tenantId: string,
    webhookId: string,
    limit: number = 50
  ): Promise<WebhookAttempt[]> {
    try {
      const query = `
        SELECT wa.id, wa.webhook_id, wa.event_type, wa.payload, wa.status_code, 
               wa.response, wa.attempt_number, wa.timestamp
        FROM webhook_attempts wa
        JOIN webhooks w ON wa.webhook_id = w.id
        WHERE wa.webhook_id = $1 AND w.tenant_id = $2
        ORDER BY wa.timestamp DESC
        LIMIT $3
      `;

      const result = await db.query<{
        id: string;
        webhook_id: string;
        event_type: string;
        payload: string;
        status_code: number | null;
        response: string;
        attempt_number: number;
        timestamp: Date;
      }>(query, [webhookId, tenantId, limit]);

      return result.map((row) => ({
        id: row.id,
        webhookId: row.webhook_id,
        eventType: row.event_type,
        payload: JSON.parse(row.payload),
        statusCode: row.status_code || undefined,
        response: row.response,
        attemptNumber: row.attempt_number,
        timestamp: row.timestamp,
        success: row.status_code !== null && row.status_code >= 200 && row.status_code < 300,
      }));
    } catch (error) {
      logger.error('Failed to get webhook attempts', { tenantId, webhookId, error });
      throw new Error(`Failed to get webhook attempts: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }
}
