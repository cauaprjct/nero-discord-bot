# Nero Discord Bot - Database Schema Documentation

## Overview

The Nero Discord Bot uses PostgreSQL for persistent data storage with a schema-per-tenant architecture for strong data isolation between clients.

## Architecture

### Multi-Tenant Isolation

Each tenant operates in a separate PostgreSQL schema:

```sql
-- Tenant A
CREATE SCHEMA tenant_abc123;

-- Tenant B  
CREATE SCHEMA tenant_def456;
```

**Benefits:**
- Strong data isolation
- Simplified queries (no tenant_id filtering)
- Easy backup/restore per tenant
- Independent schema migrations per tenant

### Shared Tables

Some tables exist in the `public` schema and are shared across all tenants:

- `tenants`: Tenant registry
- `migrations`: Migration tracking


## Core Tables

### tenants

Stores tenant (client) information.

```sql
CREATE TABLE public.tenants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(255) NOT NULL,
  discord_token TEXT NOT NULL,
  status VARCHAR(50) DEFAULT 'active',
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);
```

**Columns:**
- `id`: Unique tenant identifier (UUID)
- `name`: Tenant display name
- `discord_token`: Discord bot token (encrypted)
- `status`: Tenant status (active, suspended, inactive)
- `created_at`: Creation timestamp
- `updated_at`: Last update timestamp

**Indexes:**
- Primary key on `id`
- Index on `status` for filtering active tenants


### tenant_configs

Stores configuration key-value pairs for each tenant.

```sql
CREATE TABLE {tenant_schema}.tenant_configs (
  key VARCHAR(255) PRIMARY KEY,
  value JSONB NOT NULL,
  updated_at TIMESTAMP DEFAULT NOW()
);
```

**Columns:**
- `key`: Configuration key (e.g., 'commandPrefix', 'aiConfig')
- `value`: Configuration value as JSON
- `updated_at`: Last update timestamp

**Example Data:**
```json
{
  "key": "commandPrefix",
  "value": "!",
  "updated_at": "2024-01-15T10:30:00Z"
}
```

### tenant_modules

Tracks which modules are enabled for each tenant.

```sql
CREATE TABLE {tenant_schema}.tenant_modules (
  module_id VARCHAR(100) PRIMARY KEY,
  enabled BOOLEAN DEFAULT true,
  config JSONB,
  updated_at TIMESTAMP DEFAULT NOW()
);
```

**Columns:**
- `module_id`: Module identifier (ai, moderation, tickets, etc.)
- `enabled`: Whether module is active
- `config`: Module-specific configuration
- `updated_at`: Last update timestamp


## Command and Permission Tables

### commands

```sql
CREATE TABLE {tenant_schema}.commands (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(100) NOT NULL UNIQUE,
  description TEXT,
  module_id VARCHAR(100),
  enabled BOOLEAN DEFAULT true,
  rate_limit JSONB
);
```

### permissions

```sql
CREATE TABLE {tenant_schema}.permissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  resource_type VARCHAR(50) NOT NULL,
  resource_id VARCHAR(255),
  action VARCHAR(50) NOT NULL,
  role_id VARCHAR(100) NOT NULL
);
```

## Audit and Logging Tables

### audit_logs

```sql
CREATE TABLE {tenant_schema}.audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  action_type VARCHAR(100) NOT NULL,
  actor_id VARCHAR(100) NOT NULL,
  target_id VARCHAR(100),
  details JSONB,
  result VARCHAR(50),
  timestamp TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_audit_logs_timestamp ON {tenant_schema}.audit_logs(timestamp DESC);
CREATE INDEX idx_audit_logs_actor ON {tenant_schema}.audit_logs(actor_id);
```

## Moderation Tables

### moderation_actions

```sql
CREATE TABLE {tenant_schema}.moderation_actions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id VARCHAR(100) NOT NULL,
  moderator_id VARCHAR(100),
  action_type VARCHAR(50) NOT NULL,
  reason TEXT,
  confidence DECIMAL(3,2),
  context JSONB,
  timestamp TIMESTAMP DEFAULT NOW()
);
```

### user_reputation

```sql
CREATE TABLE {tenant_schema}.user_reputation (
  user_id VARCHAR(100) PRIMARY KEY,
  score INTEGER DEFAULT 0,
  violations INTEGER DEFAULT 0,
  corrections INTEGER DEFAULT 0,
  last_updated TIMESTAMP DEFAULT NOW()
);
```

## Integration Tables

### webhooks

```sql
CREATE TABLE {tenant_schema}.webhooks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  url TEXT NOT NULL,
  events TEXT[] NOT NULL,
  headers JSONB,
  retry_policy JSONB,
  enabled BOOLEAN DEFAULT true,
  created_at TIMESTAMP DEFAULT NOW()
);
```

### webhook_attempts

```sql
CREATE TABLE {tenant_schema}.webhook_attempts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  webhook_id UUID REFERENCES {tenant_schema}.webhooks(id) ON DELETE CASCADE,
  event_type VARCHAR(100) NOT NULL,
  payload JSONB NOT NULL,
  status_code INTEGER,
  response TEXT,
  attempt_number INTEGER DEFAULT 1,
  timestamp TIMESTAMP DEFAULT NOW()
);
```

## Scheduling Tables

### scheduled_commands

```sql
CREATE TABLE {tenant_schema}.scheduled_commands (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  command VARCHAR(255) NOT NULL,
  args JSONB,
  schedule VARCHAR(255) NOT NULL,
  recurring BOOLEAN DEFAULT false,
  timezone VARCHAR(50) DEFAULT 'UTC',
  next_execution TIMESTAMP,
  last_execution TIMESTAMP,
  enabled BOOLEAN DEFAULT true,
  created_at TIMESTAMP DEFAULT NOW()
);
```

## Ticket System Tables

### tickets

```sql
CREATE TABLE {tenant_schema}.tickets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_number SERIAL,
  category VARCHAR(100) NOT NULL,
  creator_id VARCHAR(100) NOT NULL,
  channel_id VARCHAR(100) NOT NULL,
  status VARCHAR(50) DEFAULT 'open',
  created_at TIMESTAMP DEFAULT NOW(),
  closed_at TIMESTAMP,
  closed_by VARCHAR(100),
  close_reason TEXT
);
```

### ticket_messages

```sql
CREATE TABLE {tenant_schema}.ticket_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_id UUID REFERENCES {tenant_schema}.tickets(id) ON DELETE CASCADE,
  user_id VARCHAR(100) NOT NULL,
  content TEXT NOT NULL,
  attachments JSONB,
  timestamp TIMESTAMP DEFAULT NOW()
);
```

## Analytics Tables

### metrics

```sql
CREATE TABLE {tenant_schema}.metrics (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  metric_type VARCHAR(100) NOT NULL,
  value DECIMAL(10,2) NOT NULL,
  dimensions JSONB,
  timestamp TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_metrics_type_timestamp ON {tenant_schema}.metrics(metric_type, timestamp DESC);
```

## Document Processing Tables

### documents

```sql
CREATE TABLE {tenant_schema}.documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  file_url TEXT NOT NULL,
  file_type VARCHAR(50) NOT NULL,
  extracted_text TEXT,
  metadata JSONB,
  processed_at TIMESTAMP DEFAULT NOW()
);
```

## AI Context Tables

### conversation_contexts

```sql
CREATE TABLE {tenant_schema}.conversation_contexts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  channel_id VARCHAR(100) NOT NULL,
  user_id VARCHAR(100) NOT NULL,
  messages JSONB NOT NULL,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW(),
  UNIQUE (channel_id, user_id)
);
```

## Migrations

Migrations are tracked in the public schema:

```sql
CREATE TABLE public.migrations (
  id SERIAL PRIMARY KEY,
  name VARCHAR(255) NOT NULL UNIQUE,
  executed_at TIMESTAMP DEFAULT NOW()
);
```

## Backup and Maintenance

### Backup Strategy

- **Daily**: Full backup of all tenant schemas
- **Weekly**: Archive old audit logs
- **Monthly**: Vacuum and analyze all tables

### Retention Policies

- Audit logs: 90 days (configurable per tenant)
- Webhook attempts: 30 days
- Metrics: 1 year
- Conversation contexts: 7 days

## Performance Considerations

### Indexes

All tables have appropriate indexes for common query patterns:
- Timestamp columns for time-based queries
- Foreign keys for joins
- Frequently filtered columns

### Partitioning

Large tables can be partitioned by time:
- `audit_logs`: Monthly partitions
- `metrics`: Monthly partitions
- `webhook_attempts`: Monthly partitions

### Connection Pooling

Use connection pooling to manage database connections efficiently:
- Min connections: 5
- Max connections: 20 per tenant
- Idle timeout: 30 seconds

## Security

### Encryption

- Sensitive data (tokens, API keys) encrypted at rest
- SSL/TLS for all database connections
- Row-level security policies per tenant

### Access Control

- Application uses dedicated database user per environment
- Read-only user for analytics queries
- Backup user with minimal permissions

## Monitoring

### Key Metrics

- Connection pool utilization
- Query latency (p50, p95, p99)
- Slow query log (>1s)
- Table sizes and growth rate
- Index usage statistics

### Alerts

- Connection pool exhaustion
- Slow queries
- Failed transactions
- Disk space usage >80%

## Schema Migrations

Migrations are applied using the migration system:

```bash
npm run db:migrate
```

Each migration is:
- Versioned with timestamp
- Idempotent (can run multiple times safely)
- Tracked in migrations table
- Applied to all tenant schemas

## Example Queries

### Get tenant configuration

```sql
SELECT key, value 
FROM tenant_abc123.tenant_configs 
WHERE key = 'commandPrefix';
```

### Query recent moderation actions

```sql
SELECT * 
FROM tenant_abc123.moderation_actions 
WHERE timestamp > NOW() - INTERVAL '7 days'
ORDER BY timestamp DESC
LIMIT 100;
```

### Get user reputation

```sql
SELECT user_id, score, violations 
FROM tenant_abc123.user_reputation 
WHERE user_id = 'user-123';
```

### Analytics: Commands by day

```sql
SELECT 
  DATE(timestamp) as date,
  COUNT(*) as count
FROM tenant_abc123.metrics
WHERE metric_type = 'command_executed'
  AND timestamp > NOW() - INTERVAL '30 days'
GROUP BY DATE(timestamp)
ORDER BY date;
```

## Troubleshooting

### Connection Issues

```sql
-- Check active connections
SELECT count(*) FROM pg_stat_activity WHERE datname = 'nero_bot';

-- Kill idle connections
SELECT pg_terminate_backend(pid) 
FROM pg_stat_activity 
WHERE datname = 'nero_bot' 
  AND state = 'idle' 
  AND state_change < NOW() - INTERVAL '1 hour';
```

### Performance Issues

```sql
-- Find slow queries
SELECT query, mean_exec_time, calls 
FROM pg_stat_statements 
WHERE mean_exec_time > 1000 
ORDER BY mean_exec_time DESC 
LIMIT 10;

-- Check table sizes
SELECT 
  schemaname,
  tablename,
  pg_size_pretty(pg_total_relation_size(schemaname||'.'||tablename)) AS size
FROM pg_tables
WHERE schemaname LIKE 'tenant_%'
ORDER BY pg_total_relation_size(schemaname||'.'||tablename) DESC
LIMIT 20;
```

## References

- PostgreSQL Documentation: https://www.postgresql.org/docs/
- Schema Design: See `.kiro/specs/nero-discord/design.md`
- Migration Scripts: See `database/migrations/`
