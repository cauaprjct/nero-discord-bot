import { CircuitBreaker, CircuitBreakerConfig } from './CircuitBreaker';
import circuitBreakerMonitor from './CircuitBreakerMonitor';
import { ErrorBoundary, ErrorBoundaryConfig } from './ErrorBoundary';
import errorNotifier from './ErrorNotifier';
import { ErrorSeverity, CriticalError, ErrorNotificationConfig } from './interfaces/IErrorNotifier';
import userErrorFormatter from './UserErrorFormatter';
import { ErrorCategory } from './interfaces/IUserErrorFormatter';
import logger from '../utils/logger';

/**
 * Resilience Manager
 *
 * Central manager for all resilience features:
 * - Circuit breakers for external APIs
 * - Error boundaries for module isolation
 * - Error notification system
 * - User-friendly error formatting
 *
 * **Validates: Requirements 20.1, 20.2, 20.4, 20.5, 20.6**
 */
export class ResilienceManager {
  private circuitBreakers: Map<string, CircuitBreaker> = new Map();

  /**
   * Create and register a circuit breaker
   */
  createCircuitBreaker(name: string, config: CircuitBreakerConfig): CircuitBreaker {
    const circuitBreaker = new CircuitBreaker({ ...config, name });
    this.circuitBreakers.set(name, circuitBreaker);
    circuitBreakerMonitor.registerCircuitBreaker(name, circuitBreaker);

    logger.info('Circuit breaker created', { name, config });
    return circuitBreaker;
  }

  /**
   * Get an existing circuit breaker
   */
  getCircuitBreaker(name: string): CircuitBreaker | undefined {
    return this.circuitBreakers.get(name);
  }

  /**
   * Execute a function with circuit breaker protection
   */
  async executeWithCircuitBreaker<T>(
    circuitBreakerName: string,
    fn: () => Promise<T>
  ): Promise<T> {
    const circuitBreaker = this.circuitBreakers.get(circuitBreakerName);
    if (!circuitBreaker) {
      throw new Error(`Circuit breaker not found: ${circuitBreakerName}`);
    }

    return circuitBreaker.execute(fn);
  }

  /**
   * Execute a function with error boundary protection
   */
  async executeWithErrorBoundary<T>(
    fn: () => Promise<T>,
    config: ErrorBoundaryConfig<T>
  ) {
    return ErrorBoundary.execute(fn, config);
  }

  /**
   * Configure error notifications for a tenant
   */
  configureErrorNotifications(tenantId: string, config: ErrorNotificationConfig): void {
    errorNotifier.configure(tenantId, config);
  }

  /**
   * Notify about a critical error
   */
  async notifyCriticalError(tenantId: string, error: CriticalError): Promise<void> {
    await errorNotifier.notifyCriticalError(tenantId, error);
  }

  /**
   * Create a critical error from an exception
   */
  createCriticalError(
    module: string,
    error: Error,
    severity: ErrorSeverity = ErrorSeverity.HIGH,
    context?: Record<string, unknown>,
    tenantId?: string
  ): CriticalError {
    return {
      severity,
      module,
      message: error.message,
      error,
      context,
      timestamp: new Date(),
      tenantId,
    };
  }

  /**
   * Format an error for user display
   */
  formatUserError(error: Error, category?: ErrorCategory) {
    return userErrorFormatter.formatError(error, category);
  }

  /**
   * Format error as Discord message
   */
  formatErrorAsDiscordMessage(error: Error, category?: ErrorCategory): string {
    const userError = userErrorFormatter.formatError(error, category);
    return userErrorFormatter.formatAsDiscordMessage(userError);
  }

  /**
   * Get health status of all circuit breakers
   */
  getCircuitBreakerHealth() {
    return {
      healthy: circuitBreakerMonitor.areAllCircuitBreakersHealthy(),
      unhealthy: circuitBreakerMonitor.getUnhealthyCircuitBreakers(),
      statuses: circuitBreakerMonitor.getAllCircuitBreakerStatuses(),
    };
  }

  /**
   * Initialize default circuit breakers for common services
   */
  initializeDefaultCircuitBreakers(): void {
    // Gemini API circuit breaker
    this.createCircuitBreaker('gemini-api', {
      failureThreshold: 5,
      successThreshold: 2,
      timeout: 60000, // 60 seconds
      halfOpenRequests: 1,
      name: 'Gemini API',
    });

    // Discord API circuit breaker
    this.createCircuitBreaker('discord-api', {
      failureThreshold: 5,
      successThreshold: 2,
      timeout: 30000, // 30 seconds
      halfOpenRequests: 1,
      name: 'Discord API',
    });

    // Database circuit breaker
    this.createCircuitBreaker('database', {
      failureThreshold: 3,
      successThreshold: 2,
      timeout: 20000, // 20 seconds
      halfOpenRequests: 1,
      name: 'Database',
    });

    logger.info('Default circuit breakers initialized');
  }
}

export default new ResilienceManager();
