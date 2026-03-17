-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Tenant configuration
CREATE TABLE tenants (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name VARCHAR(255) NOT NULL,
  discord_token TEXT NOT NULL,
  status VARCHAR(50) DEFAULT 'active',
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

-- Tenant configuration key-value store
CREATE TABLE tenant_configs (
  tenant_id UUID REFERENCES tenants(id) ON DELETE CASCADE,
  key VARCHAR(255) NOT NULL,
  value JSONB NOT NULL,
  updated_at TIMESTAMP DEFAULT NOW(),
  PRIMARY KEY (tenant_id, key)
);

-- Module activation per tenant
CREATE TABLE tenant_modules (
  tenant_id UUID REFERENCES tenants(id) ON DELETE CASCADE,
  module_id VARCHAR(100) NOT NULL,
  enabled BOOLEAN DEFAULT true,
  config JSONB,
  PRIMARY KEY (tenant_id, module_id)
);

-- Commands registry
CREATE TABLE commands (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id UUID REFERENCES tenants(id) ON DELETE CASCADE,
  name VARCHAR(100) NOT NULL,
  description TEXT,
  module_id VARCHAR(100),
  enabled BOOLEAN DEFAULT true,
  rate_limit JSONB,
  UNIQUE (tenant_id, name)
);

-- Permissions
CREATE TABLE permissions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id UUID REFERENCES tenants(id) ON DELETE CASCADE,
  resource_type VARCHAR(50) NOT NULL,
  resource_id VARCHAR(255),
  action VARCHAR(50) NOT NULL,
  role_id VARCHAR(100) NOT NULL
);

-- Audit logs
CREATE TABLE audit_logs (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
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

-- Moderation actions
CREATE TABLE moderation_actions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id UUID REFERENCES tenants(id) ON DELETE CASCADE,
  user_id VARCHAR(100) NOT NULL,
  moderator_id VARCHAR(100),
  action_type VARCHAR(50) NOT NULL,
  reason TEXT,
  confidence DECIMAL(3,2),
  context JSONB,
  timestamp TIMESTAMP DEFAULT NOW()
);

-- User reputation
CREATE TABLE user_reputation (
  tenant_id UUID REFERENCES tenants(id) ON DELETE CASCADE,
  user_id VARCHAR(100) NOT NULL,
  score INTEGER DEFAULT 0,
  violations INTEGER DEFAULT 0,
  corrections INTEGER DEFAULT 0,
  last_updated TIMESTAMP DEFAULT NOW(),
  PRIMARY KEY (tenant_id, user_id)
);

-- Webhooks
CREATE TABLE webhooks (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id UUID REFERENCES tenants(id) ON DELETE CASCADE,
  url TEXT NOT NULL,
  events TEXT[] NOT NULL,
  headers JSONB,
  retry_policy JSONB,
  enabled BOOLEAN DEFAULT true,
  created_at TIMESTAMP DEFAULT NOW()
);

-- Webhook attempts
CREATE TABLE webhook_attempts (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  webhook_id UUID REFERENCES webhooks(id) ON DELETE CASCADE,
  event_type VARCHAR(100) NOT NULL,
  payload JSONB NOT NULL,
  status_code INTEGER,
  response TEXT,
  attempt_number INTEGER DEFAULT 1,
  timestamp TIMESTAMP DEFAULT NOW()
);

-- Scheduled commands
CREATE TABLE scheduled_commands (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id UUID REFERENCES tenants(id) ON DELETE CASCADE,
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

-- Tickets
CREATE TABLE tickets (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id UUID REFERENCES tenants(id) ON DELETE CASCADE,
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

-- Ticket messages archive
CREATE TABLE ticket_messages (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  ticket_id UUID REFERENCES tickets(id) ON DELETE CASCADE,
  user_id VARCHAR(100) NOT NULL,
  content TEXT NOT NULL,
  attachments JSONB,
  timestamp TIMESTAMP DEFAULT NOW()
);

-- Analytics metrics
CREATE TABLE metrics (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id UUID REFERENCES tenants(id) ON DELETE CASCADE,
  metric_type VARCHAR(100) NOT NULL,
  value DECIMAL(10,2) NOT NULL,
  dimensions JSONB,
  timestamp TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_metrics_tenant_type_timestamp ON metrics(tenant_id, metric_type, timestamp DESC);

-- Documents processed
CREATE TABLE documents (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id UUID REFERENCES tenants(id) ON DELETE CASCADE,
  file_url TEXT NOT NULL,
  file_type VARCHAR(50) NOT NULL,
  extracted_text TEXT,
  metadata JSONB,
  processed_at TIMESTAMP DEFAULT NOW()
);

-- Conversation context (for AI)
CREATE TABLE conversation_contexts (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id UUID REFERENCES tenants(id) ON DELETE CASCADE,
  channel_id VARCHAR(100) NOT NULL,
  user_id VARCHAR(100) NOT NULL,
  messages JSONB NOT NULL,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW(),
  UNIQUE (tenant_id, channel_id, user_id)
);

-- Function to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ language 'plpgsql';

-- Triggers for updated_at
CREATE TRIGGER update_tenants_updated_at BEFORE UPDATE ON tenants
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_tenant_configs_updated_at BEFORE UPDATE ON tenant_configs
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_conversation_contexts_updated_at BEFORE UPDATE ON conversation_contexts
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- Backups
CREATE TABLE backups (
  backup_id VARCHAR(255) PRIMARY KEY,
  type VARCHAR(50) NOT NULL,
  tenant_id UUID REFERENCES tenants(id) ON DELETE CASCADE,
  size BIGINT NOT NULL,
  created_at TIMESTAMP DEFAULT NOW(),
  checksum VARCHAR(64) NOT NULL,
  compressed BOOLEAN DEFAULT true,
  location TEXT NOT NULL,
  success BOOLEAN DEFAULT true
);

CREATE INDEX idx_backups_type_created ON backups(type, created_at DESC);
CREATE INDEX idx_backups_tenant ON backups(tenant_id, created_at DESC);

-- API calls history
CREATE TABLE api_calls (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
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
CREATE INDEX idx_api_calls_tenant_timestamp 
  ON api_calls(tenant_id, timestamp DESC);

-- API limits configuration
CREATE TABLE api_limits (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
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

CREATE INDEX idx_api_limits_tenant ON api_limits(tenant_id);
