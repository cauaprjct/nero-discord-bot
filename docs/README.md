# Nero Discord Bot - Documentation

Welcome to the comprehensive documentation for the Nero Discord Bot, a multi-tenant Discord bot platform with advanced AI capabilities powered by Google Gemini 2.5.

## Documentation Structure

### Getting Started

- **[Installation Guide](INSTALLATION.md)** - Complete setup instructions for development and production
- **[Quick Start](../QUICKSTART.md)** - Get up and running in minutes
- **[Commands Guide](COMMANDS.md)** - User command reference

### Administration

- **[Admin Guide](ADMIN.md)** - Configure and manage your bot instance
- **[Deployment Guide](DEPLOYMENT.md)** - Production deployment instructions
- **[Troubleshooting](TROUBLESHOOTING.md)** - Common issues and solutions

### Development

- **[API Documentation](API.md)** - TypeScript API reference
- **[REST API](REST-API.md)** - Dashboard REST API documentation
- **[Database Schema](DATABASE.md)** - Database structure and queries
- **[Plugin Development](PLUGINS.md)** - Create custom plugins
- **[Architecture](../ARCHITECTURE.md)** - System architecture overview

### Reference

- **[Design Document](../.kiro/specs/nero-discord/design.md)** - Technical design specification
- **[Requirements](../.kiro/specs/nero-discord/requirements.md)** - Functional requirements
- **[Contributing](../CONTRIBUTING.md)** - Contribution guidelines

## Quick Links

### For Users

- [How to use commands](COMMANDS.md)
- [Getting help](COMMANDS.md#getting-help)
- [Creating tickets](COMMANDS.md#ticket-commands)

### For Administrators

- [Module management](ADMIN.md#module-management)
- [Permission configuration](ADMIN.md#permission-management)
- [Moderation setup](ADMIN.md#moderation-setup)
- [Analytics and reporting](ADMIN.md#analytics-and-reporting)

### For Developers

- [Plugin API](PLUGINS.md#plugin-api)
- [REST API endpoints](REST-API.md#endpoints)
- [Database schema](DATABASE.md#core-tables)
- [Testing plugins](PLUGINS.md#testing-plugins)

### For DevOps

- [Docker deployment](DEPLOYMENT.md#docker-compose-deployment)
- [Kubernetes deployment](DEPLOYMENT.md#kubernetes-deployment)
- [Backup procedures](DEPLOYMENT.md#backup-and-recovery)
- [Monitoring setup](DEPLOYMENT.md#monitoring-setup)

## Features

### Core Features

- **Multi-Tenant Architecture**: Complete isolation between clients
- **Modular Design**: Enable/disable features per tenant
- **AI Integration**: Natural language processing with Gemini 2.5
- **Auto-Moderation**: Context-aware content moderation
- **Permission System**: Granular role-based access control
- **Analytics**: Comprehensive usage metrics and reporting

### AI Capabilities

- **Natural Language Processing**: Conversational AI with context
- **Image Analysis**: Visual content understanding
- **OCR**: Text extraction from images
- **Document Analysis**: PDF, DOCX, XLSX, CSV processing
- **Context Awareness**: Maintains conversation history

### Moderation Features

- **Spam Detection**: Automated spam filtering
- **Toxicity Detection**: Hate speech and harassment detection
- **NSFW Detection**: Adult content filtering
- **Context Analysis**: Reduces false positives
- **Auto-Actions**: Configurable automated responses
- **Whitelist/Blacklist**: Custom term filtering

### Integration Features

- **Webhooks**: External system integrations
- **REST API**: Programmatic access
- **Plugin System**: Custom functionality
- **Scheduler**: Automated command execution
- **Ticket System**: Support ticket management

### Monitoring Features

- **Prometheus Metrics**: Performance monitoring
- **Grafana Dashboards**: Visual analytics
- **Elasticsearch Logging**: Centralized log management
- **Health Checks**: Component status monitoring
- **Alerts**: Automated issue notifications

## System Requirements

### Minimum Requirements

- **CPU**: 2 cores
- **RAM**: 4 GB
- **Storage**: 20 GB SSD
- **OS**: Linux, macOS, or Windows with WSL2

### Recommended Requirements

- **CPU**: 4 cores
- **RAM**: 8 GB
- **Storage**: 100 GB SSD
- **Network**: 1 Gbps

### Software Dependencies

- Node.js 20+
- PostgreSQL 16+
- Redis 7+
- Docker 20+ (optional)

## Installation

### Quick Install (Docker)

```bash
# Clone repository
git clone https://github.com/your-org/nero-discord-bot.git
cd nero-discord-bot

# Configure environment
cp .env.example .env
nano .env

# Start services
docker-compose up -d

# Run migrations
docker-compose exec bot npm run db:migrate

# Create tenant
docker-compose exec bot npm run create-tenant
```

See [Installation Guide](INSTALLATION.md) for detailed instructions.

## Configuration

### Basic Configuration

```env
# Discord
DISCORD_CLIENT_ID=your_client_id
DISCORD_CLIENT_SECRET=your_client_secret

# Gemini AI
GEMINI_API_KEY=your_api_key

# Database
DATABASE_HOST=postgres
DATABASE_PORT=5432
DATABASE_NAME=nero_bot
DATABASE_USER=postgres
DATABASE_PASSWORD=your_password

# Redis
REDIS_HOST=redis
REDIS_PORT=6379
REDIS_PASSWORD=your_password
```

### Module Configuration

Enable/disable modules per tenant:

```json
{
  "modules": {
    "ai": { "enabled": true },
    "moderation": { "enabled": true },
    "tickets": { "enabled": true },
    "analytics": { "enabled": true }
  }
}
```

See [Admin Guide](ADMIN.md#module-management) for details.

## Usage Examples

### User Commands

```
!help                    # List all commands
!ask What is AI?         # Ask AI a question
!ticket support Help!    # Create support ticket
!userinfo @user          # Get user information
```

### Admin Commands

```
!config                  # View configuration
!warn @user Spam         # Warn a user
!ban @user Violation     # Ban a user
!schedule daily backup   # Schedule command
```

See [Commands Guide](COMMANDS.md) for complete reference.

## API Usage

### REST API

```bash
# Get tenant information
curl -X GET https://api.your-domain.com/v1/tenants/{tenantId} \
  -H "Authorization: Bearer YOUR_TOKEN"

# Update configuration
curl -X PUT https://api.your-domain.com/v1/tenants/{tenantId}/config \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"commandPrefix": "!"}'
```

See [REST API Documentation](REST-API.md) for complete reference.

### TypeScript API

```typescript
import { BotCore } from 'nero-bot';

const bot = new BotCore();

await bot.initialize('tenant-id', {
  discordToken: 'YOUR_TOKEN',
  commandPrefix: '!',
  modules: {
    ai: { enabled: true }
  }
});
```

See [API Documentation](API.md) for complete reference.

## Plugin Development

### Basic Plugin

```typescript
import { Plugin, PluginContext } from 'nero-bot';

export default class MyPlugin implements Plugin {
  id = 'my-plugin';
  name = 'My Plugin';
  version = '1.0.0';
  
  commands = [
    {
      name: 'mycommand',
      description: 'My custom command',
      execute: async (ctx) => {
        return {
          success: true,
          response: 'Hello from my plugin!'
        };
      }
    }
  ];
}
```

See [Plugin Development Guide](PLUGINS.md) for complete reference.

## Deployment

### Docker Compose

```bash
# Production deployment
docker-compose -f docker-compose.production.yml up -d
```

### Kubernetes

```bash
# Deploy to Kubernetes
kubectl apply -f k8s/
```

See [Deployment Guide](DEPLOYMENT.md) for complete instructions.

## Monitoring

### Prometheus Metrics

```bash
# View metrics
curl http://localhost:9090/metrics
```

### Grafana Dashboards

Access Grafana at `http://localhost:3001`

Default dashboards:
- Overview
- Performance
- Errors
- Tenant Usage

### Logs

```bash
# View logs
docker-compose logs -f bot

# Search logs
docker-compose logs bot | grep ERROR
```

See [Deployment Guide](DEPLOYMENT.md#monitoring-setup) for setup instructions.

## Troubleshooting

### Common Issues

- [Bot not responding](TROUBLESHOOTING.md#bot-not-responding-to-commands)
- [Database connection issues](TROUBLESHOOTING.md#connection-pool-exhausted)
- [High memory usage](TROUBLESHOOTING.md#high-memory-usage)
- [Plugin not loading](TROUBLESHOOTING.md#plugin-not-loading)

See [Troubleshooting Guide](TROUBLESHOOTING.md) for complete reference.

## Support

### Documentation

- **Website**: https://docs.nero-bot.com
- **GitHub**: https://github.com/nero-bot/nero-discord-bot
- **Wiki**: https://github.com/nero-bot/nero-discord-bot/wiki

### Community

- **Discord**: https://discord.gg/nero-bot
- **Forum**: https://forum.nero-bot.com
- **Stack Overflow**: Tag `nero-bot`

### Professional Support

- **Email**: support@nero-bot.com
- **Emergency**: emergency@nero-bot.com
- **Enterprise**: enterprise@nero-bot.com

## Contributing

We welcome contributions! See [Contributing Guide](../CONTRIBUTING.md) for:

- Code of conduct
- Development setup
- Coding standards
- Pull request process
- Testing requirements

## License

This project is licensed under the MIT License - see the [LICENSE](../LICENSE) file for details.

## Changelog

See [CHANGELOG.md](../CHANGELOG.md) for version history and release notes.

## Roadmap

See [ROADMAP.md](../ROADMAP.md) for planned features and improvements.

## Acknowledgments

- Discord.js team for the excellent Discord library
- Google for the Gemini AI API
- PostgreSQL and Redis communities
- All contributors and users

## Additional Resources

### Tutorials

- [Getting Started Tutorial](tutorials/getting-started.md)
- [Creating Your First Plugin](tutorials/first-plugin.md)
- [Setting Up Moderation](tutorials/moderation-setup.md)
- [Deploying to Production](tutorials/production-deployment.md)

### Videos

- [Installation Walkthrough](https://youtube.com/watch?v=...)
- [Admin Dashboard Tour](https://youtube.com/watch?v=...)
- [Plugin Development](https://youtube.com/watch?v=...)

### Blog Posts

- [Introducing Nero Bot](https://blog.nero-bot.com/introducing-nero-bot)
- [AI-Powered Moderation](https://blog.nero-bot.com/ai-moderation)
- [Multi-Tenant Architecture](https://blog.nero-bot.com/multi-tenant)

## FAQ

### General Questions

**Q: Is Nero Bot free?**
A: Yes, Nero Bot is open source and free to use.

**Q: Can I use it for commercial purposes?**
A: Yes, under the MIT license.

**Q: How many servers can one instance support?**
A: Depends on resources, typically 50-100 tenants per instance.

### Technical Questions

**Q: Which databases are supported?**
A: PostgreSQL 16+ is required. Redis 7+ for caching.

**Q: Can I use a different AI provider?**
A: Currently only Gemini 2.5 is supported, but the architecture allows for other providers.

**Q: Is there a hosted version?**
A: Not yet, but it's on the roadmap.

### Support Questions

**Q: Where can I get help?**
A: Discord community, GitHub issues, or email support.

**Q: How do I report a bug?**
A: Create an issue on GitHub with details and logs.

**Q: Can I request features?**
A: Yes! Create a feature request on GitHub.

---

**Last Updated**: January 2024
**Documentation Version**: 1.0.0
**Bot Version**: 1.0.0
