# Command Integration Guide

This guide explains how to integrate the command implementations with the bot core.

## Overview

The command system consists of:
1. **CommandHandler**: Parses and executes commands
2. **CommandRegistry**: Registers all command implementations
3. **CommandModule**: Integrates with BotCore
4. **Command Implementations**: Individual command logic

## Integration Steps

### 1. Initialize Services

First, ensure all required services are initialized:

```typescript
import { AIService } from './ai/AIService';
import { OCRProcessor } from './ocr/OCRProcessor';
import { DocumentAnalyzer } from './documents/DocumentAnalyzer';
import { TicketSystem } from './tickets/TicketSystem';
import { Scheduler } from './scheduler/Scheduler';

// Initialize services
const aiService = new AIService(/* dependencies */);
const ocrProcessor = new OCRProcessor(/* dependencies */);
const documentAnalyzer = new DocumentAnalyzer(/* dependencies */);
const ticketSystem = new TicketSystem(/* dependencies */);
const scheduler = new Scheduler(/* dependencies */);
```

### 2. Create CommandRegistry

Create a CommandRegistry instance with all required services:

```typescript
import { CommandRegistry } from './commands/CommandRegistry';
import { CommandHandler } from './commands/CommandHandler';

const commandHandler = new CommandHandler();

const commandRegistry = new CommandRegistry(
  commandHandler,
  aiService,
  ocrProcessor,
  documentAnalyzer,
  ticketSystem,
  scheduler
);
```

### 3. Register Commands for Tenant

When a tenant is initialized, register all commands:

```typescript
// Register all commands for the tenant
commandRegistry.registerAllCommands(tenantId);
```

### 4. Integration with BotCore

The CommandModule handles integration with BotCore:

```typescript
import { CommandModule } from './commands/CommandModule';

// Create command module
const commandModule = new CommandModule();

// Load module for tenant
await commandModule.onLoad({
  tenantId,
  botCore,
  config: {
    commandPrefix: '!',
    rateLimits: {
      globalCooldown: 1000, // 1 second
      commands: {
        ask: {
          maxRequests: 5,
          windowMs: 60000, // 1 minute
          scope: ['user'],
        },
      },
    },
  },
});

// Get command handler to register commands
const commandHandler = commandModule.getCommandHandler();

// Create registry and register commands
const commandRegistry = new CommandRegistry(
  commandHandler,
  aiService,
  ocrProcessor,
  documentAnalyzer,
  ticketSystem,
  scheduler
);

commandRegistry.registerAllCommands(tenantId);
```

## Complete Integration Example

```typescript
import { BotCore } from './core/BotCore';
import { CommandModule } from './commands/CommandModule';
import { CommandRegistry } from './commands/CommandRegistry';
import { AIService } from './ai/AIService';
import { OCRProcessor } from './ocr/OCRProcessor';
import { DocumentAnalyzer } from './documents/DocumentAnalyzer';
import { TicketSystem } from './tickets/TicketSystem';
import { Scheduler } from './scheduler/Scheduler';

async function initializeTenant(tenantId: string, config: TenantConfig) {
  // 1. Initialize BotCore
  const botCore = new BotCore();
  await botCore.initialize(tenantId, config);

  // 2. Initialize services
  const aiService = new AIService(/* ... */);
  const ocrProcessor = new OCRProcessor(/* ... */);
  const documentAnalyzer = new DocumentAnalyzer(/* ... */);
  const ticketSystem = new TicketSystem(/* ... */);
  const scheduler = new Scheduler(/* ... */);

  // 3. Initialize CommandModule
  const commandModule = new CommandModule();
  await commandModule.onLoad({
    tenantId,
    botCore,
    config: {
      commandPrefix: config.commandPrefix || '!',
      rateLimits: config.rateLimits,
    },
  });

  // 4. Register commands
  const commandHandler = commandModule.getCommandHandler();
  const commandRegistry = new CommandRegistry(
    commandHandler,
    aiService,
    ocrProcessor,
    documentAnalyzer,
    ticketSystem,
    scheduler
  );

  commandRegistry.registerAllCommands(tenantId);

  // 5. Load other modules
  await botCore.loadModule(tenantId, 'moderation');
  await botCore.loadModule(tenantId, 'analytics');
  // ... other modules

  return { botCore, commandRegistry };
}
```

## Command Execution Flow

1. User sends message in Discord
2. Discord client emits MESSAGE_CREATE event
3. BotCore routes event to CommandModule
4. CommandModule calls CommandHandler.parseMessage()
5. If valid command, CommandHandler.executeCommand() is called
6. CommandHandler checks rate limits via RateLimiter
7. CommandHandler validates parameters
8. CommandHandler executes command logic
9. Command interacts with required services (AI, OCR, etc.)
10. CommandHandler returns result
11. CommandModule sends response to Discord

## Permission Integration

Commands with permission requirements need integration with PermissionSystem:

```typescript
import { PermissionSystem } from './permissions/PermissionSystem';

// In CommandHandler, before executing command:
if (command.permissions.length > 0) {
  for (const permission of command.permissions) {
    const hasPermission = await permissionSystem.hasPermission(
      tenantId,
      userId,
      permission,
      { channelId, guildId }
    );

    if (!hasPermission) {
      return {
        success: false,
        error: 'You do not have permission to use this command',
        executionTime: Date.now() - startTime,
      };
    }
  }
}
```

## Rate Limiting Configuration

Configure rate limits per command:

```typescript
const rateLimitsConfig = {
  globalCooldown: 1000, // 1 second between any commands
  commands: {
    // AI commands - more restrictive
    ask: {
      maxRequests: 5,
      windowMs: 60000, // 5 requests per minute
      scope: ['user'],
    },
    analyze: {
      maxRequests: 3,
      windowMs: 60000, // 3 requests per minute
      scope: ['user'],
    },
    // Moderation commands - less restrictive
    warn: {
      maxRequests: 10,
      windowMs: 60000, // 10 requests per minute
      scope: ['user'],
    },
  },
  roles: {
    // Moderators get higher limits
    ask: [
      {
        roleId: 'moderator-role-id',
        maxRequests: 20,
        windowMs: 60000,
      },
    ],
  },
};
```

## Unregistering Commands

When a tenant is removed or module is unloaded:

```typescript
// Unregister all commands
commandRegistry.unregisterAllCommands(tenantId);

// Unload module
await commandModule.onUnload({ tenantId, botCore, config });
```

## Testing Commands

Test commands in isolation:

```typescript
import { AskCommand } from './commands/implementations/ai/AskCommand';

describe('AskCommand', () => {
  it('should process AI question', async () => {
    const mockAIService = {
      processText: jest.fn().mockResolvedValue({
        text: 'Test response',
        processingTime: 100,
      }),
      getContext: jest.fn().mockResolvedValue(null),
      updateContext: jest.fn(),
    };

    const askCommand = new AskCommand(mockAIService as any);
    const command = askCommand.getCommand();

    const result = await command.execute({
      tenantId: 'test-tenant',
      message: mockMessage,
      command: 'ask',
      args: ['What', 'is', 'AI?'],
      userId: 'user-123',
      channelId: 'channel-123',
    });

    expect(result.success).toBe(true);
    expect(mockAIService.processText).toHaveBeenCalled();
  });
});
```

## Troubleshooting

### Commands not responding
- Check if CommandModule is loaded for the tenant
- Verify command prefix matches configuration
- Check bot has permission to read messages and send replies

### Permission errors
- Ensure PermissionSystem is integrated
- Verify user has required permissions
- Check permission configuration for the command

### Rate limit issues
- Review rate limit configuration
- Check Redis connection
- Verify rate limiter is set on CommandHandler

### Service errors
- Ensure all services are initialized before creating CommandRegistry
- Check service health status
- Review service logs for errors
