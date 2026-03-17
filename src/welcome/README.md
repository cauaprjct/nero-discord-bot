# Welcome Module

The Welcome Module generates personalized welcome messages for new members joining Discord servers using AI-powered message generation.

## Features

- **AI-Powered Personalization**: Uses Gemini 2.5 API to generate contextual welcome messages
- **Template Customization**: Configurable base templates per tenant
- **Server Information**: Automatically includes server details and rules
- **Profile Analysis**: Optional analysis of user profile for personalization
- **Flexible Delivery**: Send to channel, DM, or both
- **Fallback Mechanism**: Template-based fallback when AI is unavailable

## Usage

### Initialization

```typescript
import { WelcomeModule } from './welcome';
import { AIService } from './ai';

const aiService = new AIService(config);
const welcomeModule = new WelcomeModule(aiService);

// Initialize for a tenant
await welcomeModule.onLoad({
  tenantId: 'tenant-123',
  config: {},
});
```

### Configuration

```typescript
// Set custom template
await welcomeModule.setTemplate('tenant-123', {
  baseTemplate: 'Welcome {username} to {serverName}! {rules} {serverInfo}',
  includeRules: true,
  includeServerInfo: true,
  analyzeProfile: true,
  deliveryMethod: 'both', // 'channel', 'dm', or 'both'
});

// Set welcome channel
await welcomeModule.setChannel('tenant-123', 'channel-id-123');
```

### Handling Member Joins

```typescript
// In your Discord event handler
client.on('guildMemberAdd', async (member) => {
  await welcomeModule.handleMemberJoin(tenantId, member);
});
```

### Manual Message Generation

```typescript
// Generate message without sending
const message = await welcomeModule.generateWelcomeMessage(tenantId, member);

// Send custom message
await welcomeModule.sendWelcome(tenantId, member, message);
```

## Template Variables

The following variables can be used in base templates:

- `{username}` - User's Discord username
- `{serverName}` - Server name
- `{rules}` - Rules channel reference (if includeRules is true)
- `{serverInfo}` - Server information (if includeServerInfo is true)

## Configuration Options

### WelcomeTemplate

```typescript
interface WelcomeTemplate {
  baseTemplate: string; // Base template with variables
  includeRules: boolean; // Include rules channel reference
  includeServerInfo: boolean; // Include server stats
  analyzeProfile: boolean; // Analyze user profile for personalization
  deliveryMethod: 'channel' | 'dm' | 'both'; // Where to send message
}
```

## AI Integration

The module uses the AI Service to generate personalized messages based on:

- User information (username, account age, avatar)
- Server context (name, member count, description)
- Server rules (if available)
- User profile analysis (if enabled)

The AI is prompted to:
- Create warm and welcoming messages
- Keep messages concise (2-3 sentences)
- Include relevant server information
- Make new members feel valued

## Error Handling

The module includes robust error handling:

- **AI Failures**: Falls back to template-based messages
- **DM Failures**: Logs warning if user has DMs disabled
- **Channel Failures**: Logs error but doesn't break bot
- **Configuration Errors**: Throws clear error messages

## Logging

All operations are logged with appropriate levels:

- `info`: Successful operations (message sent, config updated)
- `warn`: Non-critical failures (DM disabled)
- `error`: Critical failures (AI service down, channel not found)

## Requirements Satisfied

This module satisfies Requirement 16: Boas-Vindas Personalizadas com IA

### Acceptance Criteria

1. ✅ Generates personalized messages using AI_Module when new member joins
2. ✅ Includes server information and rules in messages
3. ✅ Analyzes user profile when configured
4. ✅ Sends to configured channel or DM
5. ✅ Supports customizable templates per tenant

## Dependencies

- `discord.js` - Discord API integration
- `IAIService` - AI message generation
- `BaseModule` - Module lifecycle management
- `logger` - Logging utility

## Future Enhancements

- Welcome message analytics
- A/B testing for templates
- Multi-language support
- Custom embed styling per tenant
- Welcome role assignment
- Interactive welcome buttons
