# Context Analyzer Module

## Overview

The Context Analyzer module provides intelligent analysis of conversational context to improve moderation accuracy. It evaluates message history, user reputation, and conversation patterns to differentiate between legitimate discussions and actual violations.

## Features

- **Contextual Analysis**: Analyzes messages within the context of recent conversation history
- **User Reputation System**: Tracks user behavior and trustworthiness over time
- **Educational Detection**: Identifies when potentially problematic content is used for educational purposes
- **Quote Detection**: Recognizes when users are quoting or referencing content
- **Sentiment Analysis**: Evaluates the emotional tone of conversations
- **Learning from Corrections**: Records moderator corrections to improve future decisions

## Usage

### Basic Context Analysis

```typescript
import { ContextAnalyzer } from './context';
import { AIService } from './ai';

const aiService = new AIService();
const contextAnalyzer = new ContextAnalyzer(aiService);

// Analyze a message with conversation history
const analysis = await contextAnalyzer.analyzeContext(
  tenantId,
  currentMessage,
  channelHistory
);

console.log('Topic:', analysis.conversationTopic);
console.log('Is Educational:', analysis.isEducational);
console.log('Confidence:', analysis.confidenceScore);
```

### User Reputation Management

```typescript
// Get user reputation
const reputation = await contextAnalyzer.getUserReputation(tenantId, userId);
console.log('Trust Level:', reputation.trustLevel);
console.log('Score:', reputation.score);

// Update reputation (positive for good behavior, negative for violations)
await contextAnalyzer.updateReputation(tenantId, userId, -10); // Violation
await contextAnalyzer.updateReputation(tenantId, userId, 5);   // Good behavior
```

### Recording Moderation Corrections

```typescript
// Record when a moderator corrects an automated decision
await contextAnalyzer.recordCorrection(
  tenantId,
  messageId,
  false, // The automated decision was incorrect
  'This was clearly educational context'
);
```

## Context Analysis Result

The `ContextAnalysis` object contains:

- `conversationTopic`: Brief description of the conversation subject
- `sentiment`: Emotional tone (-1 to 1, negative to positive)
- `isEducational`: Whether the content is being used for educational purposes
- `isQuote`: Whether the user is quoting or referencing content
- `confidenceScore`: Confidence in the analysis (0 to 1)
- `relevantHistory`: Recent messages that informed the analysis
- `explanation`: Human-readable explanation of the context

## User Reputation

Reputation scores range from 0 to 100:
- **High Trust** (70-100): Established users with good behavior
- **Medium Trust** (40-69): Average users or new members
- **Low Trust** (0-39): Users with multiple violations

Reputation is affected by:
- Violations: Decrease reputation
- Time without violations: Gradual increase
- Moderator corrections: Tracked for learning

## Integration with Moderation

The Context Analyzer is designed to work with the Moderation Engine:

```typescript
// In moderation flow
const analysis = await contextAnalyzer.analyzeContext(
  tenantId,
  message,
  channelHistory
);

// Use context to inform moderation decision
if (analysis.isEducational && analysis.confidenceScore > 0.7) {
  // Don't moderate educational content
  return { action: 'none' };
}

if (analysis.isQuote && reputation.trustLevel === 'high') {
  // Trusted users quoting content - likely legitimate
  return { action: 'none' };
}
```

## Database Schema

The module uses two tables:

### user_reputation
```sql
CREATE TABLE user_reputation (
  tenant_id UUID REFERENCES tenants(id) ON DELETE CASCADE,
  user_id VARCHAR(100) NOT NULL,
  score INTEGER DEFAULT 50,
  violations INTEGER DEFAULT 0,
  corrections INTEGER DEFAULT 0,
  last_updated TIMESTAMP DEFAULT NOW(),
  PRIMARY KEY (tenant_id, user_id)
);
```

### moderation_corrections
```sql
CREATE TABLE moderation_corrections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID REFERENCES tenants(id) ON DELETE CASCADE,
  message_id VARCHAR(100) NOT NULL,
  was_correct BOOLEAN NOT NULL,
  moderator_note TEXT,
  timestamp TIMESTAMP DEFAULT NOW()
);
```

## Error Handling

The Context Analyzer implements graceful degradation:

- If AI analysis fails, returns neutral analysis
- If database is unavailable, returns default reputation
- All errors are logged for monitoring
- Health check verifies both database and AI service connectivity

## Performance Considerations

- Limits conversation history to 20 most recent messages
- Caches user reputation data
- Asynchronous processing to avoid blocking
- Efficient database queries with proper indexing

## Requirements Satisfied

This module satisfies the following requirements:

- **17.1**: Analyzes last 20 messages of channel history
- **17.2**: Considers user reputation in analysis
- **17.3**: Differentiates between educational and offensive use
- **17.4**: Provides confidence score for decisions
- **17.5**: Records and learns from manual corrections
- **17.6**: Generates confidence scores for moderation decisions
