# OCR Processor Module

The OCR Processor module provides text extraction capabilities from images using Google's Gemini Vision API.

## Features

- **Text Extraction**: Extract text from images with confidence scores
- **Format Support**: PNG, JPEG, GIF, and WEBP formats
- **Size Validation**: Validates images up to 10MB
- **Language Detection**: Automatically detects the language of extracted text
- **Resilient**: Gracefully handles failures without affecting other bot functionality
- **Confidence Threshold**: Minimum 70% confidence for OCR results

## Usage

### Basic Text Extraction

```typescript
import { OCRProcessor } from './ocr';

const ocrProcessor = new OCRProcessor();

// Extract text from an image
const result = await ocrProcessor.extractText(
  'tenant-123',
  'https://example.com/image.png'
);

console.log('Extracted text:', result.text);
console.log('Confidence:', result.confidence);
console.log('Language:', result.language);
```

### Image Validation

```typescript
// Validate image before processing
const validation = await ocrProcessor.validateImage(
  'https://example.com/image.png'
);

if (validation.isValid) {
  console.log('Image format:', validation.format);
  console.log('Image size:', validation.size);
} else {
  console.error('Validation error:', validation.error);
}
```

### With Bounding Boxes

```typescript
const result = await ocrProcessor.extractText(
  'tenant-123',
  'https://example.com/image.png'
);

if (result.boundingBoxes) {
  result.boundingBoxes.forEach((box) => {
    console.log(`Text: ${box.text}`);
    console.log(`Confidence: ${box.confidence}`);
    console.log(`Position: (${box.x}, ${box.y})`);
  });
}
```

## Supported Formats

- **PNG** (`image/png`)
- **JPEG** (`image/jpeg`)
- **GIF** (`image/gif`)
- **WEBP** (`image/webp`)

## Size Limits

- Maximum image size: **10MB**
- Images exceeding this limit will be rejected during validation

## Confidence Threshold

The OCR processor uses a minimum confidence threshold of **70%** (0.7). Results below this threshold are logged as warnings but still returned to allow the caller to decide how to handle low-confidence extractions.

## Error Handling

The OCR processor is designed to be resilient:

- **Validation Failures**: Returns empty result without throwing
- **API Failures**: Returns empty result without throwing
- **Parse Errors**: Falls back to raw text response
- **Network Errors**: Logged and handled gracefully

This ensures that OCR failures don't interrupt other bot functionality.

## Response Format

### OCRResult

```typescript
interface OCRResult {
  text: string; // Extracted text
  confidence: number; // Confidence score (0-1)
  language?: string; // Detected language code (e.g., 'en', 'pt')
  boundingBoxes?: BoundingBox[]; // Optional text regions
}
```

### ImageValidation

```typescript
interface ImageValidation {
  isValid: boolean; // Whether image is valid
  format?: string; // MIME type
  size?: number; // Size in bytes
  error?: string; // Error message if invalid
}
```

### BoundingBox

```typescript
interface BoundingBox {
  x: number; // X coordinate
  y: number; // Y coordinate
  width: number; // Width
  height: number; // Height
  text: string; // Text in this region
  confidence: number; // Confidence for this region
}
```

## Integration with Moderation

The OCR processor is designed to work seamlessly with the moderation engine:

```typescript
// Extract text from image
const ocrResult = await ocrProcessor.extractText(tenantId, imageUrl);

// Pass extracted text to moderation
if (ocrResult.text && ocrResult.confidence >= 0.7) {
  const moderationResult = await moderationEngine.analyzeText(
    tenantId,
    ocrResult.text
  );

  if (moderationResult.isViolation) {
    // Take moderation action
  }
}
```

## Testing

The module includes comprehensive unit tests covering:

- Format validation (PNG, JPEG, GIF, WEBP)
- Size validation
- Text extraction with various confidence levels
- JSON response parsing
- Error handling
- Edge cases (empty text, non-JSON responses)

Run tests:

```bash
npm test -- tests/unit/ocr/OCRProcessor.test.ts
```

## Requirements

This module satisfies the following requirements from the spec:

- **Requirement 4.1**: Extract text from images using Gemini Vision
- **Requirement 4.2**: Support PNG, JPEG, GIF, and WEBP formats
- **Requirement 4.3**: Return confidence of extraction (minimum 70%)
- **Requirement 4.4**: Process images up to 10MB
- **Requirement 4.5**: Resilient to failures without interrupting other functionality

## Dependencies

- `@google/generative-ai`: Google Gemini API client
- `winston`: Logging
- Node.js `fetch` API: Image fetching

## Configuration

The OCR processor requires the Gemini API key to be configured:

```typescript
// In config/index.ts
export default {
  gemini: {
    apiKey: process.env.GEMINI_API_KEY,
  },
};
```

## Logging

The module logs the following events:

- **Info**: Initialization, successful extractions
- **Warn**: Low confidence results, JSON parse failures
- **Error**: Validation failures, API errors, fetch errors

All logs include relevant context (tenant ID, image URL, confidence, etc.) for debugging.
