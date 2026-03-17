# Monitoring and Observability

This module implements comprehensive monitoring and observability for the Nero Discord Bot using Prometheus, Grafana, and Elasticsearch.

## Architecture

```
┌─────────────────┐
│   Nero Bot      │
│                 │
│  ┌───────────┐  │
│  │Prometheus │  │──────┐
│  │ Exporter  │  │      │
│  └───────────┘  │      │
│                 │      │
│  ┌───────────┐  │      │
│  │Elasticsearch│ │──────┼────┐
│  │  Logger   │  │      │    │
│  └───────────┘  │      │    │
└─────────────────┘      │    │
                         │    │
                    ┌────▼────▼───┐
                    │  Prometheus │
                    │   (Scrape)  │
                    └──────┬──────┘
                           │
                    ┌──────▼──────┐
                    │   Grafana   │
                    │ (Visualize) │
                    └─────────────┘
                           │
                    ┌──────▼──────┐
                    │Elasticsearch│
                    │   (Logs)    │
                    └─────────────┘
```

## Components

### 1. PrometheusExporter

Exports metrics in Prometheus format:

- **Command Metrics**: Execution count, duration, errors
- **Moderation Metrics**: Actions taken, violations detected, false positives
- **API Metrics**: Calls, duration, errors, tokens used, cost
- **Message Metrics**: Messages processed, rate
- **User Metrics**: Active users, joins, leaves
- **System Metrics**: Error rate, circuit breaker states

**Usage:**

```typescript
import prometheusExporter from './monitoring/PrometheusExporter';

// Record command execution
prometheusExporter.recordCommand('tenant-123', 'ban', 0.5, 'success');

// Record API call
prometheusExporter.recordAPICall('tenant-123', 'gemini', '/v1/chat', 1.2, 200);

// Record moderation action
prometheusExporter.recordModerationAction('tenant-123', 'warn', 'channel-456');
```

### 2. MetricsServer

HTTP server that exposes metrics endpoint for Prometheus scraping:

- **Endpoint**: `http://localhost:9090/metrics`
- **Health Check**: `http://localhost:9090/health`

**Usage:**

```typescript
import metricsServer from './monitoring/MetricsServer';

// Start metrics server
metricsServer.start();

// Stop metrics server
await metricsServer.stop();
```

### 3. ElasticsearchLogger

Sends logs to Elasticsearch for centralized log aggregation:

- **Index Pattern**: `nero-logs-YYYY.MM.DD`
- **ILM Policy**: Automatic retention and deletion
- **Mappings**: Optimized for log queries

**Usage:**

```typescript
import elasticsearchLogger from './monitoring/ElasticsearchLogger';

// Initialize
await elasticsearchLogger.initialize({
  node: 'http://localhost:9200',
  enabled: true,
});

// Log event
await elasticsearchLogger.log({
  level: 'info',
  message: 'Command executed',
  tenantId: 'tenant-123',
  commandName: 'ban',
  userId: 'user-456',
  result: 'success',
});

// Search logs
const results = await elasticsearchLogger.search({
  tenantId: 'tenant-123',
  level: 'error',
  startDate: new Date('2024-01-01'),
  limit: 100,
});
```

### 4. MonitoringIntegration

Integrates monitoring with existing components (AnalyticsEngine, APIUsageTracker, AuditLogger):

**Usage:**

```typescript
import monitoringIntegration from './monitoring/MonitoringIntegration';

// Initialize
await monitoringIntegration.initialize();

// Record command (updates Prometheus + Analytics + Audit)
await monitoringIntegration.recordCommand(
  'tenant-123',
  'ban',
  500, // execution time in ms
  'success'
);

// Record API call (updates Prometheus + Usage Tracker + Analytics)
await monitoringIntegration.recordAPICall(
  'tenant-123',
  'gemini',
  '/v1/chat',
  'POST',
  200,
  1200, // response time in ms
  1500, // tokens used
  0.003 // cost in USD
);
```

## Grafana Dashboards

### 1. Overview Dashboard

General system overview:
- Total commands, messages, moderation actions
- Commands/messages per second
- Command duration percentiles
- API calls by service
- Active users
- Memory usage

### 2. Tenant Usage Dashboard

Per-tenant metrics:
- Commands by type
- Command success rate
- API token usage
- API cost
- Moderation actions
- User activity

**Variables**: Select tenant from dropdown

### 3. Performance Dashboard

System performance metrics:
- Command latency percentiles
- API call latency by service
- CPU and memory usage
- Event loop lag
- Database query performance
- Redis operations
- Throughput by operation

### 4. Errors & Alerts Dashboard

Error tracking and alerting:
- Error rate over time
- Command errors by type
- API errors by service
- Circuit breaker states
- Failed API calls
- Moderation false positives
- Recent errors timeline
- System health indicators

## Prometheus Alerts

### Critical Alerts

- **CriticalErrorRate**: Error rate > 10% for 2 minutes
- **BotInstanceDown**: Bot not responding for 1 minute

### Warning Alerts

- **HighErrorRate**: Error rate > 5% for 5 minutes
- **HighAPIFailureRate**: API failure rate > 10% for 5 minutes
- **CircuitBreakerOpen**: Circuit breaker open for 1 minute
- **SlowCommandExecution**: p95 latency > 5s for 10 minutes
- **HighAPITokenUsage**: > 100k tokens/hour for 5 minutes
- **HighAPICost**: > $10/hour for 5 minutes
- **HighMemoryUsage**: > 2GB for 5 minutes
- **DatabaseConnectionPoolExhausted**: > 80% pool usage for 5 minutes
- **HighCPUUsage**: > 80% for 5 minutes
- **HighDiskUsage**: < 20% free space for 5 minutes
- **HighRedisMemoryUsage**: > 80% of max memory for 5 minutes

### Info Alerts

- **HighModerationActionRate**: > 10 actions/sec for 10 minutes

## Setup

### 1. Install Dependencies

```bash
npm install
```

### 2. Start Monitoring Stack

```bash
docker-compose up -d prometheus grafana elasticsearch postgres-exporter redis-exporter node-exporter
```

### 3. Initialize in Bot

```typescript
import metricsServer from './monitoring/MetricsServer';
import elasticsearchLogger from './monitoring/ElasticsearchLogger';
import monitoringIntegration from './monitoring/MonitoringIntegration';

// Start metrics server
metricsServer.start();

// Initialize Elasticsearch
await elasticsearchLogger.initialize({
  node: process.env.ELASTICSEARCH_URL || 'http://localhost:9200',
  enabled: process.env.ELASTICSEARCH_ENABLED === 'true',
});

// Create ILM policy (30 days retention)
await elasticsearchLogger.createILMPolicy(30);

// Initialize monitoring integration
await monitoringIntegration.initialize();
```

### 4. Access Dashboards

- **Prometheus**: http://localhost:9091
- **Grafana**: http://localhost:3001 (admin/admin)
- **Elasticsearch**: http://localhost:9200

## Configuration

### Environment Variables

```env
# Metrics Server
METRICS_PORT=9090

# Elasticsearch
ELASTICSEARCH_URL=http://localhost:9200
ELASTICSEARCH_ENABLED=true
ELASTICSEARCH_LOG_RETENTION_DAYS=30

# Prometheus
PROMETHEUS_URL=http://localhost:9091
```

### Retention Policies

**Prometheus**:
- Default retention: 15 days
- Configure in `prometheus.yml`: `--storage.tsdb.retention.time=15d`

**Elasticsearch**:
- Configurable via ILM policy
- Default: 30 days
- Hot phase: 7 days
- Warm phase: 7-30 days
- Delete phase: > 30 days

## Best Practices

### 1. Metric Naming

Follow Prometheus naming conventions:
- Use `_total` suffix for counters
- Use `_seconds` suffix for durations
- Use snake_case for metric names
- Include unit in metric name

### 2. Label Cardinality

Avoid high-cardinality labels:
- ✅ Good: `tenant_id`, `command_name`, `service`
- ❌ Bad: `user_id`, `message_id`, `timestamp`

### 3. Log Levels

Use appropriate log levels:
- **debug**: Detailed debugging information
- **info**: General informational messages
- **warn**: Warning messages (potential issues)
- **error**: Error messages (actual problems)

### 4. Alert Thresholds

Tune alert thresholds based on your workload:
- Start with conservative thresholds
- Monitor false positive rate
- Adjust based on historical data

## Troubleshooting

### Metrics Not Appearing

1. Check metrics server is running: `curl http://localhost:9090/metrics`
2. Check Prometheus is scraping: http://localhost:9091/targets
3. Check for errors in bot logs

### Elasticsearch Connection Failed

1. Check Elasticsearch is running: `curl http://localhost:9200`
2. Check network connectivity
3. Verify ELASTICSEARCH_URL is correct
4. Check Elasticsearch logs: `docker logs nero-elasticsearch`

### Grafana Dashboards Not Loading

1. Check datasources are configured: Grafana > Configuration > Data Sources
2. Check Prometheus URL is correct
3. Check Elasticsearch URL is correct
4. Verify dashboards are provisioned: Grafana > Dashboards

### High Memory Usage

1. Check Prometheus retention settings
2. Reduce metric cardinality
3. Increase scrape interval
4. Check for metric explosion (too many unique label combinations)

## Performance Impact

### Prometheus Exporter

- **Memory**: ~10-50 MB (depends on metric cardinality)
- **CPU**: < 1% (negligible)
- **Latency**: < 1ms per metric recording

### Elasticsearch Logger

- **Memory**: ~20-100 MB (buffering)
- **CPU**: < 2% (async writes)
- **Latency**: < 5ms per log (async, non-blocking)

### Total Overhead

- **Memory**: ~50-200 MB
- **CPU**: < 5%
- **Network**: ~1-10 KB/s (metrics scraping + log shipping)

## Integration with Existing Components

### AnalyticsEngine

MonitoringIntegration automatically records metrics to both Prometheus and AnalyticsEngine:

```typescript
// This records to both systems
await monitoringIntegration.recordCommand('tenant-123', 'ban', 500, 'success');
```

### APIUsageTracker

API calls are tracked in Prometheus, APIUsageTracker, and AnalyticsEngine:

```typescript
// This updates all three systems
await monitoringIntegration.recordAPICall(
  'tenant-123',
  'gemini',
  '/v1/chat',
  'POST',
  200,
  1200,
  1500,
  0.003
);
```

### AuditLogger

Errors are logged to both AuditLogger and Elasticsearch:

```typescript
// This logs to both systems
await monitoringIntegration.recordError('tenant-123', error, context);
```

## Future Enhancements

- [ ] Distributed tracing with Jaeger/Tempo
- [ ] Custom alerting via webhooks
- [ ] Anomaly detection with ML
- [ ] Cost optimization recommendations
- [ ] Automated performance tuning
- [ ] Multi-region aggregation
- [ ] Real-time dashboard updates via WebSocket
- [ ] Mobile app for monitoring
