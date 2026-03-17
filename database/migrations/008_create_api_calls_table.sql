-- Migration: Create API calls table for usage tracking
-- This table stores all external API calls for monitoring and cost tracking

CREATE TABLE IF NOT EXISTS api_calls (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  service VARCHAR(100) NOT NULL,
  endpoint VARCHAR(255) NOT NULL,
  method VARCHAR(10) NOT NULL,
  status_code INTEGER,
  response_time INTEGER NOT NULL, -- in milliseconds
  tokens_used INTEGER DEFAULT 0,
  cost DECIMAL(10, 6) DEFAULT 0, -- in USD
  metadata JSONB DEFAULT '{}',
  timestamp TIMESTAMP DEFAULT NOW()
);

-- Indexes for efficient querying
CREATE INDEX idx_api_calls_tenant_timestamp ON api_calls(tenant_id, timestamp DESC);
CREATE INDEX idx_api_calls_service ON api_calls(tenant_id, service, timestamp DESC);
CREATE INDEX idx_api_calls_status ON api_calls(status_code, timestamp DESC);

-- Create API limits table
CREATE TABLE IF NOT EXISTS api_limits (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  service VARCHAR(100) NOT NULL,
  max_calls_per_hour INTEGER,
  max_calls_per_day INTEGER,
  max_calls_per_month INTEGER,
  max_tokens_per_day INTEGER,
  max_tokens_per_month INTEGER,
  max_cost_per_day DECIMAL(10, 2),
  max_cost_per_month DECIMAL(10, 2),
  alert_threshold DECIMAL(3, 2) DEFAULT 0.80, -- Alert at 80% of limit
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW(),
  UNIQUE(tenant_id, service)
);

-- Index for limit lookups
CREATE INDEX idx_api_limits_tenant_service ON api_limits(tenant_id, service);

COMMENT ON TABLE api_calls IS 'Stores all external API calls for monitoring and cost tracking';
COMMENT ON TABLE api_limits IS 'Stores API usage limits per tenant and service';
COMMENT ON COLUMN api_calls.tokens_used IS 'Number of tokens consumed (for AI APIs)';
COMMENT ON COLUMN api_calls.cost IS 'Cost of the API call in USD';
COMMENT ON COLUMN api_limits.alert_threshold IS 'Percentage of limit at which to trigger alerts (0.0-1.0)';
