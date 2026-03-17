/**
 * AI Module
 * Provides AI services for text processing and image analysis using Gemini 2.5 API
 */

export { AIService } from './AIService';
export {
  IAIService,
  ConversationContext,
  ContextMessage,
  AIResponse,
  VisionAnalysis,
  PersonalityConfig,
} from './interfaces/IAIService';

// Create and export a singleton instance
import { AIService } from './AIService';
export const aiService = new AIService();
export default aiService;
