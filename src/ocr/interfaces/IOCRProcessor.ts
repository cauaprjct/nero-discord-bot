import { TenantId } from '../../types';

/**
 * Interface for OCR Processor
 * Handles text extraction from images using Gemini Vision API
 */
export interface IOCRProcessor {
  /**
   * Extract text from an image
   * @param tenantId - Tenant identifier
   * @param imageUrl - URL of the image to process
   * @returns OCR result with extracted text and confidence
   */
  extractText(tenantId: TenantId, imageUrl: string): Promise<OCRResult>;

  /**
   * Validate image format and size
   * @param imageUrl - URL of the image to validate
   * @returns Validation result
   */
  validateImage(imageUrl: string): Promise<ImageValidation>;
}

/**
 * OCR extraction result
 */
export interface OCRResult {
  text: string;
  confidence: number;
  language?: string;
  boundingBoxes?: BoundingBox[];
}

/**
 * Image validation result
 */
export interface ImageValidation {
  isValid: boolean;
  format?: string;
  size?: number;
  error?: string;
}

/**
 * Bounding box for detected text regions
 */
export interface BoundingBox {
  x: number;
  y: number;
  width: number;
  height: number;
  text: string;
  confidence: number;
}
