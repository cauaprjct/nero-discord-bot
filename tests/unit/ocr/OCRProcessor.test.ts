import { OCRProcessor } from '../../../src/ocr/OCRProcessor';
import { TenantId } from '../../../src/types';

// Mock dependencies
jest.mock('../../../src/utils/logger', () => ({
  info: jest.fn(),
  warn: jest.fn(),
  error: jest.fn(),
  debug: jest.fn(),
}));

jest.mock('../../../src/config', () => ({
  default: {
    gemini: {
      apiKey: 'test-api-key',
    },
  },
}));

// Mock Google Generative AI
const mockGenerateContent = jest.fn();
jest.mock('@google/generative-ai', () => ({
  GoogleGenerativeAI: jest.fn().mockImplementation(() => ({
    getGenerativeModel: jest.fn().mockReturnValue({
      generateContent: mockGenerateContent,
    }),
  })),
}));

// Mock fetch
global.fetch = jest.fn();

describe('OCRProcessor', () => {
  let ocrProcessor: OCRProcessor;
  const testTenantId: TenantId = 'test-tenant-123';
  const testImageUrl = 'https://example.com/test-image.png';

  beforeEach(() => {
    jest.clearAllMocks();
    ocrProcessor = new OCRProcessor();
  });

  describe('validateImage', () => {
    it('should validate PNG format', async () => {
      (global.fetch as jest.Mock).mockResolvedValueOnce({
        ok: true,
        headers: {
          get: (key: string) => {
            if (key === 'content-type') return 'image/png';
            if (key === 'content-length') return '1000000'; // 1MB
            return null;
          },
        },
      });

      const result = await ocrProcessor.validateImage(testImageUrl);

      expect(result.isValid).toBe(true);
      expect(result.format).toBe('image/png');
      expect(result.size).toBe(1000000);
      expect(result.error).toBeUndefined();
    });

    it('should validate JPEG format', async () => {
      (global.fetch as jest.Mock).mockResolvedValueOnce({
        ok: true,
        headers: {
          get: (key: string) => {
            if (key === 'content-type') return 'image/jpeg';
            if (key === 'content-length') return '500000';
            return null;
          },
        },
      });

      const result = await ocrProcessor.validateImage(testImageUrl);

      expect(result.isValid).toBe(true);
      expect(result.format).toBe('image/jpeg');
    });

    it('should validate GIF format', async () => {
      (global.fetch as jest.Mock).mockResolvedValueOnce({
        ok: true,
        headers: {
          get: (key: string) => {
            if (key === 'content-type') return 'image/gif';
            if (key === 'content-length') return '500000';
            return null;
          },
        },
      });

      const result = await ocrProcessor.validateImage(testImageUrl);

      expect(result.isValid).toBe(true);
      expect(result.format).toBe('image/gif');
    });

    it('should validate WEBP format', async () => {
      (global.fetch as jest.Mock).mockResolvedValueOnce({
        ok: true,
        headers: {
          get: (key: string) => {
            if (key === 'content-type') return 'image/webp';
            if (key === 'content-length') return '500000';
            return null;
          },
        },
      });

      const result = await ocrProcessor.validateImage(testImageUrl);

      expect(result.isValid).toBe(true);
      expect(result.format).toBe('image/webp');
    });

    it('should reject unsupported format', async () => {
      (global.fetch as jest.Mock).mockResolvedValueOnce({
        ok: true,
        headers: {
          get: (key: string) => {
            if (key === 'content-type') return 'image/bmp';
            if (key === 'content-length') return '500000';
            return null;
          },
        },
      });

      const result = await ocrProcessor.validateImage(testImageUrl);

      expect(result.isValid).toBe(false);
      expect(result.format).toBe('image/bmp');
      expect(result.error).toContain('Unsupported image format');
    });

    it('should reject image exceeding size limit', async () => {
      const largeSize = 11 * 1024 * 1024; // 11MB
      (global.fetch as jest.Mock).mockResolvedValueOnce({
        ok: true,
        headers: {
          get: (key: string) => {
            if (key === 'content-type') return 'image/png';
            if (key === 'content-length') return largeSize.toString();
            return null;
          },
        },
      });

      const result = await ocrProcessor.validateImage(testImageUrl);

      expect(result.isValid).toBe(false);
      expect(result.size).toBe(largeSize);
      expect(result.error).toContain('exceeds maximum allowed size');
    });

    it('should handle fetch errors', async () => {
      (global.fetch as jest.Mock).mockRejectedValueOnce(new Error('Network error'));

      const result = await ocrProcessor.validateImage(testImageUrl);

      expect(result.isValid).toBe(false);
      expect(result.error).toContain('Failed to validate image');
    });

    it('should handle HTTP errors', async () => {
      (global.fetch as jest.Mock).mockResolvedValueOnce({
        ok: false,
        statusText: 'Not Found',
      });

      const result = await ocrProcessor.validateImage(testImageUrl);

      expect(result.isValid).toBe(false);
      expect(result.error).toContain('Failed to fetch image');
    });
  });

  describe('extractText', () => {
    beforeEach(() => {
      // Mock successful validation
      (global.fetch as jest.Mock).mockImplementation((_url, options) => {
        if (options?.method === 'HEAD') {
          return Promise.resolve({
            ok: true,
            headers: {
              get: (key: string) => {
                if (key === 'content-type') return 'image/png';
                if (key === 'content-length') return '1000000';
                return null;
              },
            },
          });
        }
        // Full fetch for image data
        return Promise.resolve({
          ok: true,
          headers: {
            get: (key: string) => (key === 'content-type' ? 'image/png' : null),
          },
          arrayBuffer: () => Promise.resolve(new ArrayBuffer(100)),
        });
      });
    });

    it('should extract text with high confidence', async () => {
      const mockResponse = {
        text: 'Hello World',
        language: 'en',
        confidence: 0.95,
      };

      mockGenerateContent.mockResolvedValueOnce({
        response: {
          text: () => JSON.stringify(mockResponse),
        },
      });

      const result = await ocrProcessor.extractText(testTenantId, testImageUrl);

      expect(result.text).toBe('Hello World');
      expect(result.confidence).toBe(0.95);
      expect(result.language).toBe('en');
      expect(mockGenerateContent).toHaveBeenCalledTimes(1);
    });

    it('should handle JSON wrapped in markdown code blocks', async () => {
      const mockResponse = {
        text: 'Test Text',
        confidence: 0.85,
      };

      mockGenerateContent.mockResolvedValueOnce({
        response: {
          text: () => `\`\`\`json\n${JSON.stringify(mockResponse)}\n\`\`\``,
        },
      });

      const result = await ocrProcessor.extractText(testTenantId, testImageUrl);

      expect(result.text).toBe('Test Text');
      expect(result.confidence).toBe(0.85);
    });

    it('should handle response with regions', async () => {
      const mockResponse = {
        text: 'Line 1\nLine 2',
        confidence: 0.9,
        language: 'en',
        regions: [
          { text: 'Line 1', confidence: 0.92 },
          { text: 'Line 2', confidence: 0.88 },
        ],
      };

      mockGenerateContent.mockResolvedValueOnce({
        response: {
          text: () => JSON.stringify(mockResponse),
        },
      });

      const result = await ocrProcessor.extractText(testTenantId, testImageUrl);

      expect(result.text).toBe('Line 1\nLine 2');
      expect(result.boundingBoxes).toHaveLength(2);
      expect(result.boundingBoxes![0].text).toBe('Line 1');
      expect(result.boundingBoxes![1].text).toBe('Line 2');
    });

    it('should handle low confidence results', async () => {
      const mockResponse = {
        text: 'Unclear text',
        confidence: 0.65,
      };

      mockGenerateContent.mockResolvedValueOnce({
        response: {
          text: () => JSON.stringify(mockResponse),
        },
      });

      const result = await ocrProcessor.extractText(testTenantId, testImageUrl);

      expect(result.text).toBe('Unclear text');
      expect(result.confidence).toBe(0.65);
      // Should still return result even with low confidence
    });

    it('should handle empty text extraction', async () => {
      const mockResponse = {
        text: '',
        confidence: 0,
      };

      mockGenerateContent.mockResolvedValueOnce({
        response: {
          text: () => JSON.stringify(mockResponse),
        },
      });

      const result = await ocrProcessor.extractText(testTenantId, testImageUrl);

      expect(result.text).toBe('');
      expect(result.confidence).toBe(0);
    });

    it('should handle non-JSON response gracefully', async () => {
      mockGenerateContent.mockResolvedValueOnce({
        response: {
          text: () => 'This is plain text, not JSON',
        },
      });

      const result = await ocrProcessor.extractText(testTenantId, testImageUrl);

      expect(result.text).toBe('This is plain text, not JSON');
      expect(result.confidence).toBe(0.7); // Default confidence
    });

    it('should return empty result on validation failure', async () => {
      // Mock validation failure
      (global.fetch as jest.Mock).mockImplementation((_url, options) => {
        if (options?.method === 'HEAD') {
          return Promise.resolve({
            ok: true,
            headers: {
              get: (key: string) => {
                if (key === 'content-type') return 'image/bmp'; // Unsupported
                if (key === 'content-length') return '1000000';
                return null;
              },
            },
          });
        }
        return Promise.resolve({
          ok: true,
          arrayBuffer: () => Promise.resolve(new ArrayBuffer(100)),
        });
      });

      const result = await ocrProcessor.extractText(testTenantId, testImageUrl);

      expect(result.text).toBe('');
      expect(result.confidence).toBe(0);
      expect(mockGenerateContent).not.toHaveBeenCalled();
    });

    it('should return empty result on API failure', async () => {
      mockGenerateContent.mockRejectedValueOnce(new Error('API Error'));

      const result = await ocrProcessor.extractText(testTenantId, testImageUrl);

      expect(result.text).toBe('');
      expect(result.confidence).toBe(0);
    });

    it('should handle different languages', async () => {
      const mockResponse = {
        text: 'Olá Mundo',
        language: 'pt',
        confidence: 0.92,
      };

      mockGenerateContent.mockResolvedValueOnce({
        response: {
          text: () => JSON.stringify(mockResponse),
        },
      });

      const result = await ocrProcessor.extractText(testTenantId, testImageUrl);

      expect(result.text).toBe('Olá Mundo');
      expect(result.language).toBe('pt');
      expect(result.confidence).toBe(0.92);
    });
  });
});
