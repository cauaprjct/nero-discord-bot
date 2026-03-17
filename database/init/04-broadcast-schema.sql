-- ============================================================================
-- Broadcast / Divulgação Automática Module Schema
-- ============================================================================

-- Broadcast schedules
CREATE TABLE IF NOT EXISTS broadcasts (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    tenant_id VARCHAR(255) NOT NULL,
    name VARCHAR(255) NOT NULL,
    type VARCHAR(50) NOT NULL DEFAULT 'recurring'
        CHECK (type IN ('recurring', 'one_time', 'product_rotation')),
    channel_ids TEXT[] NOT NULL DEFAULT '{}',
    template_id UUID,
    custom_content JSONB,
    cron_expression VARCHAR(100) NOT NULL,
    timezone VARCHAR(50) NOT NULL DEFAULT 'America/Sao_Paulo',
    status VARCHAR(50) NOT NULL DEFAULT 'active'
        CHECK (status IN ('active', 'paused', 'completed', 'failed')),
    mention_role_ids TEXT[] DEFAULT '{}',
    product_rotation BOOLEAN DEFAULT false,
    rotation_index INTEGER DEFAULT 0,
    max_executions INTEGER DEFAULT 0,
    execution_count INTEGER DEFAULT 0,
    last_executed_at TIMESTAMP WITH TIME ZONE,
    next_execution_at TIMESTAMP WITH TIME ZONE,
    created_by VARCHAR(255) NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Broadcast templates
CREATE TABLE IF NOT EXISTS broadcast_templates (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    tenant_id VARCHAR(255) NOT NULL,
    name VARCHAR(100) NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    content JSONB NOT NULL,
    variables TEXT[] DEFAULT '{}',
    built_in BOOLEAN DEFAULT false,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    UNIQUE(tenant_id, name)
);

-- Broadcast execution log
CREATE TABLE IF NOT EXISTS broadcast_executions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    broadcast_id UUID NOT NULL REFERENCES broadcasts(id) ON DELETE CASCADE,
    channel_id VARCHAR(255) NOT NULL,
    message_id VARCHAR(255),
    success BOOLEAN NOT NULL DEFAULT true,
    error TEXT,
    executed_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- ─── Indexes ─────────────────────────────────────────────────────────────────

CREATE INDEX IF NOT EXISTS idx_broadcasts_tenant ON broadcasts(tenant_id);
CREATE INDEX IF NOT EXISTS idx_broadcasts_tenant_status ON broadcasts(tenant_id, status);
CREATE INDEX IF NOT EXISTS idx_broadcasts_next_exec ON broadcasts(next_execution_at) WHERE status = 'active';
CREATE INDEX IF NOT EXISTS idx_broadcast_templates_tenant ON broadcast_templates(tenant_id);
CREATE INDEX IF NOT EXISTS idx_broadcast_executions_broadcast ON broadcast_executions(broadcast_id);
CREATE INDEX IF NOT EXISTS idx_broadcast_executions_time ON broadcast_executions(executed_at DESC);

-- ─── Triggers ────────────────────────────────────────────────────────────────

DROP TRIGGER IF EXISTS update_broadcasts_updated_at ON broadcasts;
CREATE TRIGGER update_broadcasts_updated_at
    BEFORE UPDATE ON broadcasts
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

DROP TRIGGER IF EXISTS update_broadcast_templates_updated_at ON broadcast_templates;
CREATE TRIGGER update_broadcast_templates_updated_at
    BEFORE UPDATE ON broadcast_templates
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
