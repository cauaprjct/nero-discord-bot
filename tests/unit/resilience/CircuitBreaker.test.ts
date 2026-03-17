import { CircuitBreaker, CircuitState } from '../../../src/resilience/CircuitBreaker';

describe('CircuitBreaker', () => {
  describe('Basic Operation', () => {
    it('should start in CLOSED state', () => {
      const cb = new CircuitBreaker({
        failureThreshold: 3,
        successThreshold: 2,
        timeout: 1000,
        halfOpenRequests: 1,
      });

      expect(cb.getState()).toBe(CircuitState.CLOSED);
      expect(cb.isHealthy()).toBe(true);
    });

    it('should execute function successfully in CLOSED state', async () => {
      const cb = new CircuitBreaker({
        failureThreshold: 3,
        successThreshold: 2,
        timeout: 1000,
        halfOpenRequests: 1,
      });

      const result = await cb.execute(async () => 'success');
      expect(result).toBe('success');
      expect(cb.getState()).toBe(CircuitState.CLOSED);
    });

    it('should reset failure count on success', async () => {
      const cb = new CircuitBreaker({
        failureThreshold: 3,
        successThreshold: 2,
        timeout: 1000,
        halfOpenRequests: 1,
      });

      // Fail once
      try {
        await cb.execute(async () => {
          throw new Error('fail');
        });
      } catch {}

      const statusAfterFailure = cb.getStatus();
      expect(statusAfterFailure.failureCount).toBe(1);

      // Succeed
      await cb.execute(async () => 'success');

      const statusAfterSuccess = cb.getStatus();
      expect(statusAfterSuccess.failureCount).toBe(0);
    });
  });

  describe('State Transitions', () => {
    it('should open circuit after reaching failure threshold', async () => {
      const cb = new CircuitBreaker({
        failureThreshold: 3,
        successThreshold: 2,
        timeout: 1000,
        halfOpenRequests: 1,
      });

      // Fail 3 times
      for (let i = 0; i < 3; i++) {
        try {
          await cb.execute(async () => {
            throw new Error('fail');
          });
        } catch {}
      }

      expect(cb.getState()).toBe(CircuitState.OPEN);
      expect(cb.isHealthy()).toBe(false);
    });

    it('should block requests when circuit is OPEN', async () => {
      const cb = new CircuitBreaker({
        failureThreshold: 2,
        successThreshold: 2,
        timeout: 1000,
        halfOpenRequests: 1,
      });

      // Open the circuit
      for (let i = 0; i < 2; i++) {
        try {
          await cb.execute(async () => {
            throw new Error('fail');
          });
        } catch {}
      }

      // Try to execute - should be blocked
      await expect(
        cb.execute(async () => 'success')
      ).rejects.toThrow('Circuit breaker is OPEN');
    });

    it('should transition to HALF_OPEN after timeout', async () => {
      const cb = new CircuitBreaker({
        failureThreshold: 2,
        successThreshold: 2,
        timeout: 100, // Short timeout for testing
        halfOpenRequests: 1,
      });

      // Open the circuit
      for (let i = 0; i < 2; i++) {
        try {
          await cb.execute(async () => {
            throw new Error('fail');
          });
        } catch {}
      }

      expect(cb.getState()).toBe(CircuitState.OPEN);

      // Wait for timeout
      await new Promise((resolve) => setTimeout(resolve, 150));

      // Next request should transition to HALF_OPEN
      try {
        await cb.execute(async () => 'success');
      } catch {}

      expect(cb.getState()).toBe(CircuitState.HALF_OPEN);
    });

    it('should close circuit after successful requests in HALF_OPEN', async () => {
      const cb = new CircuitBreaker({
        failureThreshold: 2,
        successThreshold: 2,
        timeout: 100,
        halfOpenRequests: 2,
      });

      // Open the circuit
      for (let i = 0; i < 2; i++) {
        try {
          await cb.execute(async () => {
            throw new Error('fail');
          });
        } catch {}
      }

      // Wait for timeout
      await new Promise((resolve) => setTimeout(resolve, 150));

      // Succeed twice to close circuit
      await cb.execute(async () => 'success');
      expect(cb.getState()).toBe(CircuitState.HALF_OPEN);

      await cb.execute(async () => 'success');
      expect(cb.getState()).toBe(CircuitState.CLOSED);
    });

    it('should reopen circuit on failure in HALF_OPEN', async () => {
      const cb = new CircuitBreaker({
        failureThreshold: 2,
        successThreshold: 2,
        timeout: 100,
        halfOpenRequests: 1,
      });

      // Open the circuit
      for (let i = 0; i < 2; i++) {
        try {
          await cb.execute(async () => {
            throw new Error('fail');
          });
        } catch {}
      }

      // Wait for timeout
      await new Promise((resolve) => setTimeout(resolve, 150));

      // Fail in HALF_OPEN - should reopen
      try {
        await cb.execute(async () => {
          throw new Error('fail');
        });
      } catch {}

      expect(cb.getState()).toBe(CircuitState.OPEN);
    });
  });

  describe('Status and Monitoring', () => {
    it('should provide accurate status information', async () => {
      const cb = new CircuitBreaker({
        failureThreshold: 3,
        successThreshold: 2,
        timeout: 1000,
        halfOpenRequests: 1,
      });

      // Initial status
      let status = cb.getStatus();
      expect(status.state).toBe(CircuitState.CLOSED);
      expect(status.failureCount).toBe(0);
      expect(status.successCount).toBe(0);

      // After failure
      try {
        await cb.execute(async () => {
          throw new Error('fail');
        });
      } catch {}

      status = cb.getStatus();
      expect(status.failureCount).toBe(1);
      expect(status.lastFailureTime).toBeDefined();

      // After success
      await cb.execute(async () => 'success');

      status = cb.getStatus();
      expect(status.failureCount).toBe(0);
      expect(status.successCount).toBe(1);
    });

    it('should track state change timestamp', async () => {
      const cb = new CircuitBreaker({
        failureThreshold: 2,
        successThreshold: 2,
        timeout: 1000,
        halfOpenRequests: 1,
      });

      const initialTimestamp = cb.getStatus().lastStateChange;

      // Small delay to ensure timestamp difference
      await new Promise((resolve) => setTimeout(resolve, 10));

      // Open the circuit
      for (let i = 0; i < 2; i++) {
        try {
          await cb.execute(async () => {
            throw new Error('fail');
          });
        } catch {}
      }

      const openTimestamp = cb.getStatus().lastStateChange;
      expect(openTimestamp).toBeGreaterThan(initialTimestamp);
    });
  });

  describe('Manual Reset', () => {
    it('should reset circuit breaker to initial state', async () => {
      const cb = new CircuitBreaker({
        failureThreshold: 2,
        successThreshold: 2,
        timeout: 1000,
        halfOpenRequests: 1,
      });

      // Open the circuit
      for (let i = 0; i < 2; i++) {
        try {
          await cb.execute(async () => {
            throw new Error('fail');
          });
        } catch {}
      }

      expect(cb.getState()).toBe(CircuitState.OPEN);

      // Reset
      cb.reset();

      const status = cb.getStatus();
      expect(status.state).toBe(CircuitState.CLOSED);
      expect(status.failureCount).toBe(0);
      expect(status.successCount).toBe(0);
      expect(cb.isHealthy()).toBe(true);
    });
  });

  describe('Configuration', () => {
    it('should respect custom failure threshold', async () => {
      const cb = new CircuitBreaker({
        failureThreshold: 5,
        successThreshold: 2,
        timeout: 1000,
        halfOpenRequests: 1,
      });

      // Fail 4 times - should not open
      for (let i = 0; i < 4; i++) {
        try {
          await cb.execute(async () => {
            throw new Error('fail');
          });
        } catch {}
      }

      expect(cb.getState()).toBe(CircuitState.CLOSED);

      // Fail once more - should open
      try {
        await cb.execute(async () => {
          throw new Error('fail');
        });
      } catch {}

      expect(cb.getState()).toBe(CircuitState.OPEN);
    });

    it('should respect custom success threshold', async () => {
      const cb = new CircuitBreaker({
        failureThreshold: 2,
        successThreshold: 3,
        timeout: 100,
        halfOpenRequests: 3,
      });

      // Open the circuit
      for (let i = 0; i < 2; i++) {
        try {
          await cb.execute(async () => {
            throw new Error('fail');
          });
        } catch {}
      }

      // Wait for timeout
      await new Promise((resolve) => setTimeout(resolve, 150));

      // Succeed twice - should still be HALF_OPEN
      await cb.execute(async () => 'success');
      await cb.execute(async () => 'success');
      expect(cb.getState()).toBe(CircuitState.HALF_OPEN);

      // Succeed once more - should close
      await cb.execute(async () => 'success');
      expect(cb.getState()).toBe(CircuitState.CLOSED);
    });

    it('should use custom name in error messages', async () => {
      const cb = new CircuitBreaker({
        failureThreshold: 1,
        successThreshold: 2,
        timeout: 1000,
        halfOpenRequests: 1,
        name: 'TestService',
      });

      // Open the circuit
      try {
        await cb.execute(async () => {
          throw new Error('fail');
        });
      } catch {}

      // Try to execute - error should include name
      await expect(
        cb.execute(async () => 'success')
      ).rejects.toThrow('TestService');
    });
  });
});
