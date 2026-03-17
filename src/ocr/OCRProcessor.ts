import { GoogleGenerativeAI, GenerativeModel } from '@google/generative-ai';
import logger from '../utils/logger';
import { TenantId } from '../types';
import { IOCRProcessor, OCRResult, ImageValidation, BoundingBox } from './interfaces/IOCRProcessor';

// Import config dynamically to allow for mocking in tests
let config: any;
try {
  config = require('../config').default;
} catch {
  config = {
    gemini: { apiKey: '' },
  };
}

/**
 * Supported image formats
 */
const SUPPORTED_FORMATS = ['image/png', 'image/jpeg', 'image/gif', 'image/webp'];

/**
 * Maximum image size in bytes (10MB)
 */
const MAX_IMAGE_SIZE = 10 * 1024 * 1024;

/**
 * Minimum confidence threshold for OCR results
 */
const MIN_CONFIDENCE = 0.7;

/**
 * OCR Processor implementation
 * Extracts text from images using Gemini Vision API
 */
export class OCRProcessor implements IOCRProcessor {
  private genAI: GoogleGenerativeAI;
  private visionModel: GenerativeModel;

  constructor() {
    if (!config.gemini.apiKey) {
      throw new Error('GEMINI_API_KEY is not configured');
    }

    this.genAI = new GoogleGenerativeAI(config.gemini.apiKey);

    // Initialize vision model for OCR
    this.visionModel = this.genAI.getGenerativeModel({
      model: 'gemini-2.0-flash-exp',
    });

    logger.info('OCR Processor initialized');
  }

  /**
   * Extract text from an image using Gemini Vision
   */
  async extractText(tenantId: TenantId, imageUrl: string): Promise<OCRResult> {
    const startTime = Date.now();

    try {
      // Validate image first
      const validation = await this.validateImage(imageUrl);
      if (!validation.isValid) {
        throw new Error(validation.error || 'Invalid image');
      }

      // Fetch image data
      const imageData = await this.fetchImageData(imageUrl);

      // Create OCR-specific prompt
      const ocrPrompt = `Extract all text from this image. 
Provide the response in JSON format with the following structure:
{
  "text": "all extracted text",
  "language": "detected language code (e.g., 'en', 'pt', 'es')",
  "confidence": confidence score between 0 and 1,
  "regions": [
    {
      "text": "text in this region",
      "confidence": confidence for this region
    }
  ]
}

If no text is found, return an empty string for text and 0 for confidence.`;

      // Call Gemini Vision API
      const result = await this.visionModel.generateContent([
        ocrPrompt,
        {
          inlineData: {
            data: imageData.data,
            mimeType: imageData.mimeType,
          },
        },
      ]);

      const responseText = result.response.text();
      const processingTime = Date.now() - startTime;

      // Parse JSON response
      let ocrResult: OCRResult;
      try {
        const parsed = this.parseOCRResponse(responseText);

        // Validate confidence threshold
        if (parsed.confidence < MIN_CONFIDENCE) {
          logger.warn('OCR confidence below threshold', {
            tenantId,
            imageUrl,
            confidence: parsed.confidence,
            threshold: MIN_CONFIDENCE,
          });
        }

        ocrResult = {
          text: parsed.text,
          confidence: parsed.confidence,
          language: parsed.language,
          boundingBoxes: parsed.boundingBoxes,
        };
      } catch (parseError) {
        // If JSON parsing fails, treat entire response as extracted text
        logger.warn('Failed to parse OCR JSON response, using raw text', {
          tenantId,
          imageUrl,
          error: parseError instanceof Error ? parseError.message : 'Unknown error',
        });

        ocrResult = {
          text: responseText,
          confidence: 0.7, // Default confidence when parsing fails
        };
      }

      logger.info('OCR text extracted', {
        tenantId,
        imageUrl,
        textLength: ocrResult.text.length,
        confidence: ocrResult.confidence,
        language: ocrResult.language,
        processingTime,
      });

      return ocrResult;
    } catch (error) {
      logger.error('OCR extraction failed', {
        tenantId,
        imageUrl,
        error: error instanceof Error ? error.message : 'Unknown error',
      });

      // Don't throw - return empty result to maintain resilience
      return {
        text: '',
        confidence: 0,
      };
    }
  }

  /**
   * Validate image format and size
   */
  async validateImage(imageUrl: string): Promise<ImageValidation> {
    try {
      // Fetch headers only to check format and size
      const response = await fetch(imageUrl, { method: 'HEAD' });

      if (!response.ok) {
        return {
          isValid: false,
          error: `Failed to fetch image: ${response.statusText}`,
        };
      }

      // Check content type
      const contentType = response.headers.get('content-type');
      if (!contentType || !SUPPORTED_FORMATS.includes(contentType)) {
        return {
          isValid: false,
          format: contentType || 'unknown',
          error: `Unsupported image format: ${contentType}. Supported formats: ${SUPPORTED_FORMATS.join(', ')}`,
        };
      }

      // Check content length
      const contentLength = response.headers.get('content-length');
      const size = contentLength ? parseInt(contentLength, 10) : 0;

      if (size > MAX_IMAGE_SIZE) {
        return {
          isValid: false,
          format: contentType,
          size,
          error: `Image size (${this.formatBytes(size)}) exceeds maximum allowed size (${this.formatBytes(MAX_IMAGE_SIZE)})`,
        };
      }

      return {
        isValid: true,
        format: contentType,
        size,
      };
    } catch (error) {
      logger.error('Image validation failed', {
        imageUrl,
        error: error instanceof Error ? error.message : 'Unknown error',
      });

      return {
        isValid: false,
        error: `Failed to validate image: ${error instanceof Error ? error.message : 'Unknown error'}`,
      };
    }
  }

  /**
   * Fetch image data from URL
   */
  private async fetchImageData(imageUrl: string): Promise<{ data: string; mimeType: string }> {
    try {
      const response = await fetch(imageUrl);
      if (!response.ok) {
        throw new Error(`Failed to fetch image: ${response.statusText}`);
      }

      const buffer = await response.arrayBuffer();
      const base64 = Buffer.from(buffer).toString('base64');
      const mimeType = response.headers.get('content-type') || 'image/jpeg';

      return { data: base64, mimeType };
    } catch (error) {
      logger.error('Failed to fetch image data', { imageUrl, error });
      throw new Error('Failed to fetch image data');
    }
  }

  /**
   * Parse OCR response from Gemini
   */
  private parseOCRResponse(responseText: string): {
    text: string;
    confidence: number;
    language?: string;
    boundingBoxes?: BoundingBox[];
  } {
    // Try to extract JSON from response (may be wrapped in markdown code blocks)
    const jsonMatch =
      responseText.match(/```json\s*([\s\S]*?)\s*```/) ||
      responseText.match(/```\s*([\s\S]*?)\s*```/);

    const jsonText = jsonMatch ? jsonMatch[1] : responseText;
    const parsed = JSON.parse(jsonText.trim());

    // Convert regions to bounding boxes if available
    let boundingBoxes: BoundingBox[] | undefined;
    if (parsed.regions && Array.isArray(parsed.regions)) {
      boundingBoxes = parsed.regions.map((region: any, index: number) => ({
        x: 0, // Gemini doesn't provide exact coordinates
        y: index * 20, // Approximate vertical position
        width: 0,
        height: 0,
        text: region.text || '',
        confidence: region.confidence || 0.7,
      }));
    }

    return {
      text: parsed.text || '',
      confidence: parsed.confidence !== undefined ? parsed.confidence : 0.7,
      language: parsed.language,
      boundingBoxes,
    };
  }

  /**
   * Format bytes to human-readable string
   */
  private formatBytes(bytes: number): string {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return Math.round((bytes / Math.pow(k, i)) * 100) / 100 + ' ' + sizes[i];
  }
}
