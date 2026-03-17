# Monitoring and Observability Integration Guide

This document provides a complete guide for integrating the monitoring and observability system into the Nero Discord Bot.

## Overview

The monitoring system consists of three main components:

1. **Prometheus** - Metrics collection and alerting
2. **Grafana** - Visualization and dashboards
3. **Elasticsearch** - Log aggregation and search

## Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                      Nero Discord Bot                        │
│                                                              │
│  ┌──────────────────┐  ┌──────────────────┐                │
│  │ PrometheusExporter│  │ElasticsearchLogger│               │
│  │  (Metrics)        │  │    (Logs)         │               │
│  └────────┬──────────┘  └────────┬──────────┘               │
│           │                      │                           │
│  ┌────────▼──────────────────────▼──────────┐               │
│  │     MonitoringIntegration                │               │
│  │  (Unified Interface)                     │               │
│  └────────┬──────────────────────┬──────────┘               │
│           │                      │                           │
│  ┌────────▼──────────┐  ┌────────▼──────────┐              │
│  │  AnalyticsEngine  │  │   AuditLogger     │              │
│  │  APIUsageTracker  │  │                   │              │
│  └───────────────────┘  └───────────────────┘              │
└─────────────────────────────────────────────────────────────┘
                          │                │
                          ▼                ▼
              ┌───────────────┐  ┌──────────────┐
              │  Prometheus   │  │Elasticsearch │
              │   (Scrape)    │  │   (Index)    │
              └───────┬───────┘  └──────────────┘
                      │
              ┌───────▼───────┐
              │    Grafana    │
              │  (Visualize)  │
              └───────────────┘
```

## Quick Integration

### Step 1: Initialize Monitoring

Add to your main bot file (e.g., `src/index.ts`):

```typescript
import {
  metricsServer,
  elasticsearchLogger,
  monitoringIntegration,
} from './monitoring';
import logger from './utils/logger';

async function initializeBot() {
  try {
    // Initialize monitoring first
    await initializeMonitoring();
    
    // Then initialize bot components
    await initializeBotCore();
    
    logger.info('Bot initialized successfully');
  } catch (error) {
    logger.error('Failed to initialize bot', { error });
    process.exit(1);
  }
}

async function initializeMonitoring() {
  // Start Prometheus metrics server
  metricsServer.start();
  
  // Initialize Elasticsearch logger
  await elasticsearchLogger.initialize({
    node: process.env.ELASTICSEARCH_URL || 'http://localhost:9200',
    enabled: process.env.ELASTICSEARCH_ENABLED === 'true',
  });
  
  // Create ILM policy for log retention
  const retentionDays = parseInt(process.env.ELASTICSEARCH_LOG_RETENTION_DAYS || '30');
  await elasticsearchLogger.createILMPolicy(retentionDays);
  
  // Initialize monitoring integration
  await monitoringIntegration.initialize();
  
  logger.info('Monitoring initialized', {
    metricsPort: 9090,
    elasticsearchEnabled: process.env.ELASTICSEARCH_ENABLED === 'true',
    retentionDays,
  });
}

// Start bot
initializeBot();
```

### Step 2: Integrate with Command Handler

```typescript
import { monitoringIntegration } from './monitoring';
import logger from './utils/logger';

export class CommandHandler {
  async executeCommand(
    tenantId: string,
    message: Message,
    commandName: string,
    args: string[]
  ): Promise<void> {
    const startTime = Date.now();
    let status: 'success' | 'failure' = 'success';
    let error: string | undefined;

    try {
      // Execute command
      const command = this.commands.get(commandName);
      if (!command) {
        throw new Error(`Command not found: ${commandName}`);
      }

      await command.execute({ tenantId, message, args });
      
      logger.info('Command executed', {
        tenantId,
        commandName,
        userId: message.author.id,
        channelId: message.channel.id,
      });
    } catch (err) {
      status = 'failure';
      error = err instanceof Error ? err.message : 'Unknown error';
      
      logger.error('Command execution failed', {
        tenantId,
        commandName,
        error: err,
      });
      
      // Record error
      await monitoringIntegration.recordError(tenantId, err as Error, {
        commandName,
        userId: message.author.id,
        channelId: message.channel.id,
      });
      
      throw err;
    } finally {
      const executionTime = Date.now() - startTime;
      
      // Record command metrics
      await monitoringIntegration.recordCommand(
        tenantId,
        commandName,
        executionTime,
        status,
        error
      );
    }
  }
}
```

### Step 3: Integrate with AI Service

```typescript
import { monitoringIntegration } from './monitoring';
import logger from './utils/logger';

export class AIService {
  async processText(
    tenantId: string,
    prompt: string,
    context?: ConversationContext
  ): Promise<AIResponse> {
    const startTime = Date.now();
    
    try {
      const response = await this.geminiClient.generateContent({
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
      });
      
      const responseTime = Date.now() - startTime;
      const tokensUsed = response.usageMetadata?.totalTokenCount || 0;
      const cost = this.calculateCost(tokensUsed);
      
      // Record API call metrics
      await monitoringIntegration.recordAPICall(
        tenantId,
        'gemini',
        '/v1/generateContent',
        'POST',
        200,
        responseTime,
        tokensUsed,
        cost
      );
      
      logger.info('AI request processed', {
        tenantId,
        tokensUsed,
        cost,
        responseTime,
      });
      
      return {
        text: response.text(),
        tokensUsed,
        cost,
      };
    } catch (error) {
      const responseTime = Date.now() - startTime;
      
      // Record failed API call
      await monitoringIntegration.recordAPICall(
        tenantId,
        'gemini',
        '/v1/generateContent',
        'POST',
        500,
        responseTime
      );
      
      logger.error('AI request failed', { tenantId, error });
      throw error;
    }
  }
  
  private calculateCost(tokens: number): number {
    // Gemini 2.5 pricing (example)
    const costPerToken = 0.000002; // $0.002 per 1K tokens
    return tokens * costPerToken;
  }
}
```

### Step 4: Integrate with Moderation Engine

```typescript
import { monitoringIntegration } from './monitoring';
import logger from './utils/logger';

export class ModerationEngine {
  async analyzeMessage(
    tenantId: string,
    message: Message
  ): Promise<ModerationResult> {
    try {
      // Analyze message
      const result = await this.performAnalysis(message);
      
      if (result.isViolation) {
        // Execute moderation action
        await this.executeAction(tenantId, message, result.suggestedAction);
        
        // Record moderation metrics
        await monitoringIntegration.recordModerationAction(
          tenantId,
          result.suggestedAction,
          message.channel.id,
          result.violationType,
          result.confidence
        );
        
        logger.info('Moderation action taken', {
          tenantId,
          action: result.suggestedAction,
          violationType: result.violationType,
          confidence: result.confidence,
          userId: message.author.id,
          channelId: message.channel.id,
        });
      }
      
      return result;
    } catch (error) {
      logger.error('Moderation analysis failed', { tenantId, error });
      throw error;
    }
  }
  
  async recordFalsePositive(
    tenantId: string,
    violationType: string
  ): Promise<void> {
    // Record false positive for learning
    await monitoringIntegration.recordError(tenantId, new Error('False positive'), {
      type: 'moderation_false_positive',
      violationType,
    });
    
    logger.info('False positive recorded', { tenantId, violationType });
  }
}
```

### Step 5: Integrate with Message Processing

```typescript
import { monitoringIntegration } from './monitoring';

export class MessageProcessor {
  async processMessage(tenantId: string, message: Message): Promise<void> {
    // Record message processing
    await monitoringIntegration.recordMessage(tenantId, message.channel.id);
    
    // Process message...
  }
}
```

### Step 6: Integrate with User Events

```typescript
import { monitoringIntegration } from './monitoring';

export class UserEventHandler {
  async onUserJoin(tenantId: string, member: GuildMember): Promise<void> {
    // Record user join
    await monitoringIntegration.recordUserJoin(tenantId, member.guild.id);
    
    // Handle user join...
  }
  
  async onUserLeave(tenantId: string, member: GuildMember): Promise<void> {
    // Record user leave
    await monitoringIntegration.recordUserLeave(tenantId, member.guild.id);
    
    // Handle user leave...
  }
}
```

## Environment Configuration

Add to `.env`:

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

## Docker Compose

The monitoring stack is already configured in `docker-compose.yml`. Start it with:

```bash
docker-compose up -d prometheus grafana elasticsearch postgres-exporter redis-exporter node-exporter
```

## Accessing Dashboards

After starting the monitoring stack:

- **Prometheus**: http://localhost:9091
- **Grafana**: http://localhost:3001 (admin/admin)
- **Elasticsearch**: http://localhost:9200
- **Bot Metrics**: http://localhost:9090/metrics

## Available Dashboards

Grafana includes 4 pre-configured dashboards:

1. **Overview** - General system metrics
2. **Tenant Usage** - Per-tenant usage and costs
3. **Performance** - System performance metrics
4. **Errors & Alerts** - Error tracking and alerting

## Alerts

Prometheus includes pre-configured alerts for:

- High error rate (> 5%)
- Critical error rate (> 10%)
- High API failure rate (> 10%)
- Circuit breaker open
- Slow command execution (p95 > 5s)
- High API token usage (> 100k/hour)
- High API cost (> $10/hour)
- High memory usage (> 2GB)
- Bot instance down
- Database connection pool exhaustion

## Best Practices

### 1. Always Use MonitoringIntegration

Use `monitoringIntegration` instead of calling individual components:

```typescript
// ✅ Good
await monitoringIntegration.recordCommand(tenantId, commandName, time, status);

// ❌ Bad
prometheusExporter.recordCommand(tenantId, commandName, time, status);
await analyticsEngine.recordMetric(tenantId, { ... });
```

### 2. Record Metrics in Finally Blocks

Always record metrics in `finally` blocks to ensure they're captured even on errors:

```typescript
try {
  await executeCommand();
} catch (error) {
  // Handle error
} finally {
  // Always record metrics
  await monitoringIntegration.recordCommand(...);
}
```

### 3. Include Context in Errors

Always include relevant context when recording errors:

```typescript
await monitoringIntegration.recordError(tenantId, error, {
  commandName,
  userId,
  channelId,
  args,
});
```

### 4. Use Appropriate Log Levels

- `debug`: Detailed debugging information
- `info`: General informational messages
- `warn`: Warning messages (potential issues)
- `error`: Error messages (actual problems)

### 5. Monitor API Costs

Always track API costs to avoid surprises:

```typescript
const cost = calculateCost(tokensUsed);
await monitoringIntegration.recordAPICall(
  tenantId,
  'gemini',
  endpoint,
  method,
  statusCode,
  responseTime,
  tokensUsed,
  cost
);
```

## Testing

### Test Metrics Endpoint

```bash
curl http://localhost:9090/metrics
```

Should return Prometheus metrics in text format.

### Test Elasticsearch

```bash
# Check health
curl http://localhost:9200/_cluster/health

# Search logs
curl -X GET "http://localhost:9200/nero-logs-*/_search?pretty" -H 'Content-Type: application/json' -d'
{
  "query": { "match_all": {} },
  "size": 10
}
'
```

### Test Prometheus

```bash
# Check targets
curl http://localhost:9091/api/v1/targets

# Query metrics
curl 'http://localhost:9091/api/v1/query?query=nero_commands_total'
```

## Troubleshooting

### Metrics Not Appearing

1. Check metrics server is running: `curl http://localhost:9090/metrics`
2. Check Prometheus targets: http://localhost:9091/targets
3. Verify bot is generating metrics (execute some commands)
4. Check bot logs for errors

### Elasticsearch Connection Failed

1. Check Elasticsearch is running: `docker-compose ps elasticsearch`
2. Check Elasticsearch health: `curl http://localhost:9200/_cluster/health`
3. Check logs: `docker logs nero-elasticsearch`
4. Verify ELASTICSEARCH_URL in `.env`

### Grafana Shows No Data

1. Check Prometheus datasource in Grafana
2. Verify time range in Grafana
3. Check if metrics exist in Prometheus
4. Verify dashboard queries are correct

## Performance Impact

The monitoring system has minimal performance impact:

- **Memory**: ~50-200 MB
- **CPU**: < 5%
- **Network**: ~1-10 KB/s
- **Latency**: < 5ms per operation (async, non-blocking)

## Next Steps

1. ✅ Integrate monitoring into bot code
2. ⬜ Configure alert notifications (email, Slack, etc.)
3. ⬜ Set up log aggregation for all components
4. ⬜ Create custom dashboards for specific use cases
5. ⬜ Configure backup strategy for metrics and logs
6. ⬜ Plan for production deployment
7. ⬜ Set up distributed tracing (optional)
8. ⬜ Implement anomaly detection (optional)

## Support

For issues or questions:
- Check documentation: `src/monitoring/README.md`
- Check setup guide: `monitoring/SETUP.md`
- Review integration examples in this document
- Check component logs: `docker-compose logs -f [service]`
