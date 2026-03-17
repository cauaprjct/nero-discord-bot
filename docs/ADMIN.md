# Administrator Guide

## Overview

This guide covers administrative tasks for managing your Nero Discord Bot instance, including configuration, module management, permissions, moderation settings, and monitoring.

## Dashboard Access

### Logging In

1. Navigate to your dashboard URL (e.g., `https://dashboard.your-domain.com`)
2. Click "Login with Discord"
3. Authorize the application
4. Select your server from the dropdown

### Dashboard Overview

The dashboard provides:
- **Overview**: Key metrics and recent activity
- **Modules**: Enable/disable bot features
- **Permissions**: Configure role-based access
- **Moderation**: Set up auto-moderation rules
- **Webhooks**: Configure external integrations
- **Analytics**: View usage statistics and reports
- **Logs**: Search and export audit logs
- **Settings**: General bot configuration

## Module Management

### Available Modules

| Module | Description | Dependencies |
|--------|-------------|--------------|
| AI Service | Natural language processing | Gemini API Key |
| Moderation | Auto-moderation with context | AI Service (optional) |
| OCR Processor | Extract text from images | AI Service |
| Document Analyzer | Analyze PDF, DOCX, etc. | AI Service |
| Ticket System | Support ticket management | None |
| Welcome Module | AI-powered welcome messages | AI Service |
| Analytics | Usage metrics and reports | None |
| Scheduler | Command scheduling | None |
| Webhooks | External integrations | None |
| Plugins | Custom plugin support | None |

### Enabling Modules

**Via Dashboard:**
1. Navigate to "Modules" section
2. Toggle the switch for desired module
3. Configure module settings if needed
4. Click "Save Changes"

**Via API:**
```bash
curl -X POST https://api.your-domain.com/v1/tenants/{tenantId}/modules/ai/toggle \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"enabled": true}'
```

### Module Configuration

Each module has specific configuration options:

#### AI Service Configuration

```json
{
  "personality": "friendly and helpful",
  "maxContextMessages": 20,
  "temperature": 0.7,
  "maxTokens": 1000
}
```

#### Moderation Configuration

```json
{
  "sensitivity": "medium",
  "autoActions": {
    "spam": "delete",
    "toxicity": "warn",
    "nsfw": "ban"
  },
  "whitelist": ["example", "test"],
  "blacklist": [],
  "monitoredChannels": ["channel-id-1", "channel-id-2"]
}
```


## Permission Management

### Permission Levels

The bot uses a hierarchical permission system:

1. **Owner**: Full access to all features
2. **Administrator**: Manage bot configuration and users
3. **Moderator**: Execute moderation commands
4. **Support**: Manage tickets and help users
5. **Member**: Use basic commands
6. **Guest**: Limited access

### Configuring Permissions

**Via Dashboard:**
1. Navigate to "Permissions" section
2. Click "Add Permission"
3. Select resource type (command, module, channel)
4. Select resource (specific command or module)
5. Select action (execute, view, manage)
6. Select role
7. Click "Save"

**Permission Examples:**

```json
{
  "resourceType": "command",
  "resourceId": "ban",
  "action": "execute",
  "roleId": "moderator"
}
```

```json
{
  "resourceType": "module",
  "resourceId": "ai",
  "action": "use",
  "roleId": "member"
}
```

```json
{
  "resourceType": "channel",
  "resourceId": "channel-123",
  "action": "moderate",
  "roleId": "moderator"
}
```

### Best Practices

1. **Principle of Least Privilege**: Grant minimum necessary permissions
2. **Role Hierarchy**: Ensure bot role is above managed roles
3. **Regular Audits**: Review permissions quarterly
4. **Document Changes**: Keep track of permission modifications

## Moderation Setup

### Auto-Moderation Rules

Configure automatic content moderation:

**Sensitivity Levels:**
- **Low**: Only obvious violations
- **Medium**: Balanced detection (recommended)
- **High**: Strict moderation

**Auto-Actions:**
- **none**: Log only, no action
- **warn**: Send warning to user
- **delete**: Delete message
- **mute**: Temporarily mute user
- **kick**: Remove user from server
- **ban**: Permanently ban user

### Content Filters

**Spam Detection:**
- Repeated messages
- Excessive mentions
- Link spam
- Emoji spam

**Toxicity Detection:**
- Hate speech
- Harassment
- Threats
- Insults

**NSFW Detection:**
- Adult content
- Gore/violence
- Inappropriate images

### Whitelist and Blacklist

**Whitelist**: Terms that should never trigger moderation
```
example, test, demo, sample
```

**Blacklist**: Terms that always trigger moderation
```
badword1, badword2, slur1
```

### Monitored Channels

Select which channels to monitor:
- All channels (default)
- Specific channels only
- Exclude specific channels

### Context Analysis

Enable context-aware moderation:
- Analyzes conversation history
- Considers user reputation
- Differentiates educational vs. offensive use
- Reduces false positives

## Webhook Configuration

### Creating Webhooks

1. Navigate to "Webhooks" section
2. Click "Add Webhook"
3. Enter webhook URL
4. Select events to subscribe to
5. Add authentication headers (optional)
6. Configure retry policy
7. Click "Save"

### Available Events

- `moderation.action`: Moderation action executed
- `ticket.created`: New ticket created
- `ticket.closed`: Ticket closed
- `command.executed`: Command executed
- `user.joined`: User joined server
- `user.left`: User left server
- `error.critical`: Critical error occurred

### Webhook Payload Example

```json
{
  "event": "moderation.action",
  "tenantId": "tenant-123",
  "timestamp": "2024-01-15T10:30:00Z",
  "data": {
    "actionType": "ban",
    "userId": "user-456",
    "moderatorId": "user-789",
    "reason": "Spam detected",
    "confidence": 0.95
  }
}
```

### Testing Webhooks

Use the "Test" button to send a test payload to your webhook URL.

## Analytics and Reporting

### Dashboard Metrics

View real-time metrics:
- Commands executed
- Messages processed
- Moderation actions
- Active users
- AI requests
- Error rate

### Generating Reports

1. Navigate to "Analytics" section
2. Click "Generate Report"
3. Select report type:
   - Usage Report
   - Moderation Report
   - Performance Report
   - User Activity Report
4. Select time period (daily, weekly, monthly)
5. Select format (PDF, CSV)
6. Click "Generate"

### Scheduled Reports

Set up automatic report generation:
1. Click "Schedule Report"
2. Configure report settings
3. Set schedule (daily, weekly, monthly)
4. Add email recipients
5. Click "Save"

## Log Management

### Searching Logs

Use the log search interface:
1. Navigate to "Logs" section
2. Apply filters:
   - Date range
   - Log level (error, warn, info, debug)
   - Event type
   - User ID
   - Channel ID
3. Click "Search"

### Exporting Logs

1. Apply desired filters
2. Click "Export"
3. Select format (JSON, CSV)
4. Download file

### Log Retention

Configure log retention policy:
- Default: 90 days
- Minimum: 30 days
- Maximum: 365 days

## Rate Limiting

### Configuring Rate Limits

Set rate limits to prevent abuse:

**Per User:**
```json
{
  "window": 60,
  "maxRequests": 10
}
```

**Per Command:**
```json
{
  "command": "ask",
  "window": 60,
  "maxRequests": 5
}
```

**Per Role:**
```json
{
  "role": "premium",
  "window": 60,
  "maxRequests": 20
}
```

### Monitoring Rate Limits

View rate limit statistics:
- Most rate-limited users
- Most rate-limited commands
- Rate limit violations

## Backup and Recovery

### Automatic Backups

Backups are created automatically:
- **Daily**: Configuration backups
- **Weekly**: Full database backups
- **Monthly**: Archive backups

### Manual Backup

Create a manual backup:
1. Navigate to "Settings" > "Backup"
2. Click "Create Backup"
3. Wait for completion
4. Download backup file

### Restoring from Backup

1. Navigate to "Settings" > "Backup"
2. Click "Restore"
3. Select backup file
4. Confirm restoration
5. Wait for completion

**Warning**: Restoration will overwrite current configuration.

## Monitoring and Health

### Health Checks

Monitor bot health:
- Database connectivity
- Redis connectivity
- Discord API status
- Gemini API status
- Memory usage
- CPU usage

### Alerts

Configure alerts for:
- Bot offline
- High error rate
- API failures
- Resource exhaustion
- Rate limit violations

### Performance Metrics

Track performance:
- Command latency (p50, p95, p99)
- API response times
- Database query times
- Memory usage trends
- CPU usage trends

## Troubleshooting

### Bot Not Responding

1. Check bot status in dashboard
2. Verify bot is online in Discord
3. Check error logs
4. Verify API keys are valid
5. Check rate limits
6. Restart bot if necessary

### Moderation Not Working

1. Verify moderation module is enabled
2. Check monitored channels configuration
3. Review moderation rules
4. Check bot permissions
5. Review recent moderation logs

### Commands Failing

1. Check command permissions
2. Verify module dependencies
3. Review error logs
4. Check API status
5. Verify bot role hierarchy

### High Resource Usage

1. Check active connections
2. Review slow queries
3. Check for memory leaks
4. Review plugin performance
5. Consider scaling resources

## Best Practices

### Security

1. **Rotate Tokens**: Change Discord and API tokens regularly
2. **Limit Permissions**: Grant minimum necessary permissions
3. **Monitor Logs**: Review logs for suspicious activity
4. **Enable 2FA**: Require 2FA for admin accounts
5. **Secure Webhooks**: Use authentication headers

### Performance

1. **Monitor Metrics**: Track performance trends
2. **Optimize Queries**: Review slow database queries
3. **Cache Effectively**: Use Redis for frequently accessed data
4. **Rate Limit**: Prevent abuse with appropriate limits
5. **Scale Resources**: Add resources as needed

### Maintenance

1. **Regular Updates**: Keep bot updated
2. **Backup Regularly**: Verify backups are working
3. **Review Logs**: Check for errors and warnings
4. **Test Changes**: Test configuration changes in staging
5. **Document Changes**: Keep change log

## Support

### Getting Help

1. **Documentation**: https://docs.nero-bot.com
2. **GitHub Issues**: https://github.com/nero-bot/issues
3. **Discord Community**: https://discord.gg/nero-bot
4. **Email Support**: support@nero-bot.com

### Reporting Issues

When reporting issues, include:
- Bot version
- Error messages
- Steps to reproduce
- Expected vs actual behavior
- Relevant logs
- Configuration details

## Advanced Configuration

### Custom Commands

Create custom commands:
```bash
!command create <name> <response>
```

### Command Aliases

Add aliases for commands:
```bash
!alias add <alias> <command>
```

### Auto-Responses

Set up automatic responses:
```json
{
  "trigger": "hello",
  "response": "Hi there! How can I help you?",
  "channels": ["general"]
}
```

### Welcome Messages

Configure welcome messages:
```json
{
  "enabled": true,
  "channel": "welcome",
  "message": "Welcome {user} to {server}!",
  "useAI": true
}
```

## API Access

### Generating API Keys

1. Navigate to "Settings" > "API"
2. Click "Generate API Key"
3. Set permissions
4. Copy and store securely

### API Rate Limits

- Standard: 100 requests/minute
- Burst: 20 requests/second

### API Documentation

Full API documentation: https://docs.nero-bot.com/api

## Compliance

### Data Privacy

- User data is encrypted at rest
- Logs are retained per configuration
- Data can be exported or deleted on request
- GDPR compliant

### Audit Trail

All administrative actions are logged:
- Configuration changes
- Permission modifications
- Module enable/disable
- User actions

### Data Export

Export user data:
1. Navigate to "Settings" > "Data"
2. Click "Export Data"
3. Select data types
4. Download export file
