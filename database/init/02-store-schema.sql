-- ============================================================================
-- Store Module Schema - Loja + Pix + Entrega Automática
-- ============================================================================

-- Products catalog
CREATE TABLE IF NOT EXISTS products (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    tenant_id VARCHAR(255) NOT NULL,
    name VARCHAR(255) NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    price DECIMAL(10, 2) NOT NULL CHECK (price > 0),
    stock INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0),
    type VARCHAR(50) NOT NULL CHECK (type IN ('text', 'file', 'role', 'webhook')),
    delivery_data JSONB NOT NULL DEFAULT '{}',
    image_url TEXT,
    category VARCHAR(100),
    status VARCHAR(50) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive', 'out_of_stock')),
    max_per_user INTEGER,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Sales / orders
CREATE TABLE IF NOT EXISTS sales (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    tenant_id VARCHAR(255) NOT NULL,
    product_id UUID NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
    user_id VARCHAR(255) NOT NULL,
    user_tag VARCHAR(255) NOT NULL,
    guild_id VARCHAR(255) NOT NULL,
    amount DECIMAL(10, 2) NOT NULL CHECK (amount > 0),
    quantity INTEGER NOT NULL DEFAULT 1 CHECK (quantity > 0),
    payment_status VARCHAR(50) NOT NULL DEFAULT 'pending'
        CHECK (payment_status IN ('pending', 'approved', 'rejected', 'cancelled', 'refunded', 'expired')),
    sale_status VARCHAR(50) NOT NULL DEFAULT 'awaiting_payment'
        CHECK (sale_status IN ('awaiting_payment', 'payment_confirmed', 'delivered', 'cancelled', 'refunded', 'expired', 'delivery_failed')),
    mp_payment_id VARCHAR(255),
    payment_data JSONB,
    ticket_channel_id VARCHAR(255),
    delivered_at TIMESTAMP WITH TIME ZONE,
    delivery_details TEXT,
    cancel_reason TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Store configuration per tenant
CREATE TABLE IF NOT EXISTS store_configs (
    tenant_id VARCHAR(255) PRIMARY KEY,
    mp_access_token TEXT,
    webhook_base_url TEXT,
    webhook_port INTEGER DEFAULT 3001,
    payment_expiration_minutes INTEGER DEFAULT 30,
    auto_close_ticket_minutes INTEGER DEFAULT 5,
    ai_sales_assistant_enabled BOOLEAN DEFAULT true,
    sale_ticket_category VARCHAR(255) DEFAULT 'Vendas',
    sale_notification_channel_id VARCHAR(255),
    store_catalog_channel_id VARCHAR(255),
    support_role_ids TEXT[] DEFAULT '{}',
    currency_symbol VARCHAR(10) DEFAULT 'R$',
    max_pending_sales_per_user INTEGER DEFAULT 3,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- ─── Indexes ─────────────────────────────────────────────────────────────────

-- Products
CREATE INDEX IF NOT EXISTS idx_products_tenant ON products(tenant_id);
CREATE INDEX IF NOT EXISTS idx_products_tenant_status ON products(tenant_id, status);
CREATE INDEX IF NOT EXISTS idx_products_tenant_category ON products(tenant_id, category);
CREATE INDEX IF NOT EXISTS idx_products_tenant_type ON products(tenant_id, type);

-- Sales
CREATE INDEX IF NOT EXISTS idx_sales_tenant ON sales(tenant_id);
CREATE INDEX IF NOT EXISTS idx_sales_tenant_user ON sales(tenant_id, user_id);
CREATE INDEX IF NOT EXISTS idx_sales_tenant_product ON sales(tenant_id, product_id);
CREATE INDEX IF NOT EXISTS idx_sales_payment_status ON sales(tenant_id, payment_status);
CREATE INDEX IF NOT EXISTS idx_sales_sale_status ON sales(tenant_id, sale_status);
CREATE INDEX IF NOT EXISTS idx_sales_mp_payment_id ON sales(mp_payment_id);
CREATE INDEX IF NOT EXISTS idx_sales_ticket_channel ON sales(ticket_channel_id);
CREATE INDEX IF NOT EXISTS idx_sales_created_at ON sales(tenant_id, created_at DESC);

-- ─── Triggers ────────────────────────────────────────────────────────────────

-- Auto-update updated_at on products
DROP TRIGGER IF EXISTS update_products_updated_at ON products;
CREATE TRIGGER update_products_updated_at
    BEFORE UPDATE ON products
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- Auto-update updated_at on sales
DROP TRIGGER IF EXISTS update_sales_updated_at ON sales;
CREATE TRIGGER update_sales_updated_at
    BEFORE UPDATE ON sales
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- Auto-update updated_at on store_configs
DROP TRIGGER IF EXISTS update_store_configs_updated_at ON store_configs;
CREATE TRIGGER update_store_configs_updated_at
    BEFORE UPDATE ON store_configs
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- ─── Function: Auto-set product out_of_stock when stock reaches 0 ───────────

CREATE OR REPLACE FUNCTION check_product_stock()
RETURNS TRIGGER AS $$
BEGIN
    IF NEW.stock = 0 AND NEW.status = 'active' THEN
        NEW.status = 'out_of_stock';
    ELSIF NEW.stock > 0 AND OLD.stock = 0 AND NEW.status = 'out_of_stock' THEN
        NEW.status = 'active';
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trigger_check_product_stock ON products;
CREATE TRIGGER trigger_check_product_stock
    BEFORE UPDATE ON products
    FOR EACH ROW EXECUTE FUNCTION check_product_stock();
