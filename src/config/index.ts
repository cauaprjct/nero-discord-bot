import dotenv from 'dotenv';

dotenv.config();

export interface Config {
  env: string;
  port: number;
  logLevel: string;
  database: {
    url?: string;
    host: string;
    port: number;
    name: string;
    user: string;
    password: string;
    ssl: boolean;
  };
  redis: {
    enabled: boolean;
    host: string;
    port: number;
    password?: string;
  };
  discord: {
    token: string;
    prefix: string;
  };
  gemini: {
    apiKey: string;
  };
  security: {
    jwtSecret: string;
  };
  license: {
    enabled: boolean;
    key: string;
    apiUrl: string;
  };
  store: {
    enabled: boolean;
    mpAccessToken: string;
    webhookBaseUrl: string;
    webhookPort: number;
    paymentExpirationMinutes: number;
    autoCloseTicketMinutes: number;
    aiSalesAssistantEnabled: boolean;
    saleTicketCategory: string;
    saleNotificationChannelId: string;
    storeCatalogChannelId: string;
    supportRoleIds: string[];
    currencySymbol: string;
    maxPendingSalesPerUser: number;
  };
  roblox: {
    enabled: boolean;
    verifiedRoleId: string;
    unverifiedRoleId: string;
    verificationChannelId: string;
    logChannelId: string;
    welcomeMessage: string;
    minRobloxAccountAgeDays: number;
    minDiscordAccountAgeDays: number;
    maxRobloxAccountsPerDiscord: number;
    maxDiscordAccountsPerRoblox: number;
    allowCrossServerVerification: boolean;
    blockBannedAccounts: boolean;
  };
}

const config: Config = {
  env: process.env.NODE_ENV || 'development',
  port: parseInt(process.env.PORT || '3000', 10),
  logLevel: process.env.LOG_LEVEL || 'info',
  database: {
    url: process.env.DATABASE_URL,
    host: process.env.DATABASE_HOST || 'localhost',
    port: parseInt(process.env.DATABASE_PORT || '5432', 10),
    name: process.env.DATABASE_NAME || 'nero_bot',
    user: process.env.DATABASE_USER || 'postgres',
    password: process.env.DATABASE_PASSWORD || 'postgres',
    ssl: process.env.DATABASE_SSL === 'true',
  },
  redis: {
    enabled: process.env.REDIS_ENABLED !== 'false',
    host: process.env.REDIS_HOST || 'localhost',
    port: parseInt(process.env.REDIS_PORT || '6379', 10),
    password: process.env.REDIS_PASSWORD,
  },
  discord: {
    token: process.env.DISCORD_TOKEN || '',
    prefix: process.env.DISCORD_PREFIX || '!',
  },
  gemini: {
    apiKey: process.env.GEMINI_API_KEY || '',
  },
  security: {
    jwtSecret: process.env.JWT_SECRET || (() => {
      if (process.env.NODE_ENV === 'production') {
        throw new Error('JWT_SECRET must be set in production environment');
      }
      return 'dev-only-secret-do-not-use-in-production';
    })(),
  },
  license: {
    enabled: process.env.LICENSE_VALIDATION_ENABLED !== 'false',
    key: process.env.LICENSE_KEY || '',
    apiUrl: process.env.LICENSE_API_URL || 'https://license-api.railway.app/api/validate',
  },
  store: {
    enabled: process.env.STORE_ENABLED !== 'false',
    mpAccessToken: process.env.MERCADOPAGO_ACCESS_TOKEN || '',
    webhookBaseUrl: process.env.WEBHOOK_BASE_URL || `http://localhost:${process.env.WEBHOOK_PORT || '3001'}`,
    webhookPort: parseInt(process.env.WEBHOOK_PORT || '3001', 10),
    paymentExpirationMinutes: parseInt(process.env.PAYMENT_EXPIRATION_MINUTES || '30', 10),
    autoCloseTicketMinutes: parseInt(process.env.AUTO_CLOSE_TICKET_MINUTES || '5', 10),
    aiSalesAssistantEnabled: process.env.AI_SALES_ASSISTANT !== 'false',
    saleTicketCategory: process.env.SALE_TICKET_CATEGORY || 'Vendas',
    saleNotificationChannelId: process.env.SALE_NOTIFICATION_CHANNEL_ID || '',
    storeCatalogChannelId: process.env.STORE_CATALOG_CHANNEL_ID || '',
    supportRoleIds: process.env.STORE_SUPPORT_ROLE_IDS
      ? process.env.STORE_SUPPORT_ROLE_IDS.split(',')
      : [],
    currencySymbol: process.env.CURRENCY_SYMBOL || 'R$',
    maxPendingSalesPerUser: parseInt(process.env.MAX_PENDING_SALES_PER_USER || '3', 10),
  },
  roblox: {
    enabled: process.env.ROBLOX_ENABLED !== 'false',
    verifiedRoleId: process.env.ROBLOX_VERIFIED_ROLE_ID || '',
    unverifiedRoleId: process.env.ROBLOX_UNVERIFIED_ROLE_ID || '',
    verificationChannelId: process.env.ROBLOX_VERIFICATION_CHANNEL_ID || '',
    logChannelId: process.env.ROBLOX_LOG_CHANNEL_ID || '',
    welcomeMessage: process.env.ROBLOX_WELCOME_MESSAGE || '',
    minRobloxAccountAgeDays: parseInt(process.env.ROBLOX_MIN_ACCOUNT_AGE_DAYS || '30', 10),
    minDiscordAccountAgeDays: parseInt(process.env.ROBLOX_MIN_DISCORD_AGE_DAYS || '7', 10),
    maxRobloxAccountsPerDiscord: parseInt(process.env.ROBLOX_MAX_ACCOUNTS_PER_DISCORD || '1', 10),
    maxDiscordAccountsPerRoblox: parseInt(process.env.ROBLOX_MAX_DISCORD_PER_ROBLOX || '1', 10),
    allowCrossServerVerification: process.env.ROBLOX_ALLOW_CROSS_SERVER !== 'false',
    blockBannedAccounts: process.env.ROBLOX_BLOCK_BANNED !== 'false',
  },
};

export default config;
