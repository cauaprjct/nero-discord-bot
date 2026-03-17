@echo off
chcp 65001 >nul 2>&1
title Nero Discord Bot - Instalação

echo.
echo ╔══════════════════════════════════════════════════╗
echo ║     🤖 NERO DISCORD BOT — INSTALAÇÃO RÁPIDA     ║
echo ╚══════════════════════════════════════════════════╝
echo.

:: Check Node.js
where node >nul 2>&1
if %errorlevel% neq 0 (
    echo ❌ Node.js não encontrado!
    echo    Instale em: https://nodejs.org ^(versão 20+^)
    pause
    exit /b 1
)

for /f "tokens=1 delims=v." %%a in ('node -v') do set NODE_MAJOR=%%a
echo ✅ Node.js detectado

:: Install dependencies
echo.
echo 📦 Instalando dependências...
call npm install
echo ✅ Dependências instaladas

:: Create .env if not exists
if not exist .env (
    echo.
    echo 📝 Criando arquivo .env...
    echo.

    set /p DISCORD_TOKEN="🔑 Cole seu DISCORD_TOKEN: "
    set /p GEMINI_KEY="🧠 Cole seu GEMINI_API_KEY (Enter para pular): "
    set /p MP_TOKEN="💰 Cole seu MERCADOPAGO_ACCESS_TOKEN (Enter para pular): "
    set /p DB_URL="🗄️  Cole seu DATABASE_URL (Enter para Postgres local): "

    (
        echo # Nero Discord Bot - Configuração
        echo.
        echo # DISCORD
        echo DISCORD_TOKEN=%DISCORD_TOKEN%
        echo DISCORD_PREFIX=!
        echo.
        echo # BANCO DE DADOS
        if defined DB_URL (
            echo DATABASE_URL=%DB_URL%
            echo DATABASE_SSL=true
        ) else (
            echo DATABASE_HOST=localhost
            echo DATABASE_PORT=5432
            echo DATABASE_NAME=nero_bot
            echo DATABASE_USER=postgres
            echo DATABASE_PASSWORD=postgres
        )
        echo.
        echo # CACHE
        echo REDIS_ENABLED=false
        echo.
        echo # IA GEMINI
        echo GEMINI_API_KEY=%GEMINI_KEY%
        echo.
        echo # LOJA + PIX
        echo STORE_ENABLED=true
        echo MERCADOPAGO_ACCESS_TOKEN=%MP_TOKEN%
        echo WEBHOOK_PORT=3001
        echo AI_SALES_ASSISTANT=true
        echo.
        echo # WHITELIST ROBLOX
        echo ROBLOX_ENABLED=true
        echo ROBLOX_VERIFIED_ROLE_ID=
        echo.
        echo # GERAL
        echo NODE_ENV=production
        echo LOG_LEVEL=info
        echo JWT_SECRET=change-this-to-a-random-secret-%RANDOM%%RANDOM%%RANDOM%
    ) > .env

    echo ✅ Arquivo .env criado
) else (
    echo ℹ️  Arquivo .env já existe — mantido
)

:: Build
echo.
echo 🔨 Compilando TypeScript...
call npx tsc
echo ✅ Build concluído

:: Migrations
echo.
echo 🗄️  Executando migrações...
node dist/database/migrate.js 2>nul
if %errorlevel% equ 0 (
    echo ✅ Migrações executadas
) else (
    echo ⚠️  Migrações falharam — execute depois: npm run db:migrate
)

echo.
echo ╔══════════════════════════════════════════════════╗
echo ║          ✅ INSTALAÇÃO CONCLUÍDA!                ║
echo ╠══════════════════════════════════════════════════╣
echo ║  Para iniciar: npm start                         ║
echo ║  Configurações: edite o arquivo .env             ║
echo ║  Comandos: veja COMMANDS.md                      ║
echo ╚══════════════════════════════════════════════════╝
echo.
pause
