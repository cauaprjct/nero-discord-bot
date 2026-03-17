import { Command, CommandContext, CommandResult } from '../../interfaces/ICommandHandler';
import { IAIService } from '../../../ai/interfaces/IAIService';

/**
 * Analyze Command
 * Analyze an image using AI vision
 *
 * Requirements: 4.1, 8.1
 */
export class AnalyzeCommand {
  constructor(private aiService: IAIService) {}

  getCommand(): Command {
    return {
      name: 'analyze',
      description: 'Analyze an image using AI vision',
      aliases: ['vision', 'see'],
      parameters: [
        {
          name: 'prompt',
          description: 'Optional prompt for specific analysis',
          type: 'string',
          required: false,
        },
      ],
      permissions: [],
      timeout: 15000, // 15 seconds for vision processing
      execute: async (context: CommandContext): Promise<CommandResult> => {
        const startTime = Date.now();

        // Check for image attachment
        const attachment = context.message.attachments.first();

        if (!attachment) {
          return {
            success: false,
            error: 'Please attach an image to analyze',
            executionTime: Date.now() - startTime,
          };
        }

        // Validate image type
        const validTypes = ['image/png', 'image/jpeg', 'image/jpg', 'image/gif', 'image/webp'];
        if (!attachment.contentType || !validTypes.includes(attachment.contentType)) {
          return {
            success: false,
            error: 'Please attach a valid image (PNG, JPEG, GIF, or WEBP)',
            executionTime: Date.now() - startTime,
          };
        }

        // Check file size (10MB limit)
        if (attachment.size > 10 * 1024 * 1024) {
          return {
            success: false,
            error: 'Image size must be less than 10MB',
            executionTime: Date.now() - startTime,
          };
        }

        const prompt = context.args.join(' ') || 'Describe this image in detail';

        try {
          // Analyze image with AI
          const analysis = await this.aiService.analyzeImage(
            context.tenantId,
            attachment.url,
            prompt
          );

          const response = [
            '🔍 **Image Analysis**',
            '',
            analysis.description,
            '',
            analysis.detectedObjects && analysis.detectedObjects.length > 0
              ? `**Detected objects:** ${analysis.detectedObjects.join(', ')}`
              : '',
            analysis.detectedText ? `**Detected text:** ${analysis.detectedText}` : '',
            '',
            `_Confidence: ${Math.round(analysis.confidence * 100)}%_`,
            `_Processing time: ${analysis.processingTime}ms_`,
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
            error: 'Failed to analyze image. The AI service may be temporarily unavailable.',
            executionTime: Date.now() - startTime,
          };
        }
      },
    };
  }
}
