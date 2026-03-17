/**
 * Resilience Module
 *
 * Provides error handling and resilience features for the Nero Discord Bot:
 * - Circuit breakers for external APIs
 * - Error boundaries for module isolation
 * - Error notification system
 * - User-friendly error formatting
 *
 * **Validates: Requirements 20.1, 20.2, 20.4, 20.5, 20.6**
 */

// Circuit Breaker
export { CircuitBreaker, CircuitState } from './CircuitBreaker';
export type { CircuitBreakerConfig, CircuitBreakerStatus } from './CircuitBreaker';

// Circuit Breaker Monitor
export { CircuitBreakerMonitor } from './CircuitBreakerMonitor';
export type { ICircuitBreakerMonitor } from './interfaces/ICircuitBreakerMonitor';
export { default as circuitBreakerMonitor } from './CircuitBreakerMonitor';

// Error Boundary
export { ErrorBoundary } from './ErrorBoundary';
export type { ErrorBoundaryResult, ErrorBoundaryConfig } from './ErrorBoundary';

// Error Notifier
export { ErrorNotifier } from './ErrorNotifier';
export type { IErrorNotifier } from './interfaces/IErrorNotifier';
export { ErrorSeverity } from './interfaces/IErrorNotifier';
export type {
  CriticalError,
  ErrorNotificationConfig,
} from './interfaces/IErrorNotifier';
export { default as errorNotifier } from './ErrorNotifier';

// User Error Formatter
export { UserErrorFormatter } from './UserErrorFormatter';
export type { IUserErrorFormatter } from './interfaces/IUserErrorFormatter';
export { ErrorCategory } from './interfaces/IUserErrorFormatter';
export type { UserErrorMessage } from './interfaces/IUserErrorFormatter';
export { default as userErrorFormatter } from './UserErrorFormatter';

// Resilience Manager
export { ResilienceManager } from './ResilienceManager';
export { default as resilienceManager } from './ResilienceManager';
