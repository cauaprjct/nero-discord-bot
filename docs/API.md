# Nero Discord Bot - API Documentation

## Overview

This documentation covers the complete API surface of the Nero Discord Bot, a multi-tenant Discord bot platform with advanced AI capabilities powered by Google Gemini 2.5.

## Architecture

The bot follows a modular, multi-tenant architecture with the following key components:

- **Bot Core**: Central orchestration and lifecycle management
- **Command Handler**: Command parsing and execution
- **AI Service**: Integration with Gemini 2.5 for NLP and vision
- **Moderation Engine**: Automated content moderation with context analysis
- **Permission System**: Granular role-based access control
- **Plugin Manager**: Dynamic plugin loading and isolation
- **Analytics Engine**: Metrics collection and reporting
- **Webhook Handler**: External system integrations
- **Ticket System**: Support ticket management
- **Scheduler**: Command scheduling and automation

## Multi-Tenant Isolation

Each tenant (client) operates in a completely isolated environment:

- **Database**: Separate PostgreSQL schema per tenant
- **Redis**: Namespaced keys with tenant ID prefix
- **Configuration**: Per-tenant settings and module activation
- **Permissions**: Independent permission hierarchies

## Getting Started

### Installation

```bash
npm install nero-discord-bot
```

### Basic Usage

```typescript
import { BotCore } from 'nero-discord-bot';

const bot = new BotCore();

// Initialize a tenant
await bot.initialize('tenant-id', {
  discordToken: 'YOUR_DISCORD_TOKEN',
  commandPrefix: '!',
  modules: {
    ai: { enabled: true },
    moderation: { enabled: true }
  }
});
```

## Core Concepts

### Tenant Configuration

Each tenant has a configuration object that controls:
- Enabled modules
- Command prefix
- AI personality
- Moderation rules
- Permission settings
- Webhook endpoints

### Module System

Modules can be enabled/disabled per tenant:
- AI Module
- Moderation Module
- OCR Processor
- Document Analyzer
- Ticket System
- Welcome Module
- Analytics Engine

### Event System

The bot uses an event-driven architecture. All Discord events are routed through the Bot Core and dispatched to registered handlers.

## API Categories

Browse the API documentation by category:

- **Core Services**: Bot lifecycle, configuration, health checks
- **Command System**: Command registration, parsing, execution
- **AI Integration**: Gemini API integration, context management
- **Moderation**: Content analysis, action execution, context evaluation
- **Permissions**: Role management, permission checks
- **Analytics**: Metrics collection, report generation
- **Plugins**: Plugin loading, validation, isolation
- **Webhooks**: Event delivery, retry logic
- **Tickets**: Ticket creation, management, archival
- **Scheduler**: Command scheduling, recurrence
- **Backup**: Configuration backup, restoration
- **Monitoring**: Prometheus metrics, Elasticsearch logging

## Type Definitions

All interfaces and types are fully documented with TypeScript. Key types include:

- `TenantConfig`: Complete tenant configuration
- `Command`: Command definition and execution
- `ModerationResult`: Moderation analysis output
- `Permission`: Permission definition
- `Metric`: Analytics metric
- `Plugin`: Plugin structure
- `Webhook`: Webhook configuration
- `Ticket`: Support ticket
- `Schedule`: Scheduled command

## Error Handling

The API uses a consistent error handling strategy:

- **Validation Errors**: Input validation failures
- **Permission Errors**: Access denied
- **API Errors**: External API failures (with circuit breaker)
- **Database Errors**: Database operation failures
- **Plugin Errors**: Plugin execution failures (isolated)

All errors include:
- Error type
- User-friendly message
- Technical details (in logs)
- Error code (for support)

## Rate Limiting

Rate limits are enforced at multiple levels:
- Per user
- Per channel
- Per command
- Per tenant

Limits are configurable and enforced using Redis sliding windows.

## Testing

The codebase includes:
- Unit tests for all components
- Property-based tests for correctness
- Integration tests for external APIs
- End-to-end tests for complete flows

## Support

For questions or issues:
- GitHub Issues: [repository-url]
- Documentation: [docs-url]
- Discord: [discord-invite]

## License

MIT License - see LICENSE file for details
