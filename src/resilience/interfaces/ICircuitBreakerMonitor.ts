import { CircuitBreakerStatus } from '../CircuitBreaker';

/**
 * Circuit Breaker Monitor Interface
 *
 * Provides monitoring and management of circuit breakers across the system.
 * Allows tracking the health of external service integrations.
 *
 * **Validates: Requirements 20.5**
 */
export interface ICircuitBreakerMonitor {
  /**
   * Register a circuit breaker for monitoring
   */
  registerCircuitBreaker(name: string, circuitBreaker: unknown): void;

  /**
   * Get status of a specific circuit breaker
   */
  getCircuitBreakerStatus(name: string): CircuitBreakerStatus | null;

  /**
   * Get status of all circuit breakers
   */
  getAllCircuitBreakerStatuses(): Record<string, CircuitBreakerStatus>;

  /**
   * Check if all circuit breakers are healthy
   */
  areAllCircuitBreakersHealthy(): boolean;

  /**
   * Get list of unhealthy circuit breakers
   */
  getUnhealthyCircuitBreakers(): string[];

  /**
   * Manually reset a circuit breaker
   */
  resetCircuitBreaker(name: string): void;
}
