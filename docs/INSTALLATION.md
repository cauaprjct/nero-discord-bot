# Installation and Configuration Guide

## System Requirements

### Minimum Requirements

- **CPU**: 2 cores
- **RAM**: 4 GB
- **Storage**: 20 GB SSD
- **OS**: Linux (Ubuntu 20.04+), macOS, or Windows with WSL2

### Software Requirements

- **Node.js**: 20.x or higher
- **PostgreSQL**: 16.x or higher
- **Redis**: 7.x or higher
- **Docker**: 20.x or higher (optional, for containerized deployment)
- **Git**: For version control

## Installation Methods

### Method 1: Docker Compose (Recommended)

The easiest way to get started is using Docker Compose, which sets up all dependencies automatically.

#### Step 1: Clone the Repository

```bash
git clone https://github.com/your-org/nero-discord-bot.git
cd nero-discord-bot
```

#### Step 2: Configure Environment

```bash
cp .env.example .env
```

Edit `.env` and configure the following required variables:

```env
# Discord Configuration
DISCORD_CLIENT_ID=your_client_id
DISCORD_CLIENT_SECRET=your_client_secret

# Gemini AI Configuration
GEMINI_API_KEY=your_gemini_api_key

# Database Configuration (default for Docker)
DATABASE_HOST=postgres
DATABASE_PORT=5432
DATABASE_NAME=nero_bot
DATABASE_USER=postgres
DATABASE_PASSWORD=your_secure_password

# Redis Configuration (default for Docker)
REDIS_HOST=redis
REDIS_PORT=6379
REDIS_PASSWORD=your_redis_password

# Application Configuration
NODE_ENV=production
LOG_LEVEL=info
```


#### Step 3: Start Services

```bash
# Start all services (PostgreSQL, Redis, Bot, Dashboard)
docker-compose up -d

# Check service status
docker-compose ps

# View logs
docker-compose logs -f
```

#### Step 4: Run Database Migrations

```bash
# Run migrations
docker-compose exec bot npm run db:migrate

# Verify database setup
docker-compose exec postgres psql -U postgres -d nero_bot -c "\dt"
```

#### Step 5: Create Your First Tenant

```bash
# Access the bot container
docker-compose exec bot npm run create-tenant

# Follow the prompts to create a tenant
```

#### Step 6: Access the Dashboard

Open your browser and navigate to:
```
http://localhost:3000
```

Default credentials:
- Username: `admin`
- Password: `changeme` (change this immediately!)

### Method 2: Manual Installation

For production deployments or custom setups, you can install components manually.

#### Step 1: Install Dependencies

**Ubuntu/Debian:**
```bash
# Update package list
sudo apt update

# Install Node.js 20
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt install -y nodejs

# Install PostgreSQL 16
sudo sh -c 'echo "deb http://apt.postgresql.org/pub/repos/apt $(lsb_release -cs)-pgdg main" > /etc/apt/sources.list.d/pgdg.list'
wget --quiet -O - https://www.postgresql.org/media/keys/ACCC4CF8.asc | sudo apt-key add -
sudo apt update
sudo apt install -y postgresql-16

# Install Redis
sudo apt install -y redis-server

# Install build tools
sudo apt install -y build-essential
```

**macOS:**
```bash
# Install Homebrew if not already installed
/bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"

# Install dependencies
brew install node@20
brew install postgresql@16
brew install redis

# Start services
brew services start postgresql@16
brew services start redis
```

#### Step 2: Configure PostgreSQL

```bash
# Switch to postgres user
sudo -u postgres psql

# Create database and user
CREATE DATABASE nero_bot;
CREATE USER nero_bot_user WITH ENCRYPTED PASSWORD 'your_secure_password';
GRANT ALL PRIVILEGES ON DATABASE nero_bot TO nero_bot_user;

# Exit psql
\q
```

#### Step 3: Configure Redis

Edit Redis configuration:
```bash
sudo nano /etc/redis/redis.conf
```

Set a password:
```conf
requirepass your_redis_password
```

Restart Redis:
```bash
sudo systemctl restart redis
```

#### Step 4: Clone and Install Bot

```bash
# Clone repository
git clone https://github.com/your-org/nero-discord-bot.git
cd nero-discord-bot

# Install Node.js dependencies
npm install

# Build TypeScript
npm run build
```

#### Step 5: Configure Environment

```bash
cp .env.example .env
nano .env
```

Configure all required variables (see Docker method for reference).

#### Step 6: Run Migrations

```bash
npm run db:migrate
```

#### Step 7: Start the Bot

```bash
# Production mode
npm start

# Or use PM2 for process management
npm install -g pm2
pm2 start dist/index.js --name nero-bot
pm2 save
pm2 startup
```

## Discord Bot Setup

### Step 1: Create Discord Application

1. Go to [Discord Developer Portal](https://discord.com/developers/applications)
2. Click "New Application"
3. Enter application name (e.g., "Nero Bot")
4. Click "Create"

### Step 2: Create Bot User

1. Navigate to "Bot" section
2. Click "Add Bot"
3. Confirm by clicking "Yes, do it!"
4. Copy the bot token (you'll need this for configuration)

### Step 3: Configure Bot Permissions

Enable the following Privileged Gateway Intents:
- ✅ Presence Intent
- ✅ Server Members Intent
- ✅ Message Content Intent

### Step 4: Generate Invite Link

1. Navigate to "OAuth2" > "URL Generator"
2. Select scopes:
   - ✅ bot
   - ✅ applications.commands
3. Select bot permissions:
   - ✅ Administrator (or specific permissions as needed)
4. Copy the generated URL
5. Open URL in browser to invite bot to your server

## Gemini API Setup

### Step 1: Get API Key

1. Go to [Google AI Studio](https://makersuite.google.com/app/apikey)
2. Sign in with your Google account
3. Click "Create API Key"
4. Copy the API key

### Step 2: Configure API Key

Add to your `.env` file:
```env
GEMINI_API_KEY=your_api_key_here
```

### Step 3: Test API Connection

```bash
npm run test:gemini
```

## Configuration

### Environment Variables

#### Required Variables

```env
# Discord
DISCORD_CLIENT_ID=           # From Discord Developer Portal
DISCORD_CLIENT_SECRET=       # From Discord Developer Portal

# Gemini AI
GEMINI_API_KEY=             # From Google AI Studio

# Database
DATABASE_HOST=              # PostgreSQL host
DATABASE_PORT=5432          # PostgreSQL port
DATABASE_NAME=nero_bot      # Database name
DATABASE_USER=              # Database user
DATABASE_PASSWORD=          # Database password

# Redis
REDIS_HOST=                 # Redis host
REDIS_PORT=6379            # Redis port
REDIS_PASSWORD=            # Redis password (optional)
```

#### Optional Variables

```env
# Application
NODE_ENV=production         # Environment (development, production)
LOG_LEVEL=info             # Log level (error, warn, info, debug)
PORT=3000                  # Dashboard port

# Rate Limiting
RATE_LIMIT_WINDOW=60       # Rate limit window in seconds
RATE_LIMIT_MAX=100         # Max requests per window

# AI Configuration
AI_MAX_CONTEXT_MESSAGES=20 # Max messages in conversation context
AI_TEMPERATURE=0.7         # AI response temperature (0-1)
AI_MAX_TOKENS=1000         # Max tokens per response

# Monitoring
PROMETHEUS_PORT=9090       # Prometheus metrics port
ELASTICSEARCH_URL=         # Elasticsearch URL (optional)
```

### Tenant Configuration

Create a tenant configuration file:

```bash
npm run create-tenant -- --config tenant-config.json
```

Example `tenant-config.json`:
```json
{
  "name": "My Discord Server",
  "discordToken": "YOUR_BOT_TOKEN",
  "commandPrefix": "!",
  "modules": {
    "ai": {
      "enabled": true,
      "personality": "friendly and helpful"
    },
    "moderation": {
      "enabled": true,
      "sensitivity": "medium",
      "autoActions": {
        "spam": "delete",
        "toxicity": "warn",
        "nsfw": "ban"
      }
    },
    "tickets": {
      "enabled": true,
      "categories": ["support", "report", "feedback"]
    }
  }
}
```

## Verification

### Health Check

```bash
# Check bot health
curl http://localhost:3000/health

# Expected response:
{
  "status": "healthy",
  "components": {
    "database": "up",
    "redis": "up",
    "discord": "up"
  }
}
```

### Test Commands

In your Discord server, try:
```
!ping
!help
!info
```

## Troubleshooting

### Bot Not Responding

1. Check bot is online in Discord
2. Verify bot has correct permissions
3. Check logs: `docker-compose logs bot` or `pm2 logs nero-bot`
4. Verify command prefix matches configuration

### Database Connection Errors

1. Verify PostgreSQL is running: `sudo systemctl status postgresql`
2. Check connection settings in `.env`
3. Test connection: `psql -h localhost -U nero_bot_user -d nero_bot`
4. Check firewall rules

### Redis Connection Errors

1. Verify Redis is running: `sudo systemctl status redis`
2. Check connection settings in `.env`
3. Test connection: `redis-cli -h localhost -p 6379 -a your_password ping`

### Permission Errors

1. Verify bot has required Discord permissions
2. Check role hierarchy (bot role must be above managed roles)
3. Verify channel permissions

## Next Steps

- [User Commands Guide](COMMANDS.md) - Learn available commands
- [Admin Guide](ADMIN.md) - Configure and manage your bot
- [Plugin Development](PLUGINS.md) - Create custom plugins
- [Deployment Guide](DEPLOYMENT.md) - Deploy to production

## Support

- Documentation: https://docs.nero-bot.com
- GitHub Issues: https://github.com/nero-bot/issues
- Discord Community: https://discord.gg/nero-bot
