import {
  IErrorNotifier,
  CriticalError,
  ErrorNotificationConfig,
  ErrorSeverity,
} from './interfaces/IErrorNotifier';
import logger from '../utils/logger';
import db from '../database/client';

/**
 * Error Notifier Implementation
 *
 * Detects critical errors, notifies administrators, and logs detailed information.
 * Supports configurable notification thresholds per tenant.
 *
 * **Validates: Requirements 20.4**
 */
export class ErrorNotifier implements IErrorNotifier {
  private configurations: Map<string, ErrorNotificationConfig> = new Map();

  /**
   * Configure error notifications for a tenant
   */
  configure(tenantId: string, config: ErrorNotificationConfig): void {
    this.configurations.set(tenantId, config);
    logger.info('Error notification configured', { tenantId, config });
  }

  /**
   * Notify about a critical error
   */
  async notifyCriticalError(tenantId: string, error: CriticalError): Promise<void> {
    const config = this.configurations.get(tenantId);

    if (!config) {
      logger.warn('No error notification config found for tenant', { tenantId });
      return;
    }

    // Check if we should notify for this severity
    if (!this.shouldNotify(error.severity, config)) {
      logger.debug('Error severity below notification threshold', {
        tenantId,
        severity: error.severity,
      });
      return;
    }

    try {
      // Log detailed error first
      await this.logDetailedError(tenantId, error);

      // Format notification message
      const message = this.formatErrorMessage(error);

      // Send to admin channel if configured
      if (config.adminChannelId) {
        await this.sendChannelNotification(tenantId, config.adminChannelId, message);
      }

      // Send DMs to admin users if configured
      if (config.adminUserIds && config.adminUserIds.length > 0) {
        await this.sendAdminDMs(tenantId, config.adminUserIds, message);
      }

      logger.info('Critical error notification sent', {
        tenantId,
        severity: error.severity,
        module: error.module,
      });
    } catch (notificationError) {
      logger.error('Failed to send critical error notification', {
        tenantId,
        error: notificationError,
      });
    }
  }

  /**
   * Log detailed error information
   */
  async logDetailedError(tenantId: string, error: CriticalError): Promise<void> {
    try {
      await db.query(
        `INSERT INTO audit_logs (tenant_id, action_type, actor_id, details, result, timestamp)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [
          tenantId,
          'critical_error',
          'system',
          JSON.stringify({
            severity: error.severity,
            module: error.module,
            message: error.message,
            errorName: error.error.name,
            errorMessage: error.error.message,
            stack: error.error.stack,
            context: error.context,
          }),
          'failure',
          error.timestamp,
        ]
      );

      logger.error('Critical error logged', {
        tenantId,
        severity: error.severity,
        module: error.module,
        message: error.message,
        error: error.error.message,
        stack: error.error.stack,
        context: error.context,
      });
    } catch (logError) {
      logger.error('Failed to log critical error to database', {
        tenantId,
        error: logError,
      });
    }
  }

  /**
   * Check if error should trigger notification
   */
  shouldNotify(severity: ErrorSeverity, config: ErrorNotificationConfig): boolean {
    return config.notifyOnSeverity.includes(severity);
  }

  /**
   * Format error message for notification
   */
  private formatErrorMessage(error: CriticalError): string {
    const emoji = this.getSeverityEmoji(error.severity);
    const lines: string[] = [
      `${emoji} **Critical Error Detected**`,
      '',
      `**Severity:** ${error.severity.toUpperCase()}`,
      `**Module:** ${error.module}`,
      `**Time:** ${error.timestamp.toISOString()}`,
      '',
      `**Message:** ${error.message}`,
      '',
      `**Error:** ${error.error.name}: ${error.error.message}`,
    ];

    if (error.context && Object.keys(error.context).length > 0) {
      lines.push('', '**Context:**');
      for (const [key, value] of Object.entries(error.context)) {
        lines.push(`- ${key}: ${JSON.stringify(value)}`);
      }
    }

    return lines.join('\n');
  }

  /**
   * Get emoji for severity level
   */
  private getSeverityEmoji(severity: ErrorSeverity): string {
    switch (severity) {
      case ErrorSeverity.CRITICAL:
        return '🚨';
      case ErrorSeverity.HIGH:
        return '⚠️';
      case ErrorSeverity.MEDIUM:
        return '⚡';
      case ErrorSeverity.LOW:
        return 'ℹ️';
      default:
        return '❗';
    }
  }

  /**
   * Send notification to admin channel
   */
  private async sendChannelNotification(
    tenantId: string,
    channelId: string,
    message: string
  ): Promise<void> {
    // In production, this would send a Discord message
    // For now, we'll log it
    logger.info('Sending error notification to channel', {
      tenantId,
      channelId,
      message,
    });

    // TODO: Integrate with Discord client to send actual message
    // const client = await getDiscordClient(tenantId);
    // const channel = await client.channels.fetch(channelId);
    // if (channel?.isTextBased()) {
    //   await channel.send(message);
    // }
  }

  /**
   * Send DMs to admin users
   */
  private async sendAdminDMs(
    tenantId: string,
    adminUserIds: string[],
    message: string
  ): Promise<void> {
    // In production, this would send Discord DMs
    // For now, we'll log it
    logger.info('Sending error notification DMs to admins', {
      tenantId,
      adminUserIds,
      message,
    });

    // TODO: Integrate with Discord client to send actual DMs
    // const client = await getDiscordClient(tenantId);
    // for (const userId of adminUserIds) {
    //   try {
    //     const user = await client.users.fetch(userId);
    //     await user.send(message);
    //   } catch (error) {
    //     logger.error('Failed to send DM to admin', { userId, error });
    //   }
    // }
  }
}

export default new ErrorNotifier();
