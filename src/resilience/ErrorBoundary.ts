import logger from '../utils/logger';

/**
 * Error boundary result
 */
export interface ErrorBoundaryResult<T> {
  success: boolean;
  data?: T;
  error?: Error;
  fallbackUsed: boolean;
}

/**
 * Error boundary configuration
 */
export interface ErrorBoundaryConfig<T> {
  moduleName: string;
  fallback?: () => T | Promise<T>;
  onError?: (error: Error) => void;
  degradedMode?: boolean;
}

/**
 * Error Boundary
 *
 * Isolates module failures to prevent cascading errors.
 * Provides fallback mechanisms and degraded mode operation.
 *
 * **Validates: Requirements 20.1, 20.2**
 */
export class ErrorBoundary {
  /**
   * Execute a function with error boundary protection
   */
  static async execute<T>(
    fn: () => Promise<T>,
    config: ErrorBoundaryConfig<T>
  ): Promise<ErrorBoundaryResult<T>> {
    try {
      const data = await fn();
      return {
        success: true,
        data,
        fallbackUsed: false,
      };
    } catch (error) {
      const err = error instanceof Error ? error : new Error(String(error));

      logger.error(`Error boundary caught error in ${config.moduleName}`, {
        module: config.moduleName,
        error: err.message,
        stack: err.stack,
      });

      // Call custom error handler if provided
      if (config.onError) {
        try {
          config.onError(err);
        } catch (handlerError) {
          logger.error('Error in error boundary handler', {
            module: config.moduleName,
            error: handlerError,
          });
        }
      }

      // Try fallback if available
      if (config.fallback) {
        try {
          const fallbackData = await config.fallback();
          logger.info(`Error boundary using fallback for ${config.moduleName}`);
          return {
            success: true,
            data: fallbackData,
            error: err,
            fallbackUsed: true,
          };
        } catch (fallbackError) {
          logger.error(`Error boundary fallback failed for ${config.moduleName}`, {
            error: fallbackError,
          });
        }
      }

      // Return error result
      return {
        success: false,
        error: err,
        fallbackUsed: false,
      };
    }
  }

  /**
   * Execute a synchronous function with error boundary protection
   */
  static executeSync<T>(
    fn: () => T,
    config: ErrorBoundaryConfig<T>
  ): ErrorBoundaryResult<T> {
    try {
      const data = fn();
      return {
        success: true,
        data,
        fallbackUsed: false,
      };
    } catch (error) {
      const err = error instanceof Error ? error : new Error(String(error));

      logger.error(`Error boundary caught error in ${config.moduleName}`, {
        module: config.moduleName,
        error: err.message,
        stack: err.stack,
      });

      // Call custom error handler if provided
      if (config.onError) {
        try {
          config.onError(err);
        } catch (handlerError) {
          logger.error('Error in error boundary handler', {
            module: config.moduleName,
            error: handlerError,
          });
        }
      }

      // Try fallback if available
      if (config.fallback) {
        try {
          const fallbackData = config.fallback();
          logger.info(`Error boundary using fallback for ${config.moduleName}`);
          return {
            success: true,
            data: fallbackData as T,
            error: err,
            fallbackUsed: true,
          };
        } catch (fallbackError) {
          logger.error(`Error boundary fallback failed for ${config.moduleName}`, {
            error: fallbackError,
          });
        }
      }

      // Return error result
      return {
        success: false,
        error: err,
        fallbackUsed: false,
      };
    }
  }
}
