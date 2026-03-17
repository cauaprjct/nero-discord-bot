/**
 * Error severity levels
 */
export enum ErrorSeverity {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  CRITICAL = 'critical',
}

/**
 * Critical error details
 */
export interface CriticalError {
  severity: ErrorSeverity;
  module: string;
  message: string;
  error: Error;
  context?: Record<string, unknown>;
  timestamp: Date;
  tenantId?: string;
}

/**
 * Error notification configuration
 */
export interface ErrorNotificationConfig {
  adminChannelId?: string;
  adminUserIds?: string[];
  notifyOnSeverity: ErrorSeverity[];
}

/**
 * Error Notifier Interface
 *
 * Provides critical error detection and notification capabilities.
 * Notifies administrators of critical issues and logs detailed error information.
 *
 * **Validates: Requirements 20.4**
 */
export interface IErrorNotifier {
  /**
   * Configure error notifications
   */
  configure(tenantId: string, config: ErrorNotificationConfig): void;

  /**
   * Notify about a critical error
   */
  notifyCriticalError(tenantId: string, error: CriticalError): Promise<void>;

  /**
   * Log detailed error information
   */
  logDetailedError(tenantId: string, error: CriticalError): Promise<void>;

  /**
   * Check if error should trigger notification
   */
  shouldNotify(severity: ErrorSeverity, config: ErrorNotificationConfig): boolean;
}
