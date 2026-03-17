-- ============================================================================
-- Roblox Whitelist Module Schema
-- ============================================================================

-- Verified Roblox accounts linked to Discord users
CREATE TABLE IF NOT EXISTS roblox_verifications (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    tenant_id VARCHAR(255) NOT NULL,
    discord_user_id VARCHAR(255) NOT NULL,
    discord_user_tag VARCHAR(255) NOT NULL DEFAULT '',
    roblox_user_id BIGINT NOT NULL,
    roblox_username VARCHAR(255) NOT NULL,
    roblox_display_name VARCHAR(255) NOT NULL DEFAULT '',
    roblox_account_age_days INTEGER NOT NULL DEFAULT 0,
    status VARCHAR(50) NOT NULL DEFAULT 'verified'
        CHECK (status IN ('verified', 'pending', 'rejected', 'revoked')),
    verified_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    UNIQUE(tenant_id, discord_user_id),
    UNIQUE(tenant_id, roblox_user_id)
);

-- Blacklisted Roblox/Discord accounts
CREATE TABLE IF NOT EXISTS roblox_blacklist (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    tenant_id VARCHAR(255) NOT NULL,
    roblox_user_id BIGINT,
    roblox_username VARCHAR(255),
    discord_user_id VARCHAR(255),
    reason TEXT NOT NULL DEFAULT '',
    added_by VARCHAR(255) NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Whitelist configuration per tenant
CREATE TABLE IF NOT EXISTS roblox_configs (
    tenant_id VARCHAR(255) PRIMARY KEY,
    verified_role_id VARCHAR(255),
    unverified_role_id VARCHAR(255),
    verification_channel_id VARCHAR(255),
    log_channel_id VARCHAR(255),
    welcome_message TEXT,
    min_roblox_account_age_days INTEGER DEFAULT 30,
    min_discord_account_age_days INTEGER DEFAULT 7,
    max_roblox_accounts_per_discord INTEGER DEFAULT 1,
    max_discord_accounts_per_roblox INTEGER DEFAULT 1,
    allow_cross_server_verification BOOLEAN DEFAULT true,
    block_banned_accounts BOOLEAN DEFAULT true,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- ─── Indexes ─────────────────────────────────────────────────────────────────

CREATE INDEX IF NOT EXISTS idx_roblox_verifications_tenant ON roblox_verifications(tenant_id);
CREATE INDEX IF NOT EXISTS idx_roblox_verifications_discord ON roblox_verifications(tenant_id, discord_user_id);
CREATE INDEX IF NOT EXISTS idx_roblox_verifications_roblox ON roblox_verifications(tenant_id, roblox_user_id);
CREATE INDEX IF NOT EXISTS idx_roblox_verifications_status ON roblox_verifications(tenant_id, status);

CREATE INDEX IF NOT EXISTS idx_roblox_blacklist_tenant ON roblox_blacklist(tenant_id);
CREATE INDEX IF NOT EXISTS idx_roblox_blacklist_roblox ON roblox_blacklist(tenant_id, roblox_user_id);
CREATE INDEX IF NOT EXISTS idx_roblox_blacklist_discord ON roblox_blacklist(tenant_id, discord_user_id);

-- ─── Triggers ────────────────────────────────────────────────────────────────

DROP TRIGGER IF EXISTS update_roblox_verifications_updated_at ON roblox_verifications;
CREATE TRIGGER update_roblox_verifications_updated_at
    BEFORE UPDATE ON roblox_verifications
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

DROP TRIGGER IF EXISTS update_roblox_configs_updated_at ON roblox_configs;
CREATE TRIGGER update_roblox_configs_updated_at
    BEFORE UPDATE ON roblox_configs
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
