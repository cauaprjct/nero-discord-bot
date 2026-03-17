import { ICircuitBreakerMonitor } from './interfaces/ICircuitBreakerMonitor';
import { CircuitBreaker, CircuitBreakerStatus } from './CircuitBreaker';
import logger from '../utils/logger';

/**
 * Circuit Breaker Monitor Implementation
 *
 * Centralized monitoring of all circuit breakers in the system.
 * Provides visibility into the health of external service integrations.
 *
 * **Validates: Requirements 20.5**
 */
export class CircuitBreakerMonitor implements ICircuitBreakerMonitor {
  private circuitBreakers: Map<string, CircuitBreaker> = new Map();

  /**
   * Register a circuit breaker for monitoring
   */
  registerCircuitBreaker(name: string, circuitBreaker: CircuitBreaker): void {
    this.circuitBreakers.set(name, circuitBreaker);
    logger.info('Circuit breaker registered for monitoring', { name });
  }

  /**
   * Get status of a specific circuit breaker
   */
  getCircuitBreakerStatus(name: string): CircuitBreakerStatus | null {
    const circuitBreaker = this.circuitBreakers.get(name);
    if (!circuitBreaker) {
      return null;
    }
    return circuitBreaker.getStatus();
  }

  /**
   * Get status of all circuit breakers
   */
  getAllCircuitBreakerStatuses(): Record<string, CircuitBreakerStatus> {
    const statuses: Record<string, CircuitBreakerStatus> = {};

    for (const [name, circuitBreaker] of this.circuitBreakers.entries()) {
      statuses[name] = circuitBreaker.getStatus();
    }

    return statuses;
  }

  /**
   * Check if all circuit breakers are healthy
   */
  areAllCircuitBreakersHealthy(): boolean {
    for (const circuitBreaker of this.circuitBreakers.values()) {
      if (!circuitBreaker.isHealthy()) {
        return false;
      }
    }
    return true;
  }

  /**
   * Get list of unhealthy circuit breakers
   */
  getUnhealthyCircuitBreakers(): string[] {
    const unhealthy: string[] = [];

    for (const [name, circuitBreaker] of this.circuitBreakers.entries()) {
      if (!circuitBreaker.isHealthy()) {
        unhealthy.push(name);
      }
    }

    return unhealthy;
  }

  /**
   * Manually reset a circuit breaker
   */
  resetCircuitBreaker(name: string): void {
    const circuitBreaker = this.circuitBreakers.get(name);
    if (!circuitBreaker) {
      throw new Error(`Circuit breaker not found: ${name}`);
    }

    circuitBreaker.reset();
    logger.info('Circuit breaker manually reset', { name });
  }
}

export default new CircuitBreakerMonitor();
