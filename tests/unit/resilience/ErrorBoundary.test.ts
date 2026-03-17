import { ErrorBoundary } from '../../../src/resilience/ErrorBoundary';

describe('ErrorBoundary', () => {
  describe('Successful Execution', () => {
    it('should execute function successfully', async () => {
      const result = await ErrorBoundary.execute(
        async () => 'success',
        { moduleName: 'TestModule' }
      );

      expect(result.success).toBe(true);
      expect(result.data).toBe('success');
      expect(result.fallbackUsed).toBe(false);
      expect(result.error).toBeUndefined();
    });

    it('should execute sync function successfully', () => {
      const result = ErrorBoundary.executeSync(
        () => 42,
        { moduleName: 'TestModule' }
      );

      expect(result.success).toBe(true);
      expect(result.data).toBe(42);
      expect(result.fallbackUsed).toBe(false);
    });
  });

  describe('Error Handling', () => {
    it('should catch and return error', async () => {
      const testError = new Error('Test error');

      const result = await ErrorBoundary.execute(
        async () => {
          throw testError;
        },
        { moduleName: 'TestModule' }
      );

      expect(result.success).toBe(false);
      expect(result.error).toBe(testError);
      expect(result.fallbackUsed).toBe(false);
      expect(result.data).toBeUndefined();
    });

    it('should catch sync errors', () => {
      const testError = new Error('Sync error');

      const result = ErrorBoundary.executeSync(
        () => {
          throw testError;
        },
        { moduleName: 'TestModule' }
      );

      expect(result.success).toBe(false);
      expect(result.error).toBe(testError);
    });

    it('should convert non-Error objects to Error', async () => {
      const result = await ErrorBoundary.execute(
        async () => {
          throw 'string error';
        },
        { moduleName: 'TestModule' }
      );

      expect(result.success).toBe(false);
      expect(result.error).toBeInstanceOf(Error);
      expect(result.error?.message).toBe('string error');
    });
  });

  describe('Fallback Mechanism', () => {
    it('should use fallback on error', async () => {
      const result = await ErrorBoundary.execute(
        async () => {
          throw new Error('Primary failed');
        },
        {
          moduleName: 'TestModule',
          fallback: async () => 'fallback value',
        }
      );

      expect(result.success).toBe(true);
      expect(result.data).toBe('fallback value');
      expect(result.fallbackUsed).toBe(true);
      expect(result.error).toBeDefined();
    });

    it('should use sync fallback', () => {
      const result = ErrorBoundary.executeSync(
        () => {
          throw new Error('Primary failed');
        },
        {
          moduleName: 'TestModule',
          fallback: () => 'fallback value',
        }
      );

      expect(result.success).toBe(true);
      expect(result.data).toBe('fallback value');
      expect(result.fallbackUsed).toBe(true);
    });

    it('should handle fallback failure', async () => {
      const primaryError = new Error('Primary failed');
      const fallbackError = new Error('Fallback failed');

      const result = await ErrorBoundary.execute(
        async () => {
          throw primaryError;
        },
        {
          moduleName: 'TestModule',
          fallback: async () => {
            throw fallbackError;
          },
        }
      );

      expect(result.success).toBe(false);
      expect(result.error).toBe(primaryError);
      expect(result.fallbackUsed).toBe(false);
    });

    it('should not use fallback on success', async () => {
      const fallbackCalled = jest.fn();

      const result = await ErrorBoundary.execute(
        async () => 'success',
        {
          moduleName: 'TestModule',
          fallback: async () => {
            fallbackCalled();
            return 'fallback';
          },
        }
      );

      expect(result.success).toBe(true);
      expect(result.data).toBe('success');
      expect(result.fallbackUsed).toBe(false);
      expect(fallbackCalled).not.toHaveBeenCalled();
    });
  });

  describe('Error Handler Callback', () => {
    it('should call onError callback on error', async () => {
      const onError = jest.fn();
      const testError = new Error('Test error');

      await ErrorBoundary.execute(
        async () => {
          throw testError;
        },
        {
          moduleName: 'TestModule',
          onError,
        }
      );

      expect(onError).toHaveBeenCalledWith(testError);
    });

    it('should call onError even when fallback succeeds', async () => {
      const onError = jest.fn();
      const testError = new Error('Test error');

      const result = await ErrorBoundary.execute(
        async () => {
          throw testError;
        },
        {
          moduleName: 'TestModule',
          fallback: async () => 'fallback',
          onError,
        }
      );

      expect(result.success).toBe(true);
      expect(result.fallbackUsed).toBe(true);
      expect(onError).toHaveBeenCalledWith(testError);
    });

    it('should handle errors in onError callback', async () => {
      const onError = jest.fn(() => {
        throw new Error('Handler error');
      });

      const result = await ErrorBoundary.execute(
        async () => {
          throw new Error('Primary error');
        },
        {
          moduleName: 'TestModule',
          onError,
        }
      );

      // Should still return the primary error
      expect(result.success).toBe(false);
      expect(result.error?.message).toBe('Primary error');
      expect(onError).toHaveBeenCalled();
    });
  });

  describe('Module Isolation', () => {
    it('should isolate errors from different modules', async () => {
      const module1Result = await ErrorBoundary.execute(
        async () => {
          throw new Error('Module 1 error');
        },
        { moduleName: 'Module1' }
      );

      const module2Result = await ErrorBoundary.execute(
        async () => 'Module 2 success',
        { moduleName: 'Module2' }
      );

      expect(module1Result.success).toBe(false);
      expect(module2Result.success).toBe(true);
      expect(module2Result.data).toBe('Module 2 success');
    });

    it('should allow different fallbacks per module', async () => {
      const module1Result = await ErrorBoundary.execute(
        async () => {
          throw new Error('Error');
        },
        {
          moduleName: 'Module1',
          fallback: async () => 'Module 1 fallback',
        }
      );

      const module2Result = await ErrorBoundary.execute(
        async () => {
          throw new Error('Error');
        },
        {
          moduleName: 'Module2',
          fallback: async () => 'Module 2 fallback',
        }
      );

      expect(module1Result.data).toBe('Module 1 fallback');
      expect(module2Result.data).toBe('Module 2 fallback');
    });
  });

  describe('Complex Data Types', () => {
    it('should handle object return types', async () => {
      const data = { id: 1, name: 'test' };

      const result = await ErrorBoundary.execute(
        async () => data,
        { moduleName: 'TestModule' }
      );

      expect(result.success).toBe(true);
      expect(result.data).toEqual(data);
    });

    it('should handle array return types', async () => {
      const data = [1, 2, 3];

      const result = await ErrorBoundary.execute(
        async () => data,
        { moduleName: 'TestModule' }
      );

      expect(result.success).toBe(true);
      expect(result.data).toEqual(data);
    });

    it('should handle null and undefined', async () => {
      const nullResult = await ErrorBoundary.execute(
        async () => null,
        { moduleName: 'TestModule' }
      );

      const undefinedResult = await ErrorBoundary.execute(
        async () => undefined,
        { moduleName: 'TestModule' }
      );

      expect(nullResult.success).toBe(true);
      expect(nullResult.data).toBeNull();

      expect(undefinedResult.success).toBe(true);
      expect(undefinedResult.data).toBeUndefined();
    });
  });
});
