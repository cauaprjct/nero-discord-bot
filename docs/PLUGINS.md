# Plugin Development Guide

## Overview

The Nero Discord Bot supports custom plugins that extend functionality without modifying core code. This guide covers plugin development, structure, APIs, and best practices.

## Plugin Architecture

### Plugin Lifecycle

1. **Discovery**: Bot scans plugin directory
2. **Validation**: Structure and dependencies checked
3. **Loading**: Plugin code is loaded
4. **Initialization**: `onLoad()` hook called
5. **Registration**: Commands and event handlers registered
6. **Execution**: Plugin responds to events
7. **Unloading**: `onUnload()` hook called (if hot-reload or shutdown)

### Plugin Isolation

Plugins run in isolated contexts:
- Separate error boundaries
- Timeout protection (30s per operation)
- Resource monitoring
- Tenant-scoped access

## Plugin Structure

### Basic Plugin

```typescript
// plugins/my-plugin/index.ts
import { Plugin, PluginContext, Command } from 'nero-bot';

export default class MyPlugin implements Plugin {
  id = 'my-plugin';
  name = 'My Custom Plugin';
  version = '1.0.0';
  author = 'Your Name';
  description = 'A custom plugin for Nero Bot';
  
  // Optional dependencies
  dependencies = ['ai']; // Requires AI module
  
  // Lifecycle hooks
  async onLoad(context: PluginContext): Promise<void> {
    context.logger.info('Plugin loaded');
    // Initialize plugin resources
  }
  
  async onUnload(context: PluginContext): Promise<void> {
    context.logger.info('Plugin unloaded');
    // Cleanup resources
  }
  
  // Commands
  commands: Command[] = [
    {
      name: 'mycommand',
      description: 'My custom command',
      parameters: [],
      permissions: [],
      execute: async (ctx) => {
        return {
          success: true,
          response: 'Hello from my plugin!'
        };
      }
    }
  ];
  
  // Event handlers
  eventHandlers = [
    {
      event: 'messageCreate',
      handler: async (context, message) => {
        // Handle message event
      }
    }
  ];
}
```

### Directory Structure

```
plugins/
└── my-plugin/
    ├── index.ts          # Main plugin file
    ├── package.json      # Plugin metadata
    ├── commands/         # Command implementations
    │   └── mycommand.ts
    ├── handlers/         # Event handlers
    │   └── message.ts
    ├── utils/            # Utility functions
    │   └── helpers.ts
    └── README.md         # Plugin documentation
```

### package.json

```json
{
  "name": "nero-plugin-my-plugin",
  "version": "1.0.0",
  "description": "My custom plugin",
  "main": "index.ts",
  "author": "Your Name",
  "license": "MIT",
  "peerDependencies": {
    "nero-bot": "^1.0.0"
  },
  "dependencies": {
    "axios": "^1.6.0"
  }
}
```


## Plugin API

### PluginContext

The context object provides access to bot services:

```typescript
interface PluginContext {
  tenantId: string;
  logger: Logger;
  database: DatabaseClient;
  redis: RedisClient;
  config: ConfigService;
  ai?: AIService;
  moderation?: ModerationEngine;
  analytics: AnalyticsEngine;
}
```

**Example Usage:**
```typescript
async onLoad(context: PluginContext) {
  // Log messages
  context.logger.info('Plugin starting');
  
  // Access database
  const result = await context.database.query(
    'SELECT * FROM my_table WHERE tenant_id = $1',
    [context.tenantId]
  );
  
  // Use Redis
  await context.redis.set(`plugin:${this.id}:data`, 'value');
  
  // Get configuration
  const config = await context.config.get('myPluginConfig');
  
  // Use AI service (if available)
  if (context.ai) {
    const response = await context.ai.processText(
      context.tenantId,
      'Hello AI'
    );
  }
  
  // Record metrics
  await context.analytics.recordMetric(context.tenantId, {
    type: 'plugin_loaded',
    value: 1,
    dimensions: { pluginId: this.id }
  });
}
```

### Command Definition

```typescript
interface Command {
  name: string;
  description: string;
  aliases?: string[];
  parameters: Parameter[];
  permissions: Permission[];
  rateLimit?: RateLimit;
  execute: (context: CommandContext) => Promise<CommandResult>;
}

interface Parameter {
  name: string;
  description: string;
  type: 'string' | 'number' | 'user' | 'channel' | 'role';
  required: boolean;
  default?: any;
}

interface CommandContext {
  tenantId: string;
  message: Message;
  command: string;
  args: string[];
  user: User;
  channel: Channel;
  guild: Guild;
  services: PluginContext;
}

interface CommandResult {
  success: boolean;
  response?: string;
  embed?: MessageEmbed;
  error?: string;
  executionTime?: number;
}
```

**Example Command:**
```typescript
{
  name: 'greet',
  description: 'Greet a user',
  aliases: ['hello', 'hi'],
  parameters: [
    {
      name: 'user',
      description: 'User to greet',
      type: 'user',
      required: false
    }
  ],
  permissions: [],
  rateLimit: {
    window: 60,
    maxRequests: 5
  },
  execute: async (ctx) => {
    const targetUser = ctx.args[0] 
      ? await ctx.guild.members.fetch(ctx.args[0])
      : ctx.user;
    
    return {
      success: true,
      response: `Hello ${targetUser.displayName}!`
    };
  }
}
```

### Event Handlers

```typescript
interface EventHandler {
  event: DiscordEvent;
  handler: (context: PluginContext, ...args: any[]) => Promise<void>;
}

type DiscordEvent = 
  | 'messageCreate'
  | 'messageUpdate'
  | 'messageDelete'
  | 'guildMemberAdd'
  | 'guildMemberRemove'
  | 'interactionCreate'
  | 'ready';
```

**Example Handler:**
```typescript
{
  event: 'guildMemberAdd',
  handler: async (context, member) => {
    context.logger.info(`New member: ${member.user.tag}`);
    
    // Send welcome message
    const channel = member.guild.channels.cache
      .find(ch => ch.name === 'welcome');
    
    if (channel && channel.isTextBased()) {
      await channel.send(`Welcome ${member}!`);
    }
    
    // Record metric
    await context.analytics.recordMetric(context.tenantId, {
      type: 'user_joined',
      value: 1,
      dimensions: { pluginId: 'my-plugin' }
    });
  }
}
```

## Advanced Features

### Database Access

Plugins can access the database:

```typescript
async onLoad(context: PluginContext) {
  // Create plugin table
  await context.database.query(`
    CREATE TABLE IF NOT EXISTS ${context.tenantId}.plugin_data (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      key VARCHAR(255) NOT NULL,
      value JSONB NOT NULL,
      created_at TIMESTAMP DEFAULT NOW()
    )
  `);
}

// Store data
async storeData(context: PluginContext, key: string, value: any) {
  await context.database.query(
    `INSERT INTO ${context.tenantId}.plugin_data (key, value) 
     VALUES ($1, $2)
     ON CONFLICT (key) DO UPDATE SET value = $2`,
    [key, JSON.stringify(value)]
  );
}

// Retrieve data
async getData(context: PluginContext, key: string) {
  const result = await context.database.query(
    `SELECT value FROM ${context.tenantId}.plugin_data WHERE key = $1`,
    [key]
  );
  return result.rows[0]?.value;
}
```

### Redis Caching

Use Redis for caching:

```typescript
async getCachedData(context: PluginContext, key: string) {
  const cacheKey = `plugin:${this.id}:${key}`;
  
  // Try cache first
  const cached = await context.redis.get(cacheKey);
  if (cached) {
    return JSON.parse(cached);
  }
  
  // Fetch from source
  const data = await this.fetchData(key);
  
  // Cache for 1 hour
  await context.redis.setex(cacheKey, 3600, JSON.stringify(data));
  
  return data;
}
```

### AI Integration

Use AI services in plugins:

```typescript
async processWithAI(context: PluginContext, text: string) {
  if (!context.ai) {
    throw new Error('AI service not available');
  }
  
  const response = await context.ai.processText(
    context.tenantId,
    text,
    {
      channelId: 'plugin-context',
      userId: 'plugin',
      messages: []
    }
  );
  
  return response.text;
}
```

### Configuration

Store plugin configuration:

```typescript
interface MyPluginConfig {
  apiKey: string;
  endpoint: string;
  timeout: number;
}

async onLoad(context: PluginContext) {
  // Get plugin config
  const config = await context.config.get<MyPluginConfig>(
    `plugin:${this.id}`
  );
  
  if (!config) {
    throw new Error('Plugin not configured');
  }
  
  this.config = config;
}

// Update config
async updateConfig(context: PluginContext, newConfig: Partial<MyPluginConfig>) {
  await context.config.set(
    `plugin:${this.id}`,
    { ...this.config, ...newConfig }
  );
}
```

## Testing Plugins

### Unit Tests

```typescript
// plugins/my-plugin/__tests__/index.test.ts
import MyPlugin from '../index';
import { createMockContext } from 'nero-bot/testing';

describe('MyPlugin', () => {
  let plugin: MyPlugin;
  let context: PluginContext;
  
  beforeEach(() => {
    plugin = new MyPlugin();
    context = createMockContext();
  });
  
  it('should load successfully', async () => {
    await expect(plugin.onLoad(context)).resolves.not.toThrow();
  });
  
  it('should execute command', async () => {
    const command = plugin.commands[0];
    const result = await command.execute(createMockCommandContext());
    
    expect(result.success).toBe(true);
    expect(result.response).toBeDefined();
  });
});
```

### Integration Tests

```typescript
import { BotCore } from 'nero-bot';
import MyPlugin from '../index';

describe('MyPlugin Integration', () => {
  let bot: BotCore;
  
  beforeAll(async () => {
    bot = new BotCore();
    await bot.initialize('test-tenant', testConfig);
    await bot.loadPlugin(new MyPlugin());
  });
  
  afterAll(async () => {
    await bot.shutdown('test-tenant');
  });
  
  it('should respond to command', async () => {
    const response = await bot.executeCommand(
      'test-tenant',
      mockMessage,
      'mycommand',
      []
    );
    
    expect(response.success).toBe(true);
  });
});
```

## Best Practices

### Error Handling

Always handle errors gracefully:

```typescript
async execute(ctx: CommandContext): Promise<CommandResult> {
  try {
    const result = await this.doSomething();
    return {
      success: true,
      response: result
    };
  } catch (error) {
    ctx.services.logger.error('Command failed', error);
    return {
      success: false,
      error: 'An error occurred. Please try again later.'
    };
  }
}
```

### Resource Cleanup

Clean up resources in `onUnload`:

```typescript
private connections: Connection[] = [];

async onLoad(context: PluginContext) {
  const conn = await createConnection();
  this.connections.push(conn);
}

async onUnload(context: PluginContext) {
  // Close all connections
  await Promise.all(
    this.connections.map(conn => conn.close())
  );
  this.connections = [];
}
```

### Performance

- Cache frequently accessed data
- Use async/await properly
- Avoid blocking operations
- Implement timeouts
- Monitor resource usage

### Security

- Validate all user input
- Sanitize data before database queries
- Don't expose sensitive information
- Use parameterized queries
- Implement rate limiting

### Logging

Use structured logging:

```typescript
context.logger.info('Action performed', {
  pluginId: this.id,
  action: 'command_executed',
  userId: ctx.user.id,
  commandName: ctx.command
});
```

## Publishing Plugins

### Plugin Registry

Submit plugins to the official registry:

1. Create GitHub repository
2. Add plugin metadata
3. Write documentation
4. Submit pull request to registry

### Plugin Metadata

```json
{
  "id": "my-plugin",
  "name": "My Plugin",
  "version": "1.0.0",
  "author": "Your Name",
  "description": "Plugin description",
  "repository": "https://github.com/user/plugin",
  "license": "MIT",
  "keywords": ["utility", "fun"],
  "dependencies": ["ai"],
  "minBotVersion": "1.0.0"
}
```

### Documentation

Include comprehensive documentation:
- Installation instructions
- Configuration guide
- Command reference
- API documentation
- Examples
- Troubleshooting

## Example Plugins

### Simple Utility Plugin

```typescript
export default class UtilityPlugin implements Plugin {
  id = 'utility';
  name = 'Utility Commands';
  version = '1.0.0';
  
  commands = [
    {
      name: 'roll',
      description: 'Roll a dice',
      parameters: [
        {
          name: 'sides',
          description: 'Number of sides',
          type: 'number',
          required: false,
          default: 6
        }
      ],
      execute: async (ctx) => {
        const sides = parseInt(ctx.args[0]) || 6;
        const result = Math.floor(Math.random() * sides) + 1;
        return {
          success: true,
          response: `🎲 You rolled a ${result}!`
        };
      }
    }
  ];
}
```

### API Integration Plugin

```typescript
import axios from 'axios';

export default class WeatherPlugin implements Plugin {
  id = 'weather';
  name = 'Weather Plugin';
  version = '1.0.0';
  
  private apiKey: string;
  
  async onLoad(context: PluginContext) {
    const config = await context.config.get('plugin:weather');
    this.apiKey = config.apiKey;
  }
  
  commands = [
    {
      name: 'weather',
      description: 'Get weather for a location',
      parameters: [
        {
          name: 'location',
          description: 'City name',
          type: 'string',
          required: true
        }
      ],
      execute: async (ctx) => {
        try {
          const location = ctx.args.join(' ');
          const response = await axios.get(
            `https://api.weather.com/v1/current`,
            {
              params: {
                q: location,
                apikey: this.apiKey
              }
            }
          );
          
          const weather = response.data;
          return {
            success: true,
            embed: {
              title: `Weather in ${location}`,
              description: weather.description,
              fields: [
                { name: 'Temperature', value: `${weather.temp}°C` },
                { name: 'Humidity', value: `${weather.humidity}%` }
              ]
            }
          };
        } catch (error) {
          return {
            success: false,
            error: 'Failed to fetch weather data'
          };
        }
      }
    }
  ];
}
```

## Troubleshooting

### Plugin Not Loading

1. Check plugin structure
2. Verify dependencies are installed
3. Check for syntax errors
4. Review bot logs
5. Validate plugin metadata

### Commands Not Working

1. Verify command registration
2. Check permissions
3. Review command syntax
4. Check for conflicts with core commands
5. Test in isolation

### Performance Issues

1. Profile plugin code
2. Check for memory leaks
3. Review database queries
4. Optimize caching
5. Implement timeouts

## Support

- Documentation: https://docs.nero-bot.com/plugins
- Examples: https://github.com/nero-bot/plugin-examples
- Community: https://discord.gg/nero-bot
- Issues: https://github.com/nero-bot/issues
