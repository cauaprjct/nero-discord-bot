-- ============================================================================
-- Organizations / Clãs Module Schema
-- ============================================================================

-- Organizations
CREATE TABLE IF NOT EXISTS organizations (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    tenant_id VARCHAR(255) NOT NULL,
    name VARCHAR(100) NOT NULL,
    tag VARCHAR(10) NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    leader_id VARCHAR(255) NOT NULL,
    icon_url TEXT,
    color INTEGER DEFAULT 0,
    text_channel_id VARCHAR(255),
    voice_channel_id VARCHAR(255),
    role_id VARCHAR(255),
    status VARCHAR(50) NOT NULL DEFAULT 'active'
        CHECK (status IN ('active', 'inactive', 'disbanded')),
    max_members INTEGER DEFAULT 50,
    points INTEGER DEFAULT 0,
    level INTEGER DEFAULT 1,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    UNIQUE(tenant_id, name),
    UNIQUE(tenant_id, tag)
);

-- Organization members
CREATE TABLE IF NOT EXISTS org_members (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    user_id VARCHAR(255) NOT NULL,
    user_tag VARCHAR(255) NOT NULL DEFAULT '',
    rank VARCHAR(50) NOT NULL DEFAULT 'recruit'
        CHECK (rank IN ('leader', 'co_leader', 'veteran', 'member', 'recruit')),
    points INTEGER DEFAULT 0,
    joined_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    UNIQUE(org_id, user_id)
);

-- Organization action logs
CREATE TABLE IF NOT EXISTS org_logs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    action VARCHAR(100) NOT NULL,
    actor_id VARCHAR(255) NOT NULL,
    target_id VARCHAR(255),
    details TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- ─── Indexes ─────────────────────────────────────────────────────────────────

CREATE INDEX IF NOT EXISTS idx_orgs_tenant ON organizations(tenant_id);
CREATE INDEX IF NOT EXISTS idx_orgs_tenant_status ON organizations(tenant_id, status);
CREATE INDEX IF NOT EXISTS idx_orgs_leader ON organizations(tenant_id, leader_id);

CREATE INDEX IF NOT EXISTS idx_org_members_org ON org_members(org_id);
CREATE INDEX IF NOT EXISTS idx_org_members_user ON org_members(user_id);
CREATE INDEX IF NOT EXISTS idx_org_members_rank ON org_members(org_id, rank);

CREATE INDEX IF NOT EXISTS idx_org_logs_org ON org_logs(org_id);
CREATE INDEX IF NOT EXISTS idx_org_logs_time ON org_logs(org_id, created_at DESC);

-- ─── Triggers ────────────────────────────────────────────────────────────────

DROP TRIGGER IF EXISTS update_organizations_updated_at ON organizations;
CREATE TRIGGER update_organizations_updated_at
    BEFORE UPDATE ON organizations
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

DROP TRIGGER IF EXISTS update_org_members_updated_at ON org_members;
CREATE TRIGGER update_org_members_updated_at
    BEFORE UPDATE ON org_members
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
