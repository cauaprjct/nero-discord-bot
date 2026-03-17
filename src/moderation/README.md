# Moderation Module

This module provides automated content moderation capabilities for the Nero Discord Bot.

## Components

### ModerationEngine

The main moderation engine that analyzes messages and images for policy violations.

**Features:**
- Real-time message analysis
- Spam, toxicity, and inappropriate content detection
- Context-aware moderation decisions
- Whitelist and blacklist management
- Automatic action execution (warn, delete, mute, kick, ban)
- Integration with ContextAnalyzer for contextual decisions

**Usage:**
```typescript
import { ModerationEngine } from './moderation/ModerationEngine';
import { ContextAnalyzer } from './context/ContextAnalyzer';
import { AIService } from './ai/AIService';
import { ContentFilter } from './moderation/ContentFilter';

const aiService = new AIService();
const contextAnalyzer = new ContextAnalyzer(aiService);
const contentFilter = new ContentFilter(aiService);
const moderationEngine = new ModerationEngine(contextAnalyzer, aiService, contentFilter);

// Analyze a message
const result = await moderationEngine.analyzeMessage(tenantId, message);

if (result.isViolation) {
  await moderationEngine.executeAction(
    tenantId,
    result.suggestedAction,
    message.authorId,
    result.explanation
  );
}
```

### ContentFilter

Filters inappropriate visual content using AI-powered image analysis.

**Features:**
- Adult content detection
- Violence and gore detection
- Custom category blocking
- Integration with Gemini Vision API

**Usage:**
```typescript
import { ContentFilter } from './moderation/ContentFilter';
import { AIService } from './ai/AIService';

const aiService = new AIService();
const contentFilter = new ContentFilter(aiService);

// Analyze an image
const result = await contentFilter.analyzeImage(tenantId, imageUrl);

if (result.isBlocked) {
  console.log('Blocked categories:', result.detectedCategories);
}
```

## Configuration

### Moderation Rules

Configure moderation rules per tenant:

```typescript
const rules: ModerationRules = {
  enabled: true,
  sensitivity: 'medium', // 'low' | 'medium' | 'high'
  autoActions: {
    spam: 'delete',
    toxicity: 'warn',
    nsfw: 'delete',
    hate_speech: 'ban',
    violence: 'delete',
  },
  monitoredChannels: ['channel-id-1', 'channel-id-2'],
  exemptRoles: ['moderator-role-id'],
};

await moderationEngine.updateRules(tenantId, rules);
```

### Whitelist and Blacklist

Manage whitelisted and blacklisted terms:

```typescript
// Add to whitelist (terms that should never be moderated)
await moderationEngine.addToWhitelist(tenantId, 'educational term');

// Add to blacklist (terms that are always violations)
await moderationEngine.addToBlacklist(tenantId, 'offensive term');
```

### Blocked Categories

Configure which image categories to block:

```typescript
const blockedCategories = [
  'adult',
  'violence',
  'gore',
  'nsfw',
  'hate_symbols',
];

await contentFilter.updateBlockedCategories(tenantId, blockedCategories);
```

## Sensitivity Levels

The moderation engine supports three sensitivity levels:

- **Low (0.8 threshold)**: Only high-confidence violations are flagged
- **Medium (0.6 threshold)**: Balanced approach (default)
- **High (0.4 threshold)**: More aggressive moderation, catches more potential violations

## Context-Aware Moderation

The moderation engine integrates with the ContextAnalyzer to make smarter decisions:

- **Educational Context**: Content used for educational purposes is less likely to be flagged
- **Quotes**: Quoted content is treated differently than original content
- **User Reputation**: Users with high reputation scores receive more lenient treatment
- **Conversation Sentiment**: Positive conversations are less likely to trigger false positives

## Violation Categories

Supported violation categories:

- `spam`: Repetitive or promotional content
- `toxicity`: Rude, disrespectful, or unreasonable language
- `harassment`: Targeted abuse or bullying
- `nsfw`: Sexual or adult content
- `hate_speech`: Attacks based on identity or protected characteristics
- `self_harm`: Content promoting self-harm
- `violence`: Graphic violence or threats
- `adult_content`: Adult or sexual imagery
- `gore`: Graphic violent imagery

## Moderation Actions

Available moderation actions (in order of severity):

1. `none`: No action taken
2. `warn`: Send warning to user
3. `delete`: Delete the offending content
4. `mute`: Temporarily mute the user
5. `kick`: Remove user from server
6. `ban`: Permanently ban user from server

## Database Schema

The moderation module uses the following database tables:

### moderation_actions
```sql
CREATE TABLE moderation_actions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID REFERENCES tenants(id) ON DELETE CASCADE,
  user_id VARCHAR(100) NOT NULL,
  moderator_id VARCHAR(100),
  action_type VARCHAR(50) NOT NULL,
  reason TEXT,
  confidence DECIMAL(3,2),
  context JSONB,
  timestamp TIMESTAMP DEFAULT NOW()
);
```

### user_reputation
```sql
CREATE TABLE user_reputation (
  tenant_id UUID REFERENCES tenants(id) ON DELETE CASCADE,
  user_id VARCHAR(100) NOT NULL,
  score INTEGER DEFAULT 0,
  violations INTEGER DEFAULT 0,
  corrections INTEGER DEFAULT 0,
  last_updated TIMESTAMP DEFAULT NOW(),
  PRIMARY KEY (tenant_id, user_id)
);
```

## Redis Keys

The moderation module uses the following Redis keys:

- `whitelist:{tenantId}`: Set of whitelisted terms
- `blacklist:{tenantId}`: Set of blacklisted terms
- `moderation_rules:{tenantId}`: Cached moderation rules
- `blocked_categories:{tenantId}`: Cached blocked image categories

## Error Handling

The moderation engine is designed to fail safely:

- Errors during analysis result in non-violation (avoiding false positives)
- Circuit breaker protects against API failures
- All errors are logged with full context
- Health checks monitor service availability

## Testing

See `tests/unit/moderation/` for unit tests.

## Requirements

This module implements the following requirements:

- **7.1**: Real-time message analysis for spam, toxicity, and inappropriate content
- **7.2**: Automatic execution of configured actions
- **7.3**: Context-aware moderation decisions
- **7.4**: Configurable sensitivity levels
- **7.6**: Whitelist support to avoid false positives
- **8.2**: Adult content and violence detection in images
- **8.3**: Automatic action execution for inappropriate images
- **8.5**: Custom category blocking for images
