# Monitoring Setup Guide

This guide walks you through setting up the complete monitoring and observability stack for Nero Discord Bot.

## Prerequisites

- Docker and Docker Compose installed
- Node.js 20+ installed
- Nero Bot project cloned

## Quick Start

### 1. Start Monitoring Stack

```bash
# Start all monitoring services
docker-compose up -d prometheus grafana elasticsearch postgres-exporter redis-exporter node-exporter

# Verify services are running
docker-compose ps

# Check logs
docker-compose logs -f prometheus grafana elasticsearch
```

### 2. Install Dependencies

```bash
npm install
```

### 3. Configure Environment

Create or update `.env` file:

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

### 4. Initialize Monitoring in Bot

Add to your bot initialization code (e.g., `src/index.ts`):

```typescript
import {
  metricsServer,
  elasticsearchLogger,
  monitoringIntegration,
} from './monitoring';

async function initializeMonitoring() {
  try {
    // Start Prometheus metrics server
    metricsServer.start();
    console.log('✓ Metrics server started on port 9090');

    // Initialize Elasticsearch logger
    await elasticsearchLogger.initialize({
      node: process.env.ELASTICSEARCH_URL || 'http://localhost:9200',
      enabled: process.env.ELASTICSEARCH_ENABLED === 'true',
    });
    console.log('✓ Elasticsearch logger initialized');

    // Create ILM policy for log retention
    const retentionDays = parseInt(process.env.ELASTICSEARCH_LOG_RETENTION_DAYS || '30');
    await elasticsearchLogger.createILMPolicy(retentionDays);
    console.log(`✓ Elasticsearch ILM policy created (${retentionDays} days retention)`);

    // Initialize monitoring integration
    await monitoringIntegration.initialize();
    console.log('✓ Monitoring integration initialized');

    console.log('\n📊 Monitoring stack ready!');
    console.log('   - Metrics: http://localhost:9090/metrics');
    console.log('   - Prometheus: http://localhost:9091');
    console.log('   - Grafana: http://localhost:3001 (admin/admin)');
    console.log('   - Elasticsearch: http://localhost:9200');
  } catch (error) {
    console.error('Failed to initialize monitoring:', error);
    // Don't throw - monitoring is optional
  }
}

// Call during bot startup
await initializeMonitoring();
```

### 5. Access Dashboards

Open your browser and navigate to:

- **Grafana**: http://localhost:3001
  - Username: `admin`
  - Password: `admin`
  - Change password on first login

- **Prometheus**: http://localhost:9091
  - No authentication required

- **Elasticsearch**: http://localhost:9200
  - No authentication required (development setup)

## Grafana Configuration

### Import Dashboards

Dashboards are automatically provisioned from `monitoring/grafana/dashboards/`:

1. **Overview** - General system metrics
2. **Tenant Usage** - Per-tenant usage and costs
3. **Performance** - System performance metrics
4. **Errors & Alerts** - Error tracking and alerting

To manually import a dashboard:

1. Go to Grafana → Dashboards → Import
2. Upload JSON file from `monitoring/grafana/dashboards/`
3. Select Prometheus datasource
4. Click Import

### Configure Alerts

1. Go to Grafana → Alerting → Alert rules
2. Alerts are automatically loaded from Prometheus
3. Configure notification channels:
   - Go to Alerting → Contact points
   - Add email, Slack, webhook, etc.

## Prometheus Configuration

### Verify Targets

1. Go to Prometheus → Status → Targets
2. Verify all targets are UP:
   - nero-bot (bot metrics)
   - prometheus (self-monitoring)
   - node-exporter (system metrics)
   - postgres-exporter (database metrics)
   - redis-exporter (cache metrics)

### Query Examples

```promql
# Commands per second
rate(nero_commands_total[5m])

# Average command duration
histogram_quantile(0.95, rate(nero_command_duration_seconds_bucket[5m]))

# Error rate
nero_error_rate

# API calls by service
sum(rate(nero_api_calls_total[5m])) by (service)

# Active users
nero_active_users
```

## Elasticsearch Configuration

### Verify Indices

```bash
# List indices
curl http://localhost:9200/_cat/indices?v

# Check index template
curl http://localhost:9200/_index_template/nero-logs-template

# Check ILM policy
curl http://localhost:9200/_ilm/policy/nero-logs-policy
```

### Query Logs

```bash
# Search recent logs
curl -X GET "http://localhost:9200/nero-logs-*/_search?pretty" -H 'Content-Type: application/json' -d'
{
  "query": {
    "match_all": {}
  },
  "sort": [
    { "@timestamp": { "order": "desc" } }
  ],
  "size": 10
}
'

# Search error logs
curl -X GET "http://localhost:9200/nero-logs-*/_search?pretty" -H 'Content-Type: application/json' -d'
{
  "query": {
    "term": { "level": "error" }
  },
  "sort": [
    { "@timestamp": { "order": "desc" } }
  ],
  "size": 10
}
'
```

## Integration Examples

### Record Command Execution

```typescript
import { monitoringIntegration } from './monitoring';

async function executeCommand(tenantId: string, commandName: string, args: string[]) {
  const startTime = Date.now();
  let status: 'success' | 'failure' = 'success';
  let error: string | undefined;

  try {
    // Execute command logic
    await commandLogic(commandName, args);
  } catch (err) {
    status = 'failure';
    error = err instanceof Error ? err.message : 'Unknown error';
    throw err;
  } finally {
    const executionTime = Date.now() - startTime;
    
    // Record metrics
    await monitoringIntegration.recordCommand(
      tenantId,
      commandName,
      executionTime,
      status,
      error
    );
  }
}
```

### Record API Call

```typescript
import { monitoringIntegration } from './monitoring';

async function callGeminiAPI(tenantId: string, prompt: string) {
  const startTime = Date.now();
  
  try {
    const response = await geminiClient.generateContent(prompt);
    const responseTime = Date.now() - startTime;
    
    // Record metrics
    await monitoringIntegration.recordAPICall(
      tenantId,
      'gemini',
      '/v1/generateContent',
      'POST',
      200,
      responseTime,
      response.usageMetadata?.totalTokenCount,
      calculateCost(response.usageMetadata?.totalTokenCount)
    );
    
    return response;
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
    
    throw error;
  }
}
```

### Record Moderation Action

```typescript
import { monitoringIntegration } from './monitoring';

async function moderateMessage(tenantId: string, message: Message) {
  const analysis = await analyzeMessage(message);
  
  if (analysis.isViolation) {
    // Take moderation action
    await takeAction(message, analysis.suggestedAction);
    
    // Record metrics
    await monitoringIntegration.recordModerationAction(
      tenantId,
      analysis.suggestedAction,
      message.channelId,
      analysis.violationType,
      analysis.confidence
    );
  }
}
```

### Log to Elasticsearch

```typescript
import { elasticsearchLogger } from './monitoring';

// Log command execution
await elasticsearchLogger.log({
  level: 'info',
  message: 'Command executed successfully',
  tenantId: 'tenant-123',
  commandName: 'ban',
  userId: 'user-456',
  channelId: 'channel-789',
  result: 'success',
  executionTime: 500,
});

// Log error
await elasticsearchLogger.log({
  level: 'error',
  message: 'Failed to execute command',
  tenantId: 'tenant-123',
  commandName: 'ban',
  userId: 'user-456',
  errorName: 'PermissionError',
  errorMessage: 'User lacks required permissions',
  errorStack: error.stack,
  result: 'failure',
});
```

## Troubleshooting

### Prometheus Not Scraping Bot Metrics

**Problem**: Prometheus shows bot target as DOWN

**Solution**:
1. Verify bot metrics server is running: `curl http://localhost:9090/metrics`
2. Check docker network: `docker network inspect nero-network`
3. Update `prometheus.yml` if needed:
   ```yaml
   - targets: ['host.docker.internal:9090']  # For Docker Desktop
   # OR
   - targets: ['172.17.0.1:9090']  # For Linux
   ```
4. Restart Prometheus: `docker-compose restart prometheus`

### Elasticsearch Connection Failed

**Problem**: Bot cannot connect to Elasticsearch

**Solution**:
1. Check Elasticsearch is running: `docker-compose ps elasticsearch`
2. Check Elasticsearch health: `curl http://localhost:9200/_cluster/health`
3. Check logs: `docker logs nero-elasticsearch`
4. Verify ELASTICSEARCH_URL in `.env`
5. Restart Elasticsearch: `docker-compose restart elasticsearch`

### Grafana Dashboards Show No Data

**Problem**: Dashboards are empty

**Solution**:
1. Check Prometheus datasource:
   - Go to Configuration → Data Sources
   - Test Prometheus connection
   - Verify URL: `http://prometheus:9090`
2. Check if bot is generating metrics:
   - Go to Prometheus → Graph
   - Query: `nero_commands_total`
   - Should show data
3. Check time range in Grafana (top right)
4. Verify bot is running and processing commands

### High Memory Usage

**Problem**: Monitoring stack using too much memory

**Solution**:
1. Reduce Prometheus retention:
   ```yaml
   command:
     - '--storage.tsdb.retention.time=7d'  # Reduce from 15d
   ```
2. Reduce Elasticsearch heap size:
   ```yaml
   environment:
     - "ES_JAVA_OPTS=-Xms256m -Xmx256m"  # Reduce from 512m
   ```
3. Increase scrape interval in `prometheus.yml`:
   ```yaml
   global:
     scrape_interval: 30s  # Increase from 15s
   ```
4. Restart services: `docker-compose restart`

## Production Considerations

### Security

1. **Enable authentication**:
   - Grafana: Change default admin password
   - Elasticsearch: Enable X-Pack security
   - Prometheus: Use reverse proxy with auth

2. **Use HTTPS**:
   - Configure TLS certificates
   - Use reverse proxy (nginx, Traefik)

3. **Network isolation**:
   - Use private networks
   - Restrict port access
   - Use firewall rules

### Scalability

1. **Prometheus**:
   - Use remote storage (Thanos, Cortex)
   - Implement federation for multi-region
   - Use recording rules for expensive queries

2. **Elasticsearch**:
   - Use cluster mode (3+ nodes)
   - Configure sharding and replication
   - Use hot-warm-cold architecture

3. **Grafana**:
   - Use external database (PostgreSQL)
   - Enable caching
   - Use CDN for static assets

### Backup

1. **Prometheus**:
   ```bash
   # Backup data directory
   docker run --rm -v prometheus_data:/data -v $(pwd):/backup alpine tar czf /backup/prometheus-backup.tar.gz /data
   ```

2. **Elasticsearch**:
   ```bash
   # Create snapshot repository
   curl -X PUT "http://localhost:9200/_snapshot/backup" -H 'Content-Type: application/json' -d'
   {
     "type": "fs",
     "settings": {
       "location": "/backup"
     }
   }
   '
   
   # Create snapshot
   curl -X PUT "http://localhost:9200/_snapshot/backup/snapshot_1?wait_for_completion=true"
   ```

3. **Grafana**:
   ```bash
   # Backup database
   docker run --rm -v grafana_data:/data -v $(pwd):/backup alpine tar czf /backup/grafana-backup.tar.gz /data
   ```

### Monitoring the Monitoring

1. **Prometheus self-monitoring**:
   - Check `/metrics` endpoint
   - Monitor `prometheus_tsdb_*` metrics
   - Set up alerts for Prometheus health

2. **Elasticsearch monitoring**:
   - Use Kibana or Grafana
   - Monitor cluster health
   - Set up alerts for disk space

3. **Grafana monitoring**:
   - Enable internal metrics
   - Monitor dashboard load times
   - Set up alerts for datasource failures

## Next Steps

1. ✅ Set up monitoring stack
2. ✅ Configure Grafana dashboards
3. ✅ Integrate with bot code
4. ⬜ Configure alert notifications
5. ⬜ Set up log aggregation
6. ⬜ Implement custom dashboards
7. ⬜ Configure backup strategy
8. ⬜ Plan for production deployment

## Support

For issues or questions:
- Check logs: `docker-compose logs -f [service]`
- Review documentation: `src/monitoring/README.md`
- Check Prometheus docs: https://prometheus.io/docs/
- Check Grafana docs: https://grafana.com/docs/
- Check Elasticsearch docs: https://www.elastic.co/guide/
