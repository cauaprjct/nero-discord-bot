import {
  IUserErrorFormatter,
  UserErrorMessage,
  ErrorCategory,
} from './interfaces/IUserErrorFormatter';
import logger from '../utils/logger';

/**
 * User Error Formatter Implementation
 *
 * Converts technical errors into user-friendly messages.
 * Hides implementation details and provides actionable suggestions.
 *
 * **Validates: Requirements 20.6**
 */
export class UserErrorFormatter implements IUserErrorFormatter {
  /**
   * Format an error for user display
   */
  formatError(error: Error, category?: ErrorCategory): UserErrorMessage {
    // Log the technical error for debugging
    logger.debug('Formatting error for user', {
      error: error.message,
      stack: error.stack,
      category,
    });

    // Detect category from error if not provided
    if (!category) {
      category = this.detectErrorCategory(error);
    }

    // Format based on category
    switch (category) {
      case ErrorCategory.VALIDATION:
        return this.formatValidationError(error.message);

      case ErrorCategory.PERMISSION:
        return this.formatPermissionError('this resource');

      case ErrorCategory.RATE_LIMIT:
        return this.formatRateLimitError();

      case ErrorCategory.SERVICE_UNAVAILABLE:
        return this.formatServiceUnavailableError('the service');

      case ErrorCategory.NOT_FOUND:
        return {
          title: 'Not Found',
          description: 'The requested resource could not be found.',
          suggestion: 'Please check your input and try again.',
        };

      case ErrorCategory.TIMEOUT:
        return {
          title: 'Request Timeout',
          description: 'The operation took too long to complete.',
          suggestion: 'Please try again in a moment.',
        };

      case ErrorCategory.CONFIGURATION:
        return {
          title: 'Configuration Error',
          description: 'There is a problem with the bot configuration.',
          suggestion: 'Please contact an administrator.',
        };

      case ErrorCategory.INTERNAL:
      default:
        return {
          title: 'Something Went Wrong',
          description: 'An unexpected error occurred while processing your request.',
          suggestion: 'Please try again later. If the problem persists, contact support.',
          errorCode: this.generateErrorCode(),
        };
    }
  }

  /**
   * Format a validation error
   */
  formatValidationError(message: string, field?: string): UserErrorMessage {
    const fieldText = field ? ` for ${field}` : '';
    return {
      title: 'Invalid Input',
      description: `The provided input${fieldText} is not valid.`,
      suggestion: message || 'Please check your input and try again.',
    };
  }

  /**
   * Format a permission error
   */
  formatPermissionError(resource: string): UserErrorMessage {
    return {
      title: 'Permission Denied',
      description: `You don't have permission to access ${resource}.`,
      suggestion: 'Contact a server administrator if you believe this is an error.',
    };
  }

  /**
   * Format a rate limit error
   */
  formatRateLimitError(retryAfter?: number): UserErrorMessage {
    const waitTime = retryAfter
      ? this.formatWaitTime(retryAfter)
      : 'a moment';

    return {
      title: 'Too Many Requests',
      description: 'You are using commands too quickly.',
      suggestion: `Please wait ${waitTime} before trying again.`,
    };
  }

  /**
   * Format a service unavailable error
   */
  formatServiceUnavailableError(service: string): UserErrorMessage {
    return {
      title: 'Service Temporarily Unavailable',
      description: `We're having trouble connecting to ${service}.`,
      suggestion: 'Please try again in a few minutes.',
      errorCode: 'SERVICE_UNAVAILABLE',
    };
  }

  /**
   * Format a custom error
   */
  formatCustomError(
    title: string,
    description: string,
    suggestion?: string
  ): UserErrorMessage {
    return {
      title,
      description,
      suggestion,
    };
  }

  /**
   * Detect error category from error object
   */
  private detectErrorCategory(error: Error): ErrorCategory {
    const message = error.message.toLowerCase();

    if (message.includes('validation') || message.includes('invalid')) {
      return ErrorCategory.VALIDATION;
    }

    if (message.includes('permission') || message.includes('unauthorized') || message.includes('forbidden')) {
      return ErrorCategory.PERMISSION;
    }

    if (message.includes('rate limit') || message.includes('too many')) {
      return ErrorCategory.RATE_LIMIT;
    }

    if (message.includes('unavailable') || message.includes('circuit breaker')) {
      return ErrorCategory.SERVICE_UNAVAILABLE;
    }

    if (message.includes('not found')) {
      return ErrorCategory.NOT_FOUND;
    }

    if (message.includes('timeout') || message.includes('timed out')) {
      return ErrorCategory.TIMEOUT;
    }

    if (message.includes('config')) {
      return ErrorCategory.CONFIGURATION;
    }

    return ErrorCategory.INTERNAL;
  }

  /**
   * Format wait time in human-readable format
   */
  private formatWaitTime(seconds: number): string {
    if (seconds < 60) {
      return `${seconds} second${seconds !== 1 ? 's' : ''}`;
    }

    const minutes = Math.ceil(seconds / 60);
    return `${minutes} minute${minutes !== 1 ? 's' : ''}`;
  }

  /**
   * Generate a unique error code for tracking
   */
  private generateErrorCode(): string {
    const timestamp = Date.now().toString(36);
    const random = Math.random().toString(36).substring(2, 7);
    return `ERR_${timestamp}_${random}`.toUpperCase();
  }

  /**
   * Format error message as Discord embed-friendly text
   */
  formatAsDiscordMessage(errorMessage: UserErrorMessage): string {
    const lines: string[] = [
      `**${errorMessage.title}**`,
      '',
      errorMessage.description,
    ];

    if (errorMessage.suggestion) {
      lines.push('', `💡 ${errorMessage.suggestion}`);
    }

    if (errorMessage.errorCode) {
      lines.push('', `Error Code: \`${errorMessage.errorCode}\``);
    }

    return lines.join('\n');
  }
}

export default new UserErrorFormatter();
