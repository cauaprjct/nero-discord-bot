# Analytics Engine

The Analytics Engine provides comprehensive analytics and reporting capabilities for the Nero Discord Bot. It collects metrics, generates reports, calculates statistics, and supports data export in multiple formats.

## Features

- **Metrics Collection**: Record various types of metrics with custom dimensions
- **Report Generation**: Generate daily, weekly, and monthly reports
- **Statistics Calculation**: Calculate aggregate statistics with flexible querying
- **Data Export**: Export reports in PDF and CSV formats
- **Real-Time Metrics**: Provide real-time metrics for dashboards
- **Privacy-Respecting**: Aggregate data while respecting privacy configurations
- **Retention Management**: Automatic cleanup of old metrics

## Usage

### Recording Metrics

```typescript
import analyticsEngine from './analytics';

// Record a command execution metric
await analyticsEngine.recordMetric(tenantId, {
  type: 'command_executed',
  value: 1,
  dimensions: {
    commandName: 'help',
    userId: '123456789',
    channelId: '987654321',
    executionTime: '150',
  },
});

// Record a moderation action metric
await analyticsEngine.recordMetric(tenantId, {
  type: 'moderation_action',
  value: 1,
  dimensions: {
    actionType: 'warn',
    userId: '123456789',
    reason: 'spam',
  },
});
```

### Generating Reports

```typescript
// Generate a daily usage report
const report = await analyticsEngine.generateReport(tenantId, 'daily', 'usage');

console.log('Total commands:', report.data.summary.totalCommands);
console.log('Total messages:', report.data.summary.totalMessages);
console.log('Top commands:', report.data.details.topCommands);

// Generate a weekly moderation report
const moderationReport = await analyticsEngine.generateReport(tenantId, 'weekly', 'moderation');

console.log('Total actions:', moderationReport.data.summary.totalActions);
console.log('Actions by type:', moderationReport.data.details.actionsByType);
```

### Getting Statistics

```typescript
// Get statistics for command executions in the last 7 days
const stats = await analyticsEngine.getStatistics(tenantId, {
  startDate: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000),
  endDate: new Date(),
  metricTypes: ['command_executed'],
  groupBy: 'commandName',
});

console.log('Total commands:', stats.totalCount);
console.log('Average value:', stats.averageValue);
console.log('Breakdown by command:', stats.breakdown);
```

### Exporting Reports

```typescript
// Export report as CSV
const csvBuffer = await analyticsEngine.exportReport(tenantId, reportId, 'csv');
fs.writeFileSync('report.csv', csvBuffer);

// Export report as PDF
const pdfBuffer = await analyticsEngine.exportReport(tenantId, reportId, 'pdf');
fs.writeFileSync('report.pdf', pdfBuffer);
```

### Real-Time Metrics

```typescript
// Get real-time metrics for dashboard
const metrics = await analyticsEngine.getRealTimeMetrics(tenantId);

console.log('Active users:', metrics.activeUsers);
console.log('Commands per minute:', metrics.commandsPerMinute);
console.log('Messages per minute:', metrics.messagesPerMinute);
console.log('Error rate:', metrics.errorRate);
console.log('Average response time:', metrics.averageResponseTime);
```

### Cleanup Old Metrics

```typescript
// Clean up metrics older than 90 days
const deletedCount = await analyticsEngine.cleanupOldMetrics(tenantId, 90);
console.log(`Deleted ${deletedCount} old metrics`);
```

## Metric Types

The following metric types are supported:

- `command_executed`: A command was executed
- `message_processed`: A message was processed
- `moderation_action`: A moderation action was taken
- `ai_request`: An AI request was made
- `error_occurred`: An error occurred
- `user_joined`: A user joined the server
- `user_left`: A user left the server
- `ticket_created`: A ticket was created
- `ticket_closed`: A ticket was closed
- `webhook_sent`: A webhook was sent
- `plugin_loaded`: A plugin was loaded
- `api_call`: An external API call was made

## Report Types

The following report types are supported:

- `usage`: Usage statistics (commands, messages, channels)
- `moderation`: Moderation statistics (actions by type)
- `performance`: Performance statistics (response time, errors, API calls)
- `users`: User statistics (active users, new users, left users)

## Report Periods

The following report periods are supported:

- `daily`: Last 24 hours
- `weekly`: Last 7 days
- `monthly`: Last 30 days

## Dimensions

Metrics can include custom dimensions for flexible querying and aggregation. Common dimensions include:

- `userId`: The user who triggered the metric
- `channelId`: The channel where the metric occurred
- `commandName`: The name of the command (for command metrics)
- `actionType`: The type of action (for moderation metrics)
- `executionTime`: The execution time in milliseconds
- `errorType`: The type of error (for error metrics)

## Privacy Considerations

The Analytics Engine respects privacy by:

- Aggregating data at the tenant level
- Not storing personally identifiable information in metrics
- Supporting configurable retention policies
- Allowing tenants to disable analytics

## Database Schema

The Analytics Engine uses the following database table:

```sql
CREATE TABLE metrics (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID REFERENCES tenants(id) ON DELETE CASCADE,
  metric_type VARCHAR(100) NOT NULL,
  value DECIMAL(10,2) NOT NULL,
  dimensions JSONB,
  timestamp TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_metrics_tenant_type_timestamp 
  ON metrics(tenant_id, metric_type, timestamp DESC);
```

## Integration with Other Modules

The Analytics Engine integrates with:

- **Command Handler**: Records command execution metrics
- **Moderation Engine**: Records moderation action metrics
- **AI Service**: Records AI request metrics
- **Audit Logger**: Records error metrics
- **Ticket System**: Records ticket creation/closure metrics
- **Webhook Handler**: Records webhook send metrics
- **Plugin Manager**: Records plugin load metrics

## Performance Considerations

- Metrics are written asynchronously to avoid blocking operations
- Indexes are used for efficient querying
- Old metrics are automatically cleaned up based on retention policy
- Real-time metrics use optimized queries with time-based filtering

## Error Handling

The Analytics Engine handles errors gracefully:

- Failed metric recording is logged but doesn't interrupt operations
- Report generation errors are logged and re-thrown
- Export errors are logged and re-thrown
- Database errors are logged with full context

## Testing

See `tests/unit/analytics/` for unit tests covering:

- Metric recording
- Report generation
- Statistics calculation
- Export functionality
- Real-time metrics
- Cleanup operations
