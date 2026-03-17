# API Usage Tracker

The API Usage Tracker monitors and tracks API calls to external services, providing usage statistics, limit enforcement, and alerting capabilities.

## Features

- **Real-time Tracking**: Uses Redis for fast, real-time usage counters
- **Historical Data**: Stores detailed call history in PostgreSQL
- **Flexible Limits**: Configure limits per service (hourly, daily, monthly)
- **Multiple Metrics**: Track calls, tokens, and costs
- **Automatic Alerts**: Warns when approaching configured limits
- **Analytics Integration**: Integrates with AnalyticsEngine for reporting

## Usage

### Recording API Calls

```typescript
import apiUsageTracker from './usage';

// Record an API call
await apiUsageTracker.recordAPICall(tenantId, {
  service: 'gemini',
  endpoint: '/v1/models/gemini-2.5-pro:generateContent',
  method: 'POST',
  statusCode: 200,
  responseTime: 1250,
  tokensUsed: 450,
  cost: 0.0045,
  metadata: {
    model: 'gemini-2.5-pro',
    promptTokens: 100,
    completionTokens: 350,
  },
});
```

### Setting Limits

```typescript
// Configure limits for a tenant
await apiUsageTracker.setLimits(tenantId, {
  tenantId,
  limits: [
    {
      service: 'gemini',
      maxCallsPerHour: 100,
      maxCallsPerDay: 1000,
      maxCallsPerMonth: 25000,
      maxTokensPerDay: 100000,
      maxTokensPerMonth: 2000000,
      maxCostPerDay: 10.0,
      maxCostPerMonth: 250.0,
      alertThreshold: 80, // Alert at 80% of limit
    },
    {
      service: 'discord',
      maxCallsPerHour: 500,
      maxCallsPerDay: 5000,
      alertThreshold: 90,
    },
  ],
});
```

### Checking Usage

```typescript
// Get overall usage for a period
const usage = await apiUsageTracker.getUsage(tenantId, 'daily');
console.log(`Total calls today: ${usage.totalCalls}`);
console.log(`Total cost today: $${usage.totalCost.toFixed(2)}`);

// Get usage for specific service
const geminiUsage = await apiUsageTracker.getUsageByService(tenantId, 'gemini', 'monthly');
console.log(`Gemini calls this month: ${geminiUsage.totalCalls}`);
console.log(`Gemini tokens this month: ${geminiUsage.totalTokens}`);
```

### Checking Limits

```typescript
// Check if approaching limits
const limitStatus = await apiUsageTracker.checkLimits(tenantId);

if (limitStatus.overallStatus === 'critical') {
  console.log('CRITICAL: Approaching or exceeded API limits!');
}

for (const service of limitStatus.services) {
  if (service.status !== 'ok') {
    console.log(`${service.service}: ${service.status}`);
    for (const alert of service.alerts) {
      console.log(`  - ${alert}`);
    }
  }
}
```

## Database Schema

### PostgreSQL Tables

```sql
-- API calls history
CREATE TABLE api_calls (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  service VARCHAR(100) NOT NULL,
  endpoint VARCHAR(500) NOT NULL,
  method VARCHAR(10) NOT NULL,
  status_code INTEGER,
  response_time INTEGER,
  tokens_used INTEGER DEFAULT 0,
  cost DECIMAL(10,4) DEFAULT 0,
  metadata JSONB,
  timestamp TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_api_calls_tenant_service_timestamp 
  ON api_calls(tenant_id, service, timestamp DESC);

-- API limits configuration
CREATE TABLE api_limits (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  service VARCHAR(100) NOT NULL,
  max_calls_per_hour INTEGER,
  max_calls_per_day INTEGER,
  max_calls_per_month INTEGER,
  max_tokens_per_day INTEGER,
  max_tokens_per_month INTEGER,
  max_cost_per_day DECIMAL(10,2),
  max_cost_per_month DECIMAL(10,2),
  alert_threshold INTEGER DEFAULT 80,
  UNIQUE (tenant_id, service)
);
```

### Redis Keys

```
api_usage:{tenantId}:{service}:calls:hour:{YYYY-MM-DD-HH}
api_usage:{tenantId}:{service}:calls:day:{YYYY-MM-DD}
api_usage:{tenantId}:{service}:calls:month:{YYYY-MM}
api_usage:{tenantId}:{service}:tokens:day:{YYYY-MM-DD}
api_usage:{tenantId}:{service}:tokens:month:{YYYY-MM}
api_usage:{tenantId}:{service}:cost:day:{YYYY-MM-DD}
api_usage:{tenantId}:{service}:cost:month:{YYYY-MM}
api_usage:alert:{tenantId}:{service} (cooldown flag)
```

## Alert System

The tracker automatically checks limits after each API call and sends alerts when:

- Usage reaches the configured alert threshold (default 80%)
- Usage reaches 95% (critical warning)
- Usage exceeds 100% (limit exceeded)

Alerts are rate-limited to prevent spam (default: 1 hour cooldown per service).

## Integration with Analytics

All API calls are automatically recorded as metrics in the AnalyticsEngine:

```typescript
{
  type: 'api_call',
  value: 1,
  dimensions: {
    service: 'gemini',
    endpoint: '/v1/models/...',
    method: 'POST',
    statusCode: '200'
  }
}
```

This allows for comprehensive reporting and analysis through the analytics system.

## Best Practices

1. **Set Realistic Limits**: Configure limits based on your API quotas and budget
2. **Monitor Regularly**: Check usage statistics regularly to identify trends
3. **Alert Threshold**: Set alert threshold to give enough time to react (80-90%)
4. **Cost Tracking**: Always include cost information when available
5. **Metadata**: Use metadata field to store additional context for debugging

## Example: Wrapping API Calls

```typescript
import apiUsageTracker from './usage';

async function callGeminiAPI(tenantId: string, prompt: string) {
  const startTime = Date.now();
  let statusCode: number | undefined;
  let tokensUsed = 0;
  let cost = 0;

  try {
    const response = await geminiClient.generateContent(prompt);
    statusCode = 200;
    tokensUsed = response.usageMetadata.totalTokenCount;
    cost = calculateCost(tokensUsed);

    return response;
  } catch (error) {
    statusCode = error.statusCode || 500;
    throw error;
  } finally {
    const responseTime = Date.now() - startTime;

    // Always record the call, even if it failed
    await apiUsageTracker.recordAPICall(tenantId, {
      service: 'gemini',
      endpoint: '/v1/models/gemini-2.5-pro:generateContent',
      method: 'POST',
      statusCode,
      responseTime,
      tokensUsed,
      cost,
      metadata: {
        promptLength: prompt.length,
      },
    });
  }
}
```

## Requirements Satisfied

- **Requirement 18.4**: Tracks API usage and alerts when approaching limits
- Integrates with AnalyticsEngine for comprehensive reporting
- Provides real-time monitoring with Redis
- Stores historical data for analysis
- Supports multiple services and configurable limits
