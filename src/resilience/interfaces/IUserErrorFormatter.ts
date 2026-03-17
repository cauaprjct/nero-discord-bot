/**
 * User-friendly error message
 */
export interface UserErrorMessage {
  title: string;
  description: string;
  suggestion?: string;
  errorCode?: string;
}

/**
 * Error category for user-friendly formatting
 */
export enum ErrorCategory {
  VALIDATION = 'validation',
  PERMISSION = 'permission',
  RATE_LIMIT = 'rate_limit',
  SERVICE_UNAVAILABLE = 'service_unavailable',
  NOT_FOUND = 'not_found',
  INTERNAL = 'internal',
  TIMEOUT = 'timeout',
  CONFIGURATION = 'configuration',
}

/**
 * User Error Formatter Interface
 *
 * Formats technical errors into user-friendly messages.
 * Hides technical details and provides helpful suggestions.
 *
 * **Validates: Requirements 20.6**
 */
export interface IUserErrorFormatter {
  /**
   * Format an error for user display
   */
  formatError(error: Error, category?: ErrorCategory): UserErrorMessage;

  /**
   * Format a validation error
   */
  formatValidationError(message: string, field?: string): UserErrorMessage;

  /**
   * Format a permission error
   */
  formatPermissionError(resource: string): UserErrorMessage;

  /**
   * Format a rate limit error
   */
  formatRateLimitError(retryAfter?: number): UserErrorMessage;

  /**
   * Format a service unavailable error
   */
  formatServiceUnavailableError(service: string): UserErrorMessage;

  /**
   * Format a generic error with custom message
   */
  formatCustomError(title: string, description: string, suggestion?: string): UserErrorMessage;
}
