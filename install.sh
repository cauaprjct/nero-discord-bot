#!/bin/bash

# ============================================================================
# 🤖 Nero Discord Bot — Instalação Rápida (Linux/Mac)
# ============================================================================

set -e

echo ""
echo "╔══════════════════════════════════════════════════╗"
echo "║     🤖 NERO DISCORD BOT — INSTALAÇÃO RÁPIDA     ║"
echo "╚══════════════════════════════════════════════════╝"
echo ""

# Check Node.js
if ! command -v node &> /dev/null; then
    echo "❌ Node.js não encontrado!"
    echo "   Instale em: https://nodejs.org (versão 20+)"
    exit 1
fi

NODE_VERSION=$(node -v | cut -d'v' -f2 | cut -d'.' -f1)
if [ "$NODE_VERSION" -lt 18 ]; then
    echo "❌ Node.js versão $NODE_VERSION detectada. Mínimo: 18"
    echo "   Atualize em: https://nodejs.org"
    exit 1
fi

echo "✅ Node.js $(node -v) detectado"

# Install dependencies
echo ""
echo "📦 Instalando dependências..."
npm install --production=false
echo "✅ Dependências instaladas"

# Create .env if not exists
if [ ! -f .env ]; then
    echo ""
    echo "📝 Criando arquivo .env..."
    echo ""

    # Discord Token
    read -p "🔑 Cole seu DISCORD_TOKEN: " DISCORD_TOKEN
    if [ -z "$DISCORD_TOKEN" ]; then
        echo "⚠️  Token não informado. Edite o .env manualmente depois."
        DISCORD_TOKEN="COLE_SEU_TOKEN_AQUI"
    fi

    # Gemini API Key
    read -p "🧠 Cole seu GEMINI_API_KEY (Enter para pular): " GEMINI_KEY
    if [ -z "$GEMINI_KEY" ]; then
        GEMINI_KEY=""
    fi

    # Mercado Pago
    read -p "💰 Cole seu MERCADOPAGO_ACCESS_TOKEN (Enter para pular): " MP_TOKEN
    if [ -z "$MP_TOKEN" ]; then
        MP_TOKEN=""
    fi

    # Database
    read -p "🗄️  Cole seu DATABASE_URL (Enter para Postgres local): " DB_URL

    cat > .env << EOF
# ============================================
# Nero Discord Bot - Configuração
# Gerado pelo instalador em $(date)
# ============================================

# DISCORD (OBRIGATÓRIO)
DISCORD_TOKEN=$DISCORD_TOKEN
DISCORD_PREFIX=!

# BANCO DE DADOS
$(if [ -n "$DB_URL" ]; then echo "DATABASE_URL=$DB_URL"; echo "DATABASE_SSL=true"; else echo "DATABASE_HOST=localhost"; echo "DATABASE_PORT=5432"; echo "DATABASE_NAME=nero_bot"; echo "DATABASE_USER=postgres"; echo "DATABASE_PASSWORD=postgres"; fi)

# CACHE (desabilitado por padrão — usa memória)
REDIS_ENABLED=false

# IA GEMINI
GEMINI_API_KEY=$GEMINI_KEY

# LOJA + PIX
STORE_ENABLED=true
MERCADOPAGO_ACCESS_TOKEN=$MP_TOKEN
WEBHOOK_PORT=3001
AI_SALES_ASSISTANT=true

# WHITELIST ROBLOX
ROBLOX_ENABLED=true
ROBLOX_VERIFIED_ROLE_ID=

# GERAL
NODE_ENV=production
LOG_LEVEL=info
JWT_SECRET=$(openssl rand -hex 32 2>/dev/null || echo "$(date +%s)$(head /dev/urandom | tr -dc A-Za-z0-9 | head -c 32)")
EOF

    echo "✅ Arquivo .env criado"
else
    echo "ℹ️  Arquivo .env já existe — mantido"
fi

# Build TypeScript
echo ""
echo "🔨 Compilando TypeScript..."
npx tsc
echo "✅ Build concluído"

# Run migrations
echo ""
echo "🗄️  Executando migrações do banco de dados..."
if node dist/database/migrate.js 2>/dev/null; then
    echo "✅ Migrações executadas"
else
    echo "⚠️  Migrações falharam (banco de dados pode não estar disponível)"
    echo "   Execute manualmente depois: npm run db:migrate"
fi

echo ""
echo "╔══════════════════════════════════════════════════╗"
echo "║          ✅ INSTALAÇÃO CONCLUÍDA!                ║"
echo "╠══════════════════════════════════════════════════╣"
echo "║                                                  ║"
echo "║  Para iniciar o bot:                             ║"
echo "║    npm start                                     ║"
echo "║                                                  ║"
echo "║  Para desenvolvimento:                           ║"
echo "║    npm run dev                                   ║"
echo "║                                                  ║"
echo "║  Configurações: edite o arquivo .env             ║"
echo "║  Comandos: veja COMMANDS.md                      ║"
echo "║                                                  ║"
echo "╚══════════════════════════════════════════════════╝"
echo ""
