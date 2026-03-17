# Audit Logger Module

## Overview

The Audit Logger module provides comprehensive logging and auditing capabilities for the Nero Discord Bot. It tracks all significant actions, commands, errors, and system events with support for flexible querying and multiple export formats.

## Features

- **Action Logging**: Log moderation actions, commands, errors, configuration changes, and system events
- **Command Tracking**: Detailed logging of command executions with timing and results
- **Error Logging**: Comprehensive error tracking with stack traces and context
- **Flexible Querying**: Query logs by date range, action type, actor, target, and result
- **Export Formats**: Export logs in JSON or CSV format
- **Retention Management**: Automatic cleanup of old logs based on configurable retention policies

## Usage

### Basic Logging

```typescript
import auditLogger from './audit';

// Log a moderation action
await auditLogger.logAction(tenantId, {
  type: 'moderation',
  actor: userId,
  target: targetUserId,
  details: {
    action: 'warn',
    reason: 'Spam detected',
    confidence: 0.95,
  },
  result: 'success',
});

// Log a command execution
await auditLogger.logCommand(tenantId, {
  commandName: 'ban',
  args: ['@user', 'spam'],
  userId: moderatorId,
  channelId: channelId,
  result: 'success',
  executionTime: 150,
});

// Log an error
await auditLogger.logError(tenantId, error, {
  module: 'moderation',
  operation: 'analyzeMessage',
  messageId: message.id,
});
```

### Querying Logs

```typescript
// Query logs with filters
const logs = await auditLogger.queryLogs(tenantId, {
  startDate: new Date('2024-01-01'),
  endDate: new Date('2024-01-31'),
  actionTypes: ['moderation', 'command'],
  actorId: userId,
  result: 'success',
  limit: 50,
  offset: 0,
});

// Export logs as JSON
const jsonExport = await auditLogger.exportLogs(
  tenantId,
  { startDate: new Date('2024-01-01') },
  'json'
);

// Export logs as CSV
const csvExport = await auditLogger.exportLogs(
  tenantId,
  { actionTypes: ['moderation'] },
  'csv'
);
```

### Log Retention

```typescript
// Clean up logs older than 90 days
const deletedCount = await auditLogger.cleanupOldLogs(tenantId, 90);
console.log(`Deleted ${deletedCount} old log entries`);
```

## Action Types

The following action types are supported:

- `moderation`: Moderation actions (warn, mute, kick, ban)
- `command`: Command executions
- `error`: Error events
- `config_change`: Configuration changes
- `user_join`: User join events
- `user_leave`: User leave events
- `webhook`: Webhook events
- `plugin`: Plugin-related events
- `system`: System events

## Database Schema

The audit logger uses the `audit_logs` table:

```sql
CREATE TABLE audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID REFERENCES tenants(id) ON DELETE CASCADE,
  action_type VARCHAR(100) NOT NULL,
  actor_id VARCHAR(100) NOT NULL,
  target_id VARCHAR(100),
  details JSONB,
  result VARCHAR(50),
  timestamp TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_audit_logs_tenant_timestamp ON audit_logs(tenant_id, timestamp DESC);
CREATE INDEX idx_audit_logs_actor ON audit_logs(tenant_id, actor_id);
```

## Integration Examples

### With Moderation Engine

```typescript
import auditLogger from '../audit';

// After executing moderation action
await auditLogger.logAction(tenantId, {
  type: 'moderation',
  actor: moderatorId || 'system',
  target: userId,
  details: {
    action: moderationAction,
    reason: reason,
    confidence: result.confidence,
    categories: result.categories,
  },
  result: 'success',
});
```

### With Command Handler

```typescript
import auditLogger from '../audit';

// After command execution
await auditLogger.logCommand(tenantId, {
  commandName: command.name,
  args: args,
  userId: message.author.id,
  channelId: message.channel.id,
  guildId: message.guild?.id,
  result: result.success ? 'success' : 'failure',
  executionTime: executionTime,
  error: result.error,
});
```

## Best Practices

1. **Always log significant actions**: Moderation, configuration changes, and errors should always be logged
2. **Include context**: Provide relevant details in the `details` field for troubleshooting
3. **Use appropriate action types**: Choose the correct action type for better filtering and analysis
4. **Handle logging failures gracefully**: Don't let logging failures break core functionality
5. **Regular cleanup**: Schedule regular cleanup of old logs to manage database size
6. **Privacy considerations**: Be mindful of sensitive data in log details

## Performance Considerations

- Logs are written asynchronously to minimize impact on main operations
- Indexes on `tenant_id`, `timestamp`, and `actor_id` optimize query performance
- Use pagination (limit/offset) when querying large log sets
- Consider archiving old logs to separate storage for long-term retention

## Requirements Satisfied

- **Req 7.5**: Logging of moderation actions
- **Req 9.1**: Registration of all actions with timestamp, user, and reason
- **Req 9.2**: Registration of commands executed with parameters and result
- **Req 9.3**: Registration of errors and exceptions with stack trace
- **Req 9.4**: Query logs by period, user, event type, and channel
- **Req 9.5**: Configurable log retention per client instance
- **Req 9.6**: Export logs in JSON and CSV format
