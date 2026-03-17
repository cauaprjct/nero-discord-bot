import userErrorFormatter from '../../../src/resilience/UserErrorFormatter';
import { ErrorCategory } from '../../../src/resilience/interfaces/IUserErrorFormatter';

describe('UserErrorFormatter', () => {
  describe('Error Detection', () => {
    it('should detect validation errors', () => {
      const error = new Error('Validation failed: invalid input');
      const result = userErrorFormatter.formatError(error);

      expect(result.title).toBe('Invalid Input');
      expect(result.description).toContain('not valid');
    });

    it('should detect permission errors', () => {
      const error = new Error('Permission denied: unauthorized access');
      const result = userErrorFormatter.formatError(error);

      expect(result.title).toBe('Permission Denied');
      expect(result.description).toContain('permission');
    });

    it('should detect rate limit errors', () => {
      const error = new Error('Rate limit exceeded');
      const result = userErrorFormatter.formatError(error);

      expect(result.title).toBe('Too Many Requests');
      expect(result.description).toContain('too quickly');
    });

    it('should detect service unavailable errors', () => {
      const error = new Error('Service unavailable');
      const result = userErrorFormatter.formatError(error);

      expect(result.title).toBe('Service Temporarily Unavailable');
      expect(result.errorCode).toBe('SERVICE_UNAVAILABLE');
    });

    it('should detect circuit breaker errors', () => {
      const error = new Error('Circuit breaker is OPEN');
      const result = userErrorFormatter.formatError(error);

      expect(result.title).toBe('Service Temporarily Unavailable');
    });

    it('should detect not found errors', () => {
      const error = new Error('Resource not found');
      const result = userErrorFormatter.formatError(error);

      expect(result.title).toBe('Not Found');
    });

    it('should detect timeout errors', () => {
      const error = new Error('Request timed out');
      const result = userErrorFormatter.formatError(error);

      expect(result.title).toBe('Request Timeout');
    });
  });

  describe('Category-Specific Formatting', () => {
    it('should format validation errors', () => {
      const result = userErrorFormatter.formatValidationError('Field is required', 'email');

      expect(result.title).toBe('Invalid Input');
      expect(result.description).toContain('email');
      expect(result.suggestion).toBe('Field is required');
    });

    it('should format permission errors', () => {
      const result = userErrorFormatter.formatPermissionError('admin panel');

      expect(result.title).toBe('Permission Denied');
      expect(result.description).toContain('admin panel');
      expect(result.suggestion).toContain('administrator');
    });

    it('should format rate limit errors without retry time', () => {
      const result = userErrorFormatter.formatRateLimitError();

      expect(result.title).toBe('Too Many Requests');
      expect(result.suggestion).toContain('a moment');
    });

    it('should format rate limit errors with retry time in seconds', () => {
      const result = userErrorFormatter.formatRateLimitError(30);

      expect(result.title).toBe('Too Many Requests');
      expect(result.suggestion).toContain('30 seconds');
    });

    it('should format rate limit errors with retry time in minutes', () => {
      const result = userErrorFormatter.formatRateLimitError(120);

      expect(result.title).toBe('Too Many Requests');
      expect(result.suggestion).toContain('2 minutes');
    });

    it('should format service unavailable errors', () => {
      const result = userErrorFormatter.formatServiceUnavailableError('AI service');

      expect(result.title).toBe('Service Temporarily Unavailable');
      expect(result.description).toContain('AI service');
      expect(result.errorCode).toBe('SERVICE_UNAVAILABLE');
    });

    it('should format custom errors', () => {
      const result = userErrorFormatter.formatCustomError(
        'Custom Title',
        'Custom description',
        'Custom suggestion'
      );

      expect(result.title).toBe('Custom Title');
      expect(result.description).toBe('Custom description');
      expect(result.suggestion).toBe('Custom suggestion');
    });
  });

  describe('Explicit Category Formatting', () => {
    it('should use explicit category over detection', () => {
      const error = new Error('Some error');
      const result = userErrorFormatter.formatError(error, ErrorCategory.RATE_LIMIT);

      expect(result.title).toBe('Too Many Requests');
    });

    it('should format NOT_FOUND category', () => {
      const error = new Error('Error');
      const result = userErrorFormatter.formatError(error, ErrorCategory.NOT_FOUND);

      expect(result.title).toBe('Not Found');
    });

    it('should format TIMEOUT category', () => {
      const error = new Error('Error');
      const result = userErrorFormatter.formatError(error, ErrorCategory.TIMEOUT);

      expect(result.title).toBe('Request Timeout');
    });

    it('should format CONFIGURATION category', () => {
      const error = new Error('Error');
      const result = userErrorFormatter.formatError(error, ErrorCategory.CONFIGURATION);

      expect(result.title).toBe('Configuration Error');
      expect(result.suggestion).toContain('administrator');
    });

    it('should format INTERNAL category', () => {
      const error = new Error('Error');
      const result = userErrorFormatter.formatError(error, ErrorCategory.INTERNAL);

      expect(result.title).toBe('Something Went Wrong');
      expect(result.errorCode).toBeDefined();
    });
  });

  describe('Error Code Generation', () => {
    it('should generate unique error codes', () => {
      const error = new Error('Internal error');
      const result1 = userErrorFormatter.formatError(error, ErrorCategory.INTERNAL);
      const result2 = userErrorFormatter.formatError(error, ErrorCategory.INTERNAL);

      expect(result1.errorCode).toBeDefined();
      expect(result2.errorCode).toBeDefined();
      expect(result1.errorCode).not.toBe(result2.errorCode);
    });

    it('should generate error codes in correct format', () => {
      const error = new Error('Internal error');
      const result = userErrorFormatter.formatError(error, ErrorCategory.INTERNAL);

      expect(result.errorCode).toMatch(/^ERR_[A-Z0-9_]+$/);
    });
  });

  describe('Discord Message Formatting', () => {
    it('should format as Discord message with all fields', () => {
      const errorMessage = {
        title: 'Test Error',
        description: 'This is a test error',
        suggestion: 'Try again later',
        errorCode: 'ERR_TEST_123',
      };

      const message = userErrorFormatter.formatAsDiscordMessage(errorMessage);

      expect(message).toContain('**Test Error**');
      expect(message).toContain('This is a test error');
      expect(message).toContain('💡 Try again later');
      expect(message).toContain('`ERR_TEST_123`');
    });

    it('should format without suggestion', () => {
      const errorMessage = {
        title: 'Test Error',
        description: 'This is a test error',
      };

      const message = userErrorFormatter.formatAsDiscordMessage(errorMessage);

      expect(message).toContain('**Test Error**');
      expect(message).toContain('This is a test error');
      expect(message).not.toContain('💡');
    });

    it('should format without error code', () => {
      const errorMessage = {
        title: 'Test Error',
        description: 'This is a test error',
        suggestion: 'Try again',
      };

      const message = userErrorFormatter.formatAsDiscordMessage(errorMessage);

      expect(message).toContain('**Test Error**');
      expect(message).toContain('💡 Try again');
      expect(message).not.toContain('Error Code:');
    });
  });

  describe('Technical Details Hiding', () => {
    it('should not expose stack traces', () => {
      const error = new Error('Internal error');
      error.stack = 'Error: Internal error\n    at Object.<anonymous> (/path/to/file.js:10:15)';

      const result = userErrorFormatter.formatError(error);

      expect(result.description).not.toContain('at Object');
      expect(result.description).not.toContain('/path/to/file');
    });

    it('should not expose technical error messages', () => {
      const error = new Error('ECONNREFUSED: Connection refused at TCPConnectWrap.afterConnect');
      const result = userErrorFormatter.formatError(error);

      expect(result.description).not.toContain('ECONNREFUSED');
      expect(result.description).not.toContain('TCPConnectWrap');
    });

    it('should provide generic message for internal errors', () => {
      const error = new Error('TypeError: Cannot read property "foo" of undefined');
      const result = userErrorFormatter.formatError(error, ErrorCategory.INTERNAL);

      expect(result.title).toBe('Something Went Wrong');
      expect(result.description).toContain('unexpected error');
      expect(result.description).not.toContain('TypeError');
      expect(result.description).not.toContain('undefined');
    });
  });

  describe('Helpful Suggestions', () => {
    it('should provide actionable suggestions', () => {
      const validationResult = userErrorFormatter.formatValidationError('Email format is invalid');
      expect(validationResult.suggestion).toBeTruthy();

      const permissionResult = userErrorFormatter.formatPermissionError('resource');
      expect(permissionResult.suggestion).toContain('administrator');

      const rateLimitResult = userErrorFormatter.formatRateLimitError(30);
      expect(rateLimitResult.suggestion).toContain('wait');

      const serviceResult = userErrorFormatter.formatServiceUnavailableError('service');
      expect(serviceResult.suggestion).toContain('try again');
    });
  });
});
