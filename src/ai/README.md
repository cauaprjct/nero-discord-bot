# AI Service Module

This module provides AI capabilities using Google Gemini 2.5 API for text processing and image analysis.

## Features

- **Text Processing**: Process natural language with conversation context
- **Image Analysis**: Analyze images for content, inappropriate material, and text extraction
- **Context Management**: Maintain conversation history per user/channel
- **Personality Configuration**: Customize AI personality per tenant
- **Rate Limiting**: Built-in rate limiting to respect API quotas
- **Circuit Breaker**: Automatic circuit breaker for API resilience
- **Retry Logic**: Exponential backoff for transient failures

## Usage

### Basic Text Processing

```typescript
import aiService from './ai';

// Simple text processing
const response = await aiService.processText(
  'tenant-123',
  'What is the weather like today?'
);

console.log(response.text);
```

### Text Processing with Context

```typescript
import aiService from './ai';

// Get existing context
const context = await aiService.getContext(
  'tenant-123',
  'channel-456',
  'user-789'
);

// Process with context
const response = await aiService.processText(
  'tenant-123',
  'What did I just ask?',
  context || undefined
);

// Update context with new messages
if (context) {
  context.messages.push(
    { role: 'user', content: 'What did I just ask?', timestamp: new Date() },
    { role: 'assistant', content: response.text, timestamp: new Date() }
  );
  await aiService.updateContext('tenant-123', context);
}
```

### Image Analysis

```typescript
import aiService from './ai';

// Analyze image for content
const analysis = await aiService.analyzeImage(
  'tenant-123',
  'https://example.com/image.jpg'
);

console.log('Description:', analysis.description);
console.log('Is inappropriate:', analysis.isInappropriate);
console.log('Categories:', analysis.inappropriateCategories);
console.log('Detected text:', analysis.detectedText);
```

### Custom Image Analysis

```typescript
import aiService from './ai';

// Analyze with custom prompt
const analysis = await aiService.analyzeImage(
  'tenant-123',
  'https://example.com/image.jpg',
  'Describe the colors and mood of this image'
);

console.log(analysis.description);
```

### Setting Personality

```typescript
import aiService from './ai';

// Configure personality for a tenant
await aiService.setPersonality('tenant-123', {
  systemPrompt: 'You are a helpful Discord bot assistant.',
  tone: 'friendly',
  language: 'English',
  customInstructions: 'Always be concise and use emojis when appropriate.',
});

// Subsequent calls will use this personality
const response = await aiService.processText('tenant-123', 'Hello!');
```

### Context Management

```typescript
import aiService from './ai';

// Clear all context for a channel
await aiService.clearContext('tenant-123', 'channel-456');

// Get context
const context = await aiService.getContext(
  'tenant-123',
  'channel-456',
  'user-789'
);

// Create new context if doesn't exist
if (!context) {
  const newContext = {
    channelId: 'channel-456',
    userId: 'user-789',
    messages: [],
    maxMessages: 20,
    createdAt: new Date(),
    updatedAt: new Date(),
  };
  await aiService.updateContext('tenant-123', newContext);
}
```

### Health Check

```typescript
import aiService from './ai';

// Check if AI service is healthy
const isHealthy = await aiService.healthCheck();

if (!isHealthy) {
  console.error('AI service is unavailable');
}
```

## Configuration

The AI Service requires the following environment variables:

```env
GEMINI_API_KEY=your_gemini_api_key_here
```

## Rate Limiting

The service implements rate limiting at 60 requests per minute per tenant. When the limit is exceeded, requests will fail with a rate limit error.

## Circuit Breaker

The circuit breaker protects against cascading failures:

- **Failure Threshold**: 5 consecutive failures
- **Timeout**: 60 seconds
- **Half-Open Requests**: 1 request to test recovery

When the circuit is open, all requests fail immediately until the timeout period expires.

## Error Handling

All methods throw errors that should be caught and handled appropriately:

```typescript
try {
  const response = await aiService.processText('tenant-123', 'Hello');
} catch (error) {
  console.error('AI processing failed:', error.message);
  // Handle error appropriately
}
```

## Database Schema

The service requires the following database table:

```sql
CREATE TABLE conversation_contexts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  channel_id VARCHAR(100) NOT NULL,
  user_id VARCHAR(100) NOT NULL,
  messages JSONB NOT NULL,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW(),
  UNIQUE (tenant_id, channel_id, user_id)
);
```

## Redis Keys

The service uses the following Redis key patterns:

- `rate_limit:ai:{tenantId}` - Rate limiting counters
- `context:{tenantId}:{channelId}:{userId}` - Cached conversation contexts

## Testing

Run the unit tests:

```bash
npm test -- tests/unit/ai/AIService.test.ts
```

## Architecture

The AI Service implements:

- **IAIService Interface**: Defines the contract for AI operations
- **Circuit Breaker Pattern**: Prevents cascading failures
- **Rate Limiter**: Controls API usage per tenant
- **Context Caching**: Redis cache with PostgreSQL persistence
- **Personality System**: Customizable AI behavior per tenant

## Requirements Validated

This implementation validates the following requirements:

- **3.1**: Integration with Gemini 2.5 API for NLP
- **3.2**: Process conversation context
- **3.3**: Maintain conversation history
- **3.4**: Error handling and user-friendly messages
- **3.5**: Respect API rate limits
- **3.6**: Apply custom personality per tenant
- **8.1**: Analyze image content with Vision API
- **8.2**: Detect inappropriate content in images
- **8.4**: Return visual content descriptions
