# Troubleshooting Guide

## Common Issues and Solutions

### Bot Issues

#### Bot Not Responding to Commands

**Symptoms:**
- Bot is online but doesn't respond to commands
- No error messages in logs

**Solutions:**

1. **Check Command Prefix**
```bash
# Verify configured prefix
docker-compose exec bot npm run config:get prefix
```

2. **Verify Bot Permissions**
- Ensure bot has "Read Messages" permission
- Ensure bot has "Send Messages" permission
- Check channel-specific permissions

3. **Check Rate Limits**
```bash
# View rate limit status
docker-compose exec bot npm run rate-limit:status
```

4. **Review Logs**
```bash
docker-compose logs bot | grep ERROR
```

#### Bot Keeps Disconnecting

**Symptoms:**
- Bot goes offline frequently
- "Connection reset" errors in logs

**Solutions:**

1. **Check Network Stability**
```bash
ping discord.com
```

2. **Verify Token**
```bash
# Test Discord token
docker-compose exec bot npm run test:token
```

3. **Check Memory Usage**
```bash
docker stats bot
```

4. **Increase Reconnection Timeout**
```env
# .env
DISCORD_RECONNECT_TIMEOUT=30000
```

### Database Issues

#### Connection Pool Exhausted

**Symptoms:**
- "Connection pool exhausted" errors
- Slow query performance
- Timeouts

**Solutions:**

1. **Increase Pool Size**
```env
DATABASE_POOL_MAX=30
```

2. **Check for Connection Leaks**
```sql
SELECT count(*) FROM pg_stat_activity 
WHERE datname = 'nero_bot';
```

3. **Kill Idle Connections**
```sql
SELECT pg_terminate_backend(pid) 
FROM pg_stat_activity 
WHERE datname = 'nero_bot' 
  AND state = 'idle' 
  AND state_change < NOW() - INTERVAL '1 hour';
```

#### Slow Queries

**Symptoms:**
- High database latency
- Slow command execution
- Timeout errors

**Solutions:**

1. **Identify Slow Queries**
```sql
SELECT query, mean_exec_time, calls 
FROM pg_stat_statements 
WHERE mean_exec_time > 1000 
ORDER BY mean_exec_time DESC 
LIMIT 10;
```

2. **Add Missing Indexes**
```sql
-- Check missing indexes
SELECT schemaname, tablename, attname, n_distinct, correlation
FROM pg_stats
WHERE schemaname NOT IN ('pg_catalog', 'information_schema')
  AND n_distinct > 100
  AND correlation < 0.1;
```

3. **Vacuum and Analyze**
```bash
docker-compose exec postgres psql -U postgres -d nero_bot -c "VACUUM ANALYZE;"
```

### Redis Issues

#### Redis Out of Memory

**Symptoms:**
- "OOM command not allowed" errors
- Cache misses
- Slow performance

**Solutions:**

1. **Check Memory Usage**
```bash
docker-compose exec redis redis-cli INFO memory
```

2. **Set Eviction Policy**
```bash
docker-compose exec redis redis-cli CONFIG SET maxmemory-policy allkeys-lru
```

3. **Increase Memory Limit**
```yaml
# docker-compose.yml
services:
  redis:
    deploy:
      resources:
        limits:
          memory: 2G
```

4. **Clear Old Keys**
```bash
# Clear keys older than 7 days
docker-compose exec redis redis-cli --scan --pattern "*" | \
  xargs -L 1 docker-compose exec redis redis-cli TTL | \
  awk '$1 > 604800 {print $1}' | \
  xargs docker-compose exec redis redis-cli DEL
```

### AI Service Issues

#### Gemini API Errors

**Symptoms:**
- "API key invalid" errors
- Rate limit errors
- Timeout errors

**Solutions:**

1. **Verify API Key**
```bash
# Test API key
docker-compose exec bot npm run test:gemini
```

2. **Check Rate Limits**
```bash
# View API usage
docker-compose exec bot npm run api:usage
```

3. **Implement Backoff**
```env
AI_RETRY_ATTEMPTS=3
AI_RETRY_DELAY=1000
AI_RETRY_BACKOFF=2
```

4. **Enable Circuit Breaker**
```env
CIRCUIT_BREAKER_ENABLED=true
CIRCUIT_BREAKER_THRESHOLD=5
CIRCUIT_BREAKER_TIMEOUT=60000
```

### Moderation Issues

#### False Positives

**Symptoms:**
- Legitimate messages being flagged
- Users complaining about over-moderation

**Solutions:**

1. **Adjust Sensitivity**
```json
{
  "sensitivity": "low"
}
```

2. **Add to Whitelist**
```bash
docker-compose exec bot npm run moderation:whitelist:add "term"
```

3. **Enable Context Analysis**
```json
{
  "contextAnalysis": true,
  "contextDepth": 20
}
```

4. **Review Moderation Logs**
```bash
docker-compose exec bot npm run logs:moderation --days=7
```

#### False Negatives

**Symptoms:**
- Inappropriate content not being caught
- Users reporting missed violations

**Solutions:**

1. **Increase Sensitivity**
```json
{
  "sensitivity": "high"
}
```

2. **Add to Blacklist**
```bash
docker-compose exec bot npm run moderation:blacklist:add "term"
```

3. **Review Detection Rules**
```bash
docker-compose exec bot npm run moderation:rules:review
```

### Performance Issues

#### High CPU Usage

**Symptoms:**
- CPU usage consistently above 80%
- Slow response times
- Lag in command execution

**Solutions:**

1. **Identify CPU-Intensive Operations**
```bash
docker stats bot
```

2. **Profile Application**
```bash
docker-compose exec bot node --prof dist/index.js
```

3. **Optimize Queries**
- Add database indexes
- Implement caching
- Use connection pooling

4. **Scale Horizontally**
```bash
docker-compose up -d --scale bot=3
```

#### High Memory Usage

**Symptoms:**
- Memory usage growing over time
- Out of memory errors
- Container restarts

**Solutions:**

1. **Check for Memory Leaks**
```bash
docker-compose exec bot node --expose-gc --inspect dist/index.js
```

2. **Analyze Heap**
```bash
# Take heap snapshot
docker-compose exec bot npm run heap:snapshot

# Analyze with Chrome DevTools
```

3. **Increase Memory Limit**
```yaml
services:
  bot:
    deploy:
      resources:
        limits:
          memory: 4G
```

4. **Implement Garbage Collection**
```env
NODE_OPTIONS="--max-old-space-size=2048 --gc-interval=100"
```

### Plugin Issues

#### Plugin Not Loading

**Symptoms:**
- Plugin not appearing in list
- "Plugin validation failed" errors

**Solutions:**

1. **Check Plugin Structure**
```bash
# Validate plugin
docker-compose exec bot npm run plugin:validate /path/to/plugin
```

2. **Verify Dependencies**
```bash
cd plugins/my-plugin
npm install
```

3. **Check Logs**
```bash
docker-compose logs bot | grep "plugin"
```

4. **Test Plugin Isolation**
```bash
docker-compose exec bot npm run plugin:test my-plugin
```

#### Plugin Causing Crashes

**Symptoms:**
- Bot crashes when plugin is enabled
- Error messages mentioning plugin

**Solutions:**

1. **Disable Plugin**
```bash
docker-compose exec bot npm run plugin:disable my-plugin
```

2. **Review Plugin Logs**
```bash
docker-compose exec bot npm run logs:plugin my-plugin
```

3. **Test Plugin in Isolation**
```bash
docker-compose exec bot npm run plugin:test my-plugin --isolated
```

4. **Update Plugin**
```bash
cd plugins/my-plugin
git pull
npm install
docker-compose restart bot
```

### Webhook Issues

#### Webhooks Not Firing

**Symptoms:**
- External systems not receiving events
- No webhook attempts in logs

**Solutions:**

1. **Verify Webhook Configuration**
```bash
docker-compose exec bot npm run webhook:list
```

2. **Test Webhook**
```bash
docker-compose exec bot npm run webhook:test webhook-id
```

3. **Check Event Subscriptions**
```json
{
  "events": ["moderation.action", "ticket.created"]
}
```

4. **Review Webhook Logs**
```bash
docker-compose exec bot npm run logs:webhooks --webhook=webhook-id
```

#### Webhook Delivery Failures

**Symptoms:**
- Webhooks timing out
- 4xx/5xx errors in logs
- Retry attempts exhausted

**Solutions:**

1. **Check Endpoint Availability**
```bash
curl -X POST https://your-webhook-url.com/endpoint \
  -H "Content-Type: application/json" \
  -d '{"test": true}'
```

2. **Verify Authentication**
```bash
# Check webhook headers
docker-compose exec bot npm run webhook:headers webhook-id
```

3. **Adjust Retry Policy**
```json
{
  "retryPolicy": {
    "maxAttempts": 5,
    "backoffMultiplier": 2,
    "initialDelay": 1000
  }
}
```

4. **Increase Timeout**
```env
WEBHOOK_TIMEOUT=30000
```

### Dashboard Issues

#### Cannot Access Dashboard

**Symptoms:**
- Dashboard not loading
- Connection refused errors
- 502 Bad Gateway

**Solutions:**

1. **Check Dashboard Status**
```bash
docker-compose ps dashboard
```

2. **Verify Port Mapping**
```bash
docker-compose port dashboard 3000
```

3. **Check Logs**
```bash
docker-compose logs dashboard
```

4. **Restart Dashboard**
```bash
docker-compose restart dashboard
```

#### Authentication Failures

**Symptoms:**
- Cannot login
- "Invalid credentials" errors
- OAuth errors

**Solutions:**

1. **Verify OAuth Configuration**
```env
DISCORD_CLIENT_ID=your_client_id
DISCORD_CLIENT_SECRET=your_client_secret
DASHBOARD_URL=https://dashboard.your-domain.com
```

2. **Check Redirect URI**
- Must match exactly in Discord Developer Portal
- Include protocol (https://)

3. **Clear Browser Cache**
```
Ctrl+Shift+Delete (Chrome/Firefox)
```

4. **Regenerate Session Secret**
```env
DASHBOARD_SECRET=new_strong_secret_here
```

## Diagnostic Commands

### Health Check

```bash
# Overall health
curl http://localhost:9090/health

# Component health
curl http://localhost:9090/health/database
curl http://localhost:9090/health/redis
curl http://localhost:9090/health/discord
```

### Metrics

```bash
# Prometheus metrics
curl http://localhost:9090/metrics

# Custom metrics
curl http://localhost:9090/metrics/commands
curl http://localhost:9090/metrics/moderation
curl http://localhost:9090/metrics/ai
```

### Logs

```bash
# All logs
docker-compose logs

# Specific service
docker-compose logs bot
docker-compose logs postgres
docker-compose logs redis

# Follow logs
docker-compose logs -f bot

# Last N lines
docker-compose logs --tail=100 bot

# Filter by level
docker-compose logs bot | grep ERROR
docker-compose logs bot | grep WARN
```

### Database Diagnostics

```bash
# Connection count
docker-compose exec postgres psql -U postgres -d nero_bot -c \
  "SELECT count(*) FROM pg_stat_activity;"

# Active queries
docker-compose exec postgres psql -U postgres -d nero_bot -c \
  "SELECT pid, usename, application_name, state, query 
   FROM pg_stat_activity 
   WHERE state != 'idle';"

# Table sizes
docker-compose exec postgres psql -U postgres -d nero_bot -c \
  "SELECT schemaname, tablename, 
   pg_size_pretty(pg_total_relation_size(schemaname||'.'||tablename)) AS size
   FROM pg_tables 
   WHERE schemaname NOT IN ('pg_catalog', 'information_schema')
   ORDER BY pg_total_relation_size(schemaname||'.'||tablename) DESC 
   LIMIT 10;"

# Index usage
docker-compose exec postgres psql -U postgres -d nero_bot -c \
  "SELECT schemaname, tablename, indexname, idx_scan, idx_tup_read, idx_tup_fetch
   FROM pg_stat_user_indexes
   ORDER BY idx_scan DESC
   LIMIT 10;"
```

### Redis Diagnostics

```bash
# Memory info
docker-compose exec redis redis-cli INFO memory

# Key count
docker-compose exec redis redis-cli DBSIZE

# Slow log
docker-compose exec redis redis-cli SLOWLOG GET 10

# Client list
docker-compose exec redis redis-cli CLIENT LIST
```

## Getting Help

### Before Asking for Help

1. **Check Logs**
```bash
docker-compose logs bot --tail=100
```

2. **Verify Configuration**
```bash
docker-compose exec bot npm run config:verify
```

3. **Run Diagnostics**
```bash
docker-compose exec bot npm run diagnostics
```

4. **Check Documentation**
- [Installation Guide](INSTALLATION.md)
- [Admin Guide](ADMIN.md)
- [API Documentation](API.md)

### Reporting Issues

When reporting issues, include:

1. **Bot Version**
```bash
docker-compose exec bot npm run version
```

2. **Environment**
- OS and version
- Docker version
- Node.js version

3. **Error Messages**
```bash
docker-compose logs bot | grep ERROR > error.log
```

4. **Configuration** (sanitized)
```bash
# Remove sensitive data before sharing
cat .env | grep -v PASSWORD | grep -v SECRET | grep -v KEY
```

5. **Steps to Reproduce**
- What you did
- What you expected
- What actually happened

### Support Channels

- **Documentation**: https://docs.nero-bot.com
- **GitHub Issues**: https://github.com/nero-bot/issues
- **Discord Community**: https://discord.gg/nero-bot
- **Email**: support@nero-bot.com

### Emergency Support

For critical production issues:
- Email: emergency@nero-bot.com
- Include "URGENT" in subject line
- Provide all diagnostic information
- Include impact assessment
