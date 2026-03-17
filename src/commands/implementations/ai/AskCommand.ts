import { Command, CommandContext, CommandResult } from '../../interfaces/ICommandHandler';
import { IAIService } from '../../../ai/interfaces/IAIService';

/**
 * Ask Command
 * Ask a question to the AI
 *
 * Requirements: 3.1
 */
export class AskCommand {
  constructor(private aiService: IAIService) {}

  getCommand(): Command {
    return {
      name: 'ask',
      description: 'Ask a question to the AI',
      aliases: ['ai', 'question'],
      parameters: [
        {
          name: 'question',
          description: 'Your question for the AI',
          type: 'string',
          required: true,
        },
      ],
      permissions: [],
      timeout: 10000, // 10 seconds for AI processing
      execute: async (context: CommandContext): Promise<CommandResult> => {
        const startTime = Date.now();

        const question = context.args.join(' ');

        if (!question || question.trim().length === 0) {
          return {
            success: false,
            error: 'Please provide a question',
            executionTime: Date.now() - startTime,
          };
        }

        try {
          // Get conversation context
          const conversationContext = await this.aiService.getContext(
            context.tenantId,
            context.channelId,
            context.userId
          );

          // Process with AI
          const aiResponse = await this.aiService.processText(
            context.tenantId,
            question,
            conversationContext || undefined
          );

          // Update context with new message
          if (conversationContext) {
            conversationContext.messages.push(
              {
                role: 'user',
                content: question,
                timestamp: new Date(),
              },
              {
                role: 'assistant',
                content: aiResponse.text,
                timestamp: new Date(),
              }
            );
            await this.aiService.updateContext(context.tenantId, conversationContext);
          }

          const response = [
            '🤖 **AI Response**',
            '',
            aiResponse.text,
            '',
            `_Processing time: ${aiResponse.processingTime}ms_`,
          ].join('\n');

          return {
            success: true,
            response,
            executionTime: Date.now() - startTime,
          };
        } catch (error) {
          return {
            success: false,
            error: 'Failed to process your question. The AI service may be temporarily unavailable.',
            executionTime: Date.now() - startTime,
          };
        }
      },
    };
  }
}
