# Plugin Manager

The Plugin Manager provides a flexible system for extending bot functionality through plugins.

## Features

- **Plugin Discovery**: Automatically discover plugins from configured directories
- **Validation**: Validate plugin structure and dependencies before loading
- **Isolation**: Execute plugins with error boundaries and timeouts
- **Hot-Reload**: Reload plugins without restarting the bot
- **Command Registration**: Automatically register plugin commands
- **Event Handlers**: Register custom event handlers from plugins

## Plugin Structure

A plugin must implement the `IPlugin` interface:

```typescript
import { IPlugin, PluginContext } from './interfaces/IPluginManager';
import { Command } from '../commands/interfaces/ICommandHandler';
import { DiscordEvent } from '../core/interfaces/IBotCore';

export default class MyPlugin implements IPlugin {
  readonly id = 'my-plugin';
  readonly name = 'My Plugin';
  readonly version = '1.0.0';
  readonly author = 'Your Name';
  readonly description = 'A sample plugin';
  readonly dependencies = []; // Optional: other plugin IDs

  // Optional lifecycle hooks
  async onLoad(context: PluginContext): Promise<void> {
    context.logger.info('Plugin loaded');
  }

  async onUnload(context: PluginContext): Promise<void> {
    context.logger.info('Plugin unloaded');
  }

  // Optional commands
  commands: Command[] = [
    {
      name: 'myplugin',
      description: 'My plugin command',
      parameters: [],
      permissions: [],
      execute: async (context) => {
        return {
          success: true,
          response: 'Hello from my plugin!',
          executionTime: 0,
        };
      },
    },
  ];

  // Optional event handlers
  eventHandlers = new Map([
    [
      DiscordEvent.MESSAGE_CREATE,
      async (tenantId, data) => {
        // Handle message creation event
      },
    ],
  ]);
}
```

## Usage

### Loading a Plugin

```typescript
const pluginManager = new PluginManager();

// Load plugin from file
const pluginInfo = await pluginManager.loadPlugin(tenantId, './plugins/my-plugin.js');

if (pluginInfo.loaded) {
  console.log(`Plugin ${pluginInfo.name} loaded successfully`);
} else {
  console.error(`Failed to load plugin: ${pluginInfo.error}`);
}
```

### Discovering Plugins

```typescript
// Discover all plugins in a directory
const plugins = await pluginManager.discoverPlugins('./plugins');

for (const plugin of plugins) {
  console.log(`Found plugin: ${plugin.name} v${plugin.version}`);
}
```

### Reloading a Plugin

```typescript
// Reload plugin (useful for development)
await pluginManager.reloadPlugin(tenantId, 'my-plugin');
```

### Unloading a Plugin

```typescript
// Unload plugin
await pluginManager.unloadPlugin(tenantId, 'my-plugin');
```

## Configuration

Configure the plugin manager in your tenant configuration:

```typescript
{
  pluginDirectory: './plugins',
  autoLoadPlugins: true
}
```

## Error Handling

The plugin manager implements several safety mechanisms:

1. **Validation**: Plugins are validated before loading
2. **Timeouts**: Plugin operations timeout after 30 seconds
3. **Error Boundaries**: Plugin errors don't affect other plugins or core modules
4. **Auto-Disable**: Plugins are automatically disabled after failures

## Plugin Validation

Plugins are validated for:

- Required fields (id, name, version, author)
- Semver version format
- Dependency availability
- Command structure
- Event handler structure

## Best Practices

1. **Use Semantic Versioning**: Follow semver for plugin versions
2. **Declare Dependencies**: List all plugin dependencies
3. **Handle Errors**: Implement proper error handling in your plugin
4. **Clean Up**: Implement `onUnload` to clean up resources
5. **Test Thoroughly**: Test your plugin in isolation before deployment
6. **Document**: Provide clear documentation for your plugin

## Security Considerations

- Plugins run in the same process as the bot
- Plugins have access to the tenant context
- Validate all plugin inputs
- Review plugin code before loading
- Use the plugin directory configuration to control which plugins can be loaded

## Limitations

- Plugins cannot access data from other tenants
- Plugin operations timeout after 30 seconds
- Failed plugins are automatically disabled
- Hot-reload clears the require cache
