import { Command, CommandContext, CommandResult } from '../../interfaces/ICommandHandler';
import { IOCRProcessor } from '../../../ocr/interfaces/IOCRProcessor';

/**
 * OCR Command
 * Extract text from an image
 *
 * Requirements: 4.1, 5.1
 */
export class OCRCommand {
  constructor(private ocrProcessor: IOCRProcessor) {}

  getCommand(): Command {
    return {
      name: 'ocr',
      description: 'Extract text from an image',
      aliases: ['extracttext', 'readimage'],
      parameters: [],
      permissions: [],
      timeout: 15000, // 15 seconds for OCR processing
      execute: async (context: CommandContext): Promise<CommandResult> => {
        const startTime = Date.now();

        // Check for image attachment
        const attachment = context.message.attachments.first();

        if (!attachment) {
          return {
            success: false,
            error: 'Please attach an image to extract text from',
            executionTime: Date.now() - startTime,
          };
        }

        // Validate image
        const validation = await this.ocrProcessor.validateImage(attachment.url);

        if (!validation.isValid) {
          return {
            success: false,
            error: validation.error || 'Invalid image format or size',
            executionTime: Date.now() - startTime,
          };
        }

        try {
          // Extract text from image
          const result = await this.ocrProcessor.extractText(context.tenantId, attachment.url);

          if (!result.text || result.text.trim().length === 0) {
            return {
              success: true,
              response: '📄 No text detected in the image',
              executionTime: Date.now() - startTime,
            };
          }

          // Truncate if too long
          let extractedText = result.text;
          if (extractedText.length > 1800) {
            extractedText = extractedText.substring(0, 1800) + '...\n\n_(Text truncated)_';
          }

          const response = [
            '📄 **Extracted Text**',
            '',
            '```',
            extractedText,
            '```',
            '',
            `_Confidence: ${Math.round(result.confidence * 100)}%_`,
            result.language ? `_Language: ${result.language}_` : '',
          ]
            .filter(Boolean)
            .join('\n');

          return {
            success: true,
            response,
            executionTime: Date.now() - startTime,
          };
        } catch (error) {
          return {
            success: false,
            error: 'Failed to extract text from image. Please try again later.',
            executionTime: Date.now() - startTime,
          };
        }
      },
    };
  }
}
