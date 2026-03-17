# Deployment Guide

## Overview

This guide covers deploying the Nero Discord Bot to production environments, including infrastructure setup, configuration, monitoring, backup, and troubleshooting.

## Deployment Options

### Option 1: Docker Compose (Recommended for Small-Medium Scale)

Best for:
- Single server deployments
- Up to 50 tenants
- Simplified management

### Option 2: Kubernetes (Recommended for Large Scale)

Best for:
- Multi-server deployments
- 50+ tenants
- High availability requirements
- Auto-scaling needs

### Option 3: Cloud Platforms

Supported platforms:
- AWS (ECS, EKS)
- Google Cloud (GKE)
- Azure (AKS)
- DigitalOcean (Kubernetes)

## Prerequisites

### System Requirements

**Minimum (up to 10 tenants):**
- CPU: 2 cores
- RAM: 4 GB
- Storage: 50 GB SSD
- Network: 100 Mbps

**Recommended (10-50 tenants):**
- CPU: 4 cores
- RAM: 8 GB
- Storage: 100 GB SSD
- Network: 1 Gbps

**Large Scale (50+ tenants):**
- CPU: 8+ cores
- RAM: 16+ GB
- Storage: 200+ GB SSD
- Network: 1+ Gbps
- Load balancer
- Multiple instances

### Software Requirements

- Docker 20.x+
- Docker Compose 2.x+ (for Docker deployment)
- Kubernetes 1.25+ (for K8s deployment)
- PostgreSQL 16+
- Redis 7+
- Node.js 20+ (for manual deployment)

## Docker Compose Deployment

### Step 1: Prepare Server

```bash
# Update system
sudo apt update && sudo apt upgrade -y

# Install Docker
curl -fsSL https://get.docker.com | sh
sudo usermod -aG docker $USER

# Install Docker Compose
sudo curl -L "https://github.com/docker/compose/releases/latest/download/docker-compose-$(uname -s)-$(uname -m)" -o /usr/local/bin/docker-compose
sudo chmod +x /usr/local/bin/docker-compose

# Verify installation
docker --version
docker-compose --version
```

### Step 2: Clone Repository

```bash
git clone https://github.com/your-org/nero-discord-bot.git
cd nero-discord-bot
```

### Step 3: Configure Environment

```bash
cp .env.example .env.production
nano .env.production
```

**Production Environment Variables:**
```env
# Environment
NODE_ENV=production
LOG_LEVEL=info

# Discord
DISCORD_CLIENT_ID=your_client_id
DISCORD_CLIENT_SECRET=your_client_secret

# Gemini AI
GEMINI_API_KEY=your_api_key

# Database
DATABASE_HOST=postgres
DATABASE_PORT=5432
DATABASE_NAME=nero_bot
DATABASE_USER=nero_bot_user
DATABASE_PASSWORD=STRONG_PASSWORD_HERE
DATABASE_POOL_MIN=5
DATABASE_POOL_MAX=20

# Redis
REDIS_HOST=redis
REDIS_PORT=6379
REDIS_PASSWORD=STRONG_PASSWORD_HERE

# Dashboard
DASHBOARD_URL=https://dashboard.your-domain.com
DASHBOARD_SECRET=STRONG_SECRET_HERE

# Security
JWT_SECRET=STRONG_JWT_SECRET_HERE
ENCRYPTION_KEY=STRONG_ENCRYPTION_KEY_HERE

# Monitoring
PROMETHEUS_ENABLED=true
PROMETHEUS_PORT=9090
ELASTICSEARCH_URL=http://elasticsearch:9200

# Backup
BACKUP_ENABLED=true
BACKUP_SCHEDULE="0 2 * * *"
BACKUP_RETENTION_DAYS=30
```


### Step 4: Configure Docker Compose

Create `docker-compose.production.yml`:

```yaml
version: '3.8'

services:
  postgres:
    image: postgres:16-alpine
    restart: always
    environment:
      POSTGRES_DB: ${DATABASE_NAME}
      POSTGRES_USER: ${DATABASE_USER}
      POSTGRES_PASSWORD: ${DATABASE_PASSWORD}
    volumes:
      - postgres_data:/var/lib/postgresql/data
      - ./database/init:/docker-entrypoint-initdb.d
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U ${DATABASE_USER}"]
      interval: 10s
      timeout: 5s
      retries: 5

  redis:
    image: redis:7-alpine
    restart: always
    command: redis-server --requirepass ${REDIS_PASSWORD}
    volumes:
      - redis_data:/data
    healthcheck:
      test: ["CMD", "redis-cli", "ping"]
      interval: 10s
      timeout: 5s
      retries: 5

  bot:
    build:
      context: .
      dockerfile: Dockerfile
    restart: always
    env_file: .env.production
    depends_on:
      postgres:
        condition: service_healthy
      redis:
        condition: service_healthy
    volumes:
      - ./logs:/app/logs
      - ./plugins:/app/plugins
    ports:
      - "9090:9090"  # Prometheus metrics

  dashboard:
    build:
      context: ./dashboard
      dockerfile: Dockerfile
    restart: always
    env_file: .env.production
    depends_on:
      - bot
    ports:
      - "3000:3000"

  prometheus:
    image: prom/prometheus:latest
    restart: always
    volumes:
      - ./monitoring/prometheus:/etc/prometheus
      - prometheus_data:/prometheus
    command:
      - '--config.file=/etc/prometheus/prometheus.yml'
      - '--storage.tsdb.path=/prometheus'
    ports:
      - "9091:9090"

  grafana:
    image: grafana/grafana:latest
    restart: always
    environment:
      GF_SECURITY_ADMIN_PASSWORD: ${GRAFANA_PASSWORD}
    volumes:
      - ./monitoring/grafana:/etc/grafana/provisioning
      - grafana_data:/var/lib/grafana
    ports:
      - "3001:3000"
    depends_on:
      - prometheus

  elasticsearch:
    image: docker.elastic.co/elasticsearch/elasticsearch:8.11.0
    restart: always
    environment:
      - discovery.type=single-node
      - xpack.security.enabled=false
      - "ES_JAVA_OPTS=-Xms512m -Xmx512m"
    volumes:
      - elasticsearch_data:/usr/share/elasticsearch/data
    ports:
      - "9200:9200"

volumes:
  postgres_data:
  redis_data:
  prometheus_data:
  grafana_data:
  elasticsearch_data:
```

### Step 5: Build and Start Services

```bash
# Build images
docker-compose -f docker-compose.production.yml build

# Start services
docker-compose -f docker-compose.production.yml up -d

# Check status
docker-compose -f docker-compose.production.yml ps

# View logs
docker-compose -f docker-compose.production.yml logs -f
```

### Step 6: Run Migrations

```bash
docker-compose -f docker-compose.production.yml exec bot npm run db:migrate
```

### Step 7: Create First Tenant

```bash
docker-compose -f docker-compose.production.yml exec bot npm run create-tenant
```

## Kubernetes Deployment

### Step 1: Prepare Kubernetes Cluster

```bash
# Install kubectl
curl -LO "https://dl.k8s.io/release/$(curl -L -s https://dl.k8s.io/release/stable.txt)/bin/linux/amd64/kubectl"
sudo install -o root -g root -m 0755 kubectl /usr/local/bin/kubectl

# Verify cluster access
kubectl cluster-info
kubectl get nodes
```

### Step 2: Create Namespace

```bash
kubectl create namespace nero-bot
kubectl config set-context --current --namespace=nero-bot
```

### Step 3: Create Secrets

```bash
# Create secret for sensitive data
kubectl create secret generic nero-bot-secrets \
  --from-literal=database-password=STRONG_PASSWORD \
  --from-literal=redis-password=STRONG_PASSWORD \
  --from-literal=jwt-secret=STRONG_SECRET \
  --from-literal=encryption-key=STRONG_KEY \
  --from-literal=gemini-api-key=YOUR_API_KEY \
  --from-literal=discord-client-secret=YOUR_SECRET
```

### Step 4: Deploy PostgreSQL

```yaml
# k8s/postgres.yaml
apiVersion: v1
kind: PersistentVolumeClaim
metadata:
  name: postgres-pvc
spec:
  accessModes:
    - ReadWriteOnce
  resources:
    requests:
      storage: 100Gi
---
apiVersion: apps/v1
kind: StatefulSet
metadata:
  name: postgres
spec:
  serviceName: postgres
  replicas: 1
  selector:
    matchLabels:
      app: postgres
  template:
    metadata:
      labels:
        app: postgres
    spec:
      containers:
      - name: postgres
        image: postgres:16-alpine
        env:
        - name: POSTGRES_DB
          value: nero_bot
        - name: POSTGRES_USER
          value: nero_bot_user
        - name: POSTGRES_PASSWORD
          valueFrom:
            secretKeyRef:
              name: nero-bot-secrets
              key: database-password
        ports:
        - containerPort: 5432
        volumeMounts:
        - name: postgres-storage
          mountPath: /var/lib/postgresql/data
  volumeClaimTemplates:
  - metadata:
      name: postgres-storage
    spec:
      accessModes: [ "ReadWriteOnce" ]
      resources:
        requests:
          storage: 100Gi
---
apiVersion: v1
kind: Service
metadata:
  name: postgres
spec:
  selector:
    app: postgres
  ports:
  - port: 5432
    targetPort: 5432
```

Apply:
```bash
kubectl apply -f k8s/postgres.yaml
```

### Step 5: Deploy Redis

```yaml
# k8s/redis.yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: redis
spec:
  replicas: 1
  selector:
    matchLabels:
      app: redis
  template:
    metadata:
      labels:
        app: redis
    spec:
      containers:
      - name: redis
        image: redis:7-alpine
        command: ["redis-server"]
        args: ["--requirepass", "$(REDIS_PASSWORD)"]
        env:
        - name: REDIS_PASSWORD
          valueFrom:
            secretKeyRef:
              name: nero-bot-secrets
              key: redis-password
        ports:
        - containerPort: 6379
        volumeMounts:
        - name: redis-storage
          mountPath: /data
      volumes:
      - name: redis-storage
        persistentVolumeClaim:
          claimName: redis-pvc
---
apiVersion: v1
kind: PersistentVolumeClaim
metadata:
  name: redis-pvc
spec:
  accessModes:
    - ReadWriteOnce
  resources:
    requests:
      storage: 10Gi
---
apiVersion: v1
kind: Service
metadata:
  name: redis
spec:
  selector:
    app: redis
  ports:
  - port: 6379
    targetPort: 6379
```

Apply:
```bash
kubectl apply -f k8s/redis.yaml
```

### Step 6: Deploy Bot

```yaml
# k8s/bot.yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: nero-bot
spec:
  replicas: 3
  selector:
    matchLabels:
      app: nero-bot
  template:
    metadata:
      labels:
        app: nero-bot
    spec:
      containers:
      - name: bot
        image: your-registry/nero-bot:latest
        env:
        - name: NODE_ENV
          value: "production"
        - name: DATABASE_HOST
          value: "postgres"
        - name: DATABASE_PASSWORD
          valueFrom:
            secretKeyRef:
              name: nero-bot-secrets
              key: database-password
        - name: REDIS_HOST
          value: "redis"
        - name: REDIS_PASSWORD
          valueFrom:
            secretKeyRef:
              name: nero-bot-secrets
              key: redis-password
        - name: GEMINI_API_KEY
          valueFrom:
            secretKeyRef:
              name: nero-bot-secrets
              key: gemini-api-key
        ports:
        - containerPort: 9090
          name: metrics
        resources:
          requests:
            memory: "512Mi"
            cpu: "500m"
          limits:
            memory: "2Gi"
            cpu: "2000m"
        livenessProbe:
          httpGet:
            path: /health
            port: 9090
          initialDelaySeconds: 30
          periodSeconds: 10
        readinessProbe:
          httpGet:
            path: /health
            port: 9090
          initialDelaySeconds: 10
          periodSeconds: 5
---
apiVersion: v1
kind: Service
metadata:
  name: nero-bot
spec:
  selector:
    app: nero-bot
  ports:
  - port: 9090
    targetPort: 9090
    name: metrics
```

Apply:
```bash
kubectl apply -f k8s/bot.yaml
```

### Step 7: Deploy Dashboard

```yaml
# k8s/dashboard.yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: dashboard
spec:
  replicas: 2
  selector:
    matchLabels:
      app: dashboard
  template:
    metadata:
      labels:
        app: dashboard
    spec:
      containers:
      - name: dashboard
        image: your-registry/nero-dashboard:latest
        env:
        - name: NODE_ENV
          value: "production"
        - name: API_URL
          value: "http://nero-bot:9090"
        ports:
        - containerPort: 3000
        resources:
          requests:
            memory: "256Mi"
            cpu: "250m"
          limits:
            memory: "1Gi"
            cpu: "1000m"
---
apiVersion: v1
kind: Service
metadata:
  name: dashboard
spec:
  type: LoadBalancer
  selector:
    app: dashboard
  ports:
  - port: 80
    targetPort: 3000
```

Apply:
```bash
kubectl apply -f k8s/dashboard.yaml
```

### Step 8: Configure Ingress

```yaml
# k8s/ingress.yaml
apiVersion: networking.k8s.io/v1
kind: Ingress
metadata:
  name: nero-bot-ingress
  annotations:
    cert-manager.io/cluster-issuer: "letsencrypt-prod"
    nginx.ingress.kubernetes.io/ssl-redirect: "true"
spec:
  ingressClassName: nginx
  tls:
  - hosts:
    - dashboard.your-domain.com
    secretName: dashboard-tls
  rules:
  - host: dashboard.your-domain.com
    http:
      paths:
      - path: /
        pathType: Prefix
        backend:
          service:
            name: dashboard
            port:
              number: 80
```

Apply:
```bash
kubectl apply -f k8s/ingress.yaml
```

## Infrastructure Configuration

### SSL/TLS Certificates

**Using Let's Encrypt with Cert-Manager:**

```bash
# Install cert-manager
kubectl apply -f https://github.com/cert-manager/cert-manager/releases/download/v1.13.0/cert-manager.yaml

# Create ClusterIssuer
kubectl apply -f - <<EOF
apiVersion: cert-manager.io/v1
kind: ClusterIssuer
metadata:
  name: letsencrypt-prod
spec:
  acme:
    server: https://acme-v02.api.letsencrypt.org/directory
    email: admin@your-domain.com
    privateKeySecretRef:
      name: letsencrypt-prod
    solvers:
    - http01:
        ingress:
          class: nginx
EOF
```

### Load Balancer Configuration

**NGINX Configuration:**

```nginx
upstream nero_bot {
    least_conn;
    server bot1.internal:9090;
    server bot2.internal:9090;
    server bot3.internal:9090;
}

upstream dashboard {
    least_conn;
    server dashboard1.internal:3000;
    server dashboard2.internal:3000;
}

server {
    listen 80;
    server_name dashboard.your-domain.com;
    return 301 https://$server_name$request_uri;
}

server {
    listen 443 ssl http2;
    server_name dashboard.your-domain.com;

    ssl_certificate /etc/ssl/certs/dashboard.crt;
    ssl_certificate_key /etc/ssl/private/dashboard.key;
    ssl_protocols TLSv1.2 TLSv1.3;
    ssl_ciphers HIGH:!aNULL:!MD5;

    location / {
        proxy_pass http://dashboard;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    location /api {
        proxy_pass http://nero_bot;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
    }
}
```

### Firewall Configuration

```bash
# Allow SSH
sudo ufw allow 22/tcp

# Allow HTTP/HTTPS
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp

# Allow PostgreSQL (internal only)
sudo ufw allow from 10.0.0.0/8 to any port 5432

# Allow Redis (internal only)
sudo ufw allow from 10.0.0.0/8 to any port 6379

# Enable firewall
sudo ufw enable
```

## Backup and Recovery

### Automated Backups

**Backup Script:**

```bash
#!/bin/bash
# backup.sh

DATE=$(date +%Y%m%d_%H%M%S)
BACKUP_DIR="/backups"
RETENTION_DAYS=30

# Backup PostgreSQL
docker-compose exec -T postgres pg_dumpall -U postgres | gzip > "$BACKUP_DIR/postgres_$DATE.sql.gz"

# Backup Redis
docker-compose exec -T redis redis-cli --rdb /data/dump.rdb
docker cp redis:/data/dump.rdb "$BACKUP_DIR/redis_$DATE.rdb"

# Backup configuration
tar -czf "$BACKUP_DIR/config_$DATE.tar.gz" .env.production docker-compose.production.yml

# Upload to S3 (optional)
aws s3 cp "$BACKUP_DIR/" s3://your-bucket/backups/ --recursive --exclude "*" --include "*$DATE*"

# Clean old backups
find "$BACKUP_DIR" -name "*.gz" -mtime +$RETENTION_DAYS -delete
find "$BACKUP_DIR" -name "*.rdb" -mtime +$RETENTION_DAYS -delete

echo "Backup completed: $DATE"
```

**Schedule with Cron:**

```bash
# Edit crontab
crontab -e

# Add backup job (daily at 2 AM)
0 2 * * * /path/to/backup.sh >> /var/log/nero-backup.log 2>&1
```

### Recovery Procedures

**Restore from Backup:**

```bash
#!/bin/bash
# restore.sh

BACKUP_FILE=$1

if [ -z "$BACKUP_FILE" ]; then
    echo "Usage: ./restore.sh <backup_file>"
    exit 1
fi

# Stop services
docker-compose -f docker-compose.production.yml down

# Restore PostgreSQL
gunzip < "$BACKUP_FILE" | docker-compose exec -T postgres psql -U postgres

# Restart services
docker-compose -f docker-compose.production.yml up -d

echo "Restore completed"
```

## Monitoring Setup

### Prometheus Configuration

```yaml
# monitoring/prometheus/prometheus.yml
global:
  scrape_interval: 15s
  evaluation_interval: 15s

scrape_configs:
  - job_name: 'nero-bot'
    static_configs:
      - targets: ['bot:9090']
    
  - job_name: 'postgres'
    static_configs:
      - targets: ['postgres-exporter:9187']
    
  - job_name: 'redis'
    static_configs:
      - targets: ['redis-exporter:9121']

alerting:
  alertmanagers:
    - static_configs:
        - targets: ['alertmanager:9093']

rule_files:
  - '/etc/prometheus/alerts.yml'
```

### Grafana Dashboards

Import pre-configured dashboards:
1. Access Grafana at `http://your-server:3001`
2. Login with admin credentials
3. Go to Dashboards > Import
4. Upload dashboard JSON files from `monitoring/grafana/dashboards/`

### Alert Configuration

```yaml
# monitoring/prometheus/alerts.yml
groups:
  - name: nero-bot
    rules:
      - alert: BotDown
        expr: up{job="nero-bot"} == 0
        for: 5m
        labels:
          severity: critical
        annotations:
          summary: "Bot is down"
          description: "Bot has been down for more than 5 minutes"
      
      - alert: HighErrorRate
        expr: rate(errors_total[5m]) > 0.05
        for: 10m
        labels:
          severity: warning
        annotations:
          summary: "High error rate detected"
          description: "Error rate is above 5% for 10 minutes"
      
      - alert: DatabaseConnectionPoolExhausted
        expr: database_pool_active / database_pool_max > 0.9
        for: 5m
        labels:
          severity: warning
        annotations:
          summary: "Database connection pool nearly exhausted"
```

## Troubleshooting

### Common Issues

**Bot Not Starting:**
```bash
# Check logs
docker-compose logs bot

# Check environment variables
docker-compose exec bot env | grep -E "DATABASE|REDIS|GEMINI"

# Verify database connection
docker-compose exec bot npm run db:test
```

**High Memory Usage:**
```bash
# Check container stats
docker stats

# Check for memory leaks
docker-compose exec bot node --expose-gc --inspect=0.0.0.0:9229 dist/index.js

# Restart with memory limit
docker-compose up -d --scale bot=0
docker-compose up -d --scale bot=1 --memory=2g
```

**Database Connection Issues:**
```bash
# Check PostgreSQL logs
docker-compose logs postgres

# Test connection
docker-compose exec postgres psql -U postgres -d nero_bot -c "SELECT 1"

# Check connection pool
docker-compose exec bot npm run db:pool-status
```

**Redis Connection Issues:**
```bash
# Check Redis logs
docker-compose logs redis

# Test connection
docker-compose exec redis redis-cli -a $REDIS_PASSWORD ping

# Check memory usage
docker-compose exec redis redis-cli -a $REDIS_PASSWORD info memory
```

### Performance Optimization

**Database Optimization:**
```sql
-- Analyze tables
ANALYZE;

-- Vacuum tables
VACUUM ANALYZE;

-- Check slow queries
SELECT query, mean_exec_time, calls 
FROM pg_stat_statements 
WHERE mean_exec_time > 1000 
ORDER BY mean_exec_time DESC 
LIMIT 10;

-- Add missing indexes
CREATE INDEX CONCURRENTLY idx_audit_logs_timestamp 
ON audit_logs(timestamp DESC);
```

**Redis Optimization:**
```bash
# Check memory usage
redis-cli INFO memory

# Set maxmemory policy
redis-cli CONFIG SET maxmemory-policy allkeys-lru

# Enable persistence
redis-cli CONFIG SET save "900 1 300 10 60 10000"
```

## Security Hardening

### System Security

```bash
# Update system
sudo apt update && sudo apt upgrade -y

# Install fail2ban
sudo apt install fail2ban -y

# Configure SSH
sudo nano /etc/ssh/sshd_config
# Set: PermitRootLogin no
# Set: PasswordAuthentication no

# Restart SSH
sudo systemctl restart sshd
```

### Application Security

1. **Rotate Secrets Regularly**
2. **Enable Rate Limiting**
3. **Use HTTPS Only**
4. **Implement WAF**
5. **Regular Security Audits**
6. **Keep Dependencies Updated**

### Database Security

```sql
-- Revoke public access
REVOKE ALL ON SCHEMA public FROM PUBLIC;

-- Create read-only user
CREATE USER readonly WITH PASSWORD 'strong_password';
GRANT CONNECT ON DATABASE nero_bot TO readonly;
GRANT USAGE ON SCHEMA public TO readonly;
GRANT SELECT ON ALL TABLES IN SCHEMA public TO readonly;
```

## Scaling

### Horizontal Scaling

**Add More Bot Instances:**
```bash
# Docker Compose
docker-compose up -d --scale bot=5

# Kubernetes
kubectl scale deployment nero-bot --replicas=5
```

### Vertical Scaling

**Increase Resources:**
```yaml
# docker-compose.production.yml
services:
  bot:
    deploy:
      resources:
        limits:
          cpus: '4'
          memory: 8G
        reservations:
          cpus: '2'
          memory: 4G
```

### Database Scaling

**Read Replicas:**
```yaml
# Add read replica
services:
  postgres-replica:
    image: postgres:16-alpine
    environment:
      POSTGRES_PRIMARY_HOST: postgres
      POSTGRES_REPLICATION_MODE: slave
```

## Maintenance

### Update Procedure

```bash
# 1. Backup current state
./backup.sh

# 2. Pull latest changes
git pull origin main

# 3. Build new images
docker-compose -f docker-compose.production.yml build

# 4. Run migrations
docker-compose -f docker-compose.production.yml run --rm bot npm run db:migrate

# 5. Rolling update
docker-compose -f docker-compose.production.yml up -d --no-deps --build bot

# 6. Verify health
curl http://localhost:9090/health

# 7. Check logs
docker-compose -f docker-compose.production.yml logs -f bot
```

### Health Checks

```bash
# Check all services
docker-compose ps

# Check bot health
curl http://localhost:9090/health

# Check metrics
curl http://localhost:9090/metrics

# Check database
docker-compose exec postgres pg_isready

# Check Redis
docker-compose exec redis redis-cli ping
```

## Support

- Documentation: https://docs.nero-bot.com
- GitHub: https://github.com/nero-bot/nero-discord-bot
- Discord: https://discord.gg/nero-bot
- Email: support@nero-bot.com
