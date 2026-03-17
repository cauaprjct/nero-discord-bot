import { Client, GatewayIntentBits, Message, Events, Interaction } from 'discord.js';
import logger from './utils/logger';
import config from './config';
import db from './database/client';
import cache from './database/redis';
import { CommandHandler } from './commands/CommandHandler';
import { registerAllCommands } from './commands/register';

// License module imports
import { LicenseManager } from './license';

// Store module imports
import {
  ProductService,
  StockService,
  PaymentService,
  DeliveryService,
  SaleService,
  AISalesService,
  WebhookServer,
  StoreConfig,
} from './store';
import { registerStoreCommands } from './store/register';

// Roblox module imports
import {
  RobloxApiService,
  AntiAltService,
  WhitelistService,
  WhitelistConfig,
} from './roblox';
import { registerRobloxCommands } from './roblox/register';

// Broadcast module imports
import { TemplateEngine, BroadcastService } from './broadcast';
import { registerBroadcastCommands } from './broadcast/register';

// Orgs module imports
import { OrgService } from './orgs';
import { registerOrgCommands } from './orgs/register';

let client: Client | null = null;
let commandHandler: CommandHandler | null = null;
let licenseManager: LicenseManager | null = null;
let saleService: SaleService | null = null;
let aiSalesService: AISalesService | null = null;
let webhookServer: WebhookServer | null = null;
let whitelistService: WhitelistService | null = null;
let broadcastService: BroadcastService | null = null;
let orgService: OrgService | null = null;

const TENANT_ID = 'default';

async function bootstrap(): Promise<void> {
  try {
    logger.info('Starting Nero Discord Bot...', { env: config.env });

    // Validate Discord token
    if (!config.discord.token) {
      throw new Error('DISCORD_TOKEN is required. Set it in your .env file.');
    }

    // Connect to cache (Redis or in-memory fallback)
    await cache.connect();
    const cacheType = config.redis.enabled ? 'Redis' : 'In-memory cache';
    logger.info(`${cacheType} connected`);

    // ── Validate License ───────────────────────────────────────────────────
    if (config.license.enabled) {
      if (!config.license.key) {
        throw new Error(
          'LICENSE_KEY is required when LICENSE_VALIDATION_ENABLED=true.\n' +
            'Please set your license key in the .env file.\n' +
            'Format: LICENSE_KEY=XXXX-XXXX-XXXX-XXXX\n\n' +
            'To obtain a license, visit: https://seu-site.com/comprar\n' +
            'For development, you can set LICENSE_VALIDATION_ENABLED=false'
        );
      }

      try {
        licenseManager = new LicenseManager(config.license.apiUrl);
        await licenseManager.initialize(config.license.key);

        const status = licenseManager.getStatusInfo();
        if (status.offlineMode) {
          logger.warn('⚠️  Running in OFFLINE MODE - license validation will be attempted on next startup');
        } else {
          logger.info('✓ License validated successfully');
        }
      } catch (error) {
        logger.error('❌ License validation failed', { error: (error as Error).message });
        logger.error('\n' + '='.repeat(70));
        logger.error('LICENSE VALIDATION FAILED');
        logger.error('='.repeat(70));
        logger.error((error as Error).message);
        logger.error('='.repeat(70) + '\n');
        process.exit(1);
      }
    } else {
      logger.warn('⚠️  License validation is DISABLED - only use this in development!');
    }

    // Check database connection (optional — bot works without DB for basic commands)
    let dbConnected = false;
    try {
      dbConnected = await db.healthCheck();
      if (dbConnected) {
        logger.info('Database connected');
      }
    } catch {
      logger.warn('Database not available — running without persistence');
    }

    // Initialize command handler
    commandHandler = new CommandHandler();
    commandHandler.initialize(TENANT_ID, config.discord.prefix);

    // Register all commands
    registerAllCommands(commandHandler, TENANT_ID);

    // ── Initialize Store Module ────────────────────────────────────────────
    if (config.store.enabled && dbConnected) {
      try {
        const productService = new ProductService();
        const stockService = new StockService();
        const paymentService = new PaymentService();
        const deliveryService = new DeliveryService(stockService);
        saleService = new SaleService(productService, stockService, paymentService, deliveryService);
        aiSalesService = new AISalesService(saleService, productService);

        // Register store commands
        registerStoreCommands(
          commandHandler, TENANT_ID,
          productService, stockService, saleService
        );

        // AI Sales Assistant config
        aiSalesService.setEnabled(TENANT_ID, config.store.aiSalesAssistantEnabled);

        // Start webhook server for Mercado Pago callbacks
        if (config.store.mpAccessToken) {
          webhookServer = new WebhookServer(
            TENANT_ID, config.store.webhookPort, saleService, paymentService
          );
          await webhookServer.start();
        } else {
          logger.warn('MERCADOPAGO_ACCESS_TOKEN not set — store payments disabled');
        }

        // Client registration happens after login (see ClientReady event)
        logger.info('Store module initialized', {
          commands: 6,
          webhookPort: config.store.webhookPort,
          aiAssistant: config.store.aiSalesAssistantEnabled,
        });
      } catch (storeError) {
        logger.warn('Store module failed to initialize — running without store', { error: storeError });
      }
    } else if (!config.store.enabled) {
      logger.info('Store module disabled (STORE_ENABLED=false)');
    } else {
      logger.warn('Store module requires database — skipping store initialization');
    }

    // ── Initialize Roblox Module ───────────────────────────────────────────
    if (config.roblox.enabled && dbConnected) {
      try {
        const robloxApi = new RobloxApiService();
        const antiAlt = new AntiAltService(robloxApi);
        whitelistService = new WhitelistService(robloxApi, antiAlt);

        registerRobloxCommands(commandHandler, TENANT_ID, whitelistService);

        logger.info('Roblox module initialized', {
          commands: 4,
          minAccountAge: config.roblox.minRobloxAccountAgeDays,
        });
      } catch (robloxError) {
        logger.warn('Roblox module failed to initialize', { error: robloxError });
      }
    } else if (!config.roblox.enabled) {
      logger.info('Roblox module disabled (ROBLOX_ENABLED=false)');
    } else {
      logger.warn('Roblox module requires database — skipping');
    }

    // ── Initialize Broadcast Module ──────────────────────────────────────────
    if (dbConnected) {
      try {
        const templateEngine = new TemplateEngine();
        broadcastService = new BroadcastService(templateEngine);

        // Inject product service for product rotation broadcasts
        if (config.store.enabled) {
          broadcastService.setProductServiceGetter(() => {
            const ps = new ProductService();
            return { listActiveProducts: (tid: string) => ps.listActiveProducts(tid) };
          });
        }

        registerBroadcastCommands(commandHandler, TENANT_ID, broadcastService, templateEngine);

        // Seed built-in templates
        await templateEngine.seedBuiltInTemplates(TENANT_ID);

        logger.info('Broadcast module initialized', { commands: 5 });
      } catch (broadcastError) {
        logger.warn('Broadcast module failed to initialize', { error: broadcastError });
      }
    }

    // ── Initialize Orgs Module ───────────────────────────────────────────────
    if (dbConnected) {
      try {
        orgService = new OrgService();
        registerOrgCommands(commandHandler, TENANT_ID, orgService);
        logger.info('Orgs module initialized', { commands: 1 });
      } catch (orgError) {
        logger.warn('Orgs module failed to initialize', { error: orgError });
      }
    }

    // Create Discord client
    client = new Client({
      intents: [
        GatewayIntentBits.Guilds,
        GatewayIntentBits.GuildMessages,
        GatewayIntentBits.GuildMembers,
        GatewayIntentBits.MessageContent,
        GatewayIntentBits.DirectMessages,
        GatewayIntentBits.GuildMessageReactions,
        GatewayIntentBits.GuildVoiceStates,
      ],
    });

    // Handle ready event
    client.once(Events.ClientReady, async (c) => {
      logger.info(`Bot online as ${c.user.tag}`, {
        guilds: c.guilds.cache.size,
        users: c.guilds.cache.reduce((acc, g) => acc + g.memberCount, 0),
      });
      c.user.setActivity(`${config.discord.prefix}help | Nero Bot`);

      // ── Validate License for Guild ────────────────────────────────────────
      if (licenseManager && config.license.enabled) {
        try {
          const primaryGuild = c.guilds.cache.first();
          if (!primaryGuild) {
            logger.error('No guilds found - bot must be in at least one server');
            await shutdown();
            return;
          }

          await licenseManager.validateForGuild(primaryGuild.id);
          
          const status = licenseManager.getStatusInfo();
          if (status.offlineMode) {
            logger.warn(`⚠️  License validated from cache (offline mode) for guild: ${primaryGuild.name}`);
          } else {
            logger.info(`✓ License validated and bound to guild: ${primaryGuild.name} (${primaryGuild.id})`);
          }
        } catch (error) {
          logger.error('❌ License validation failed for guild', { error: (error as Error).message });
          logger.error('\n' + '='.repeat(70));
          logger.error('LICENSE VALIDATION FAILED');
          logger.error('='.repeat(70));
          logger.error((error as Error).message);
          logger.error('='.repeat(70) + '\n');
          logger.error('Bot will shut down in 5 seconds...');
          setTimeout(() => void shutdown(), 5000);
          return;
        }
      }

      // Register store services with the Discord client (needs to happen after login)
      if (saleService && config.store.enabled) {
        const storeConfig: StoreConfig = {
          mpAccessToken: config.store.mpAccessToken,
          webhookBaseUrl: config.store.webhookBaseUrl,
          webhookPort: config.store.webhookPort,
          paymentExpirationMinutes: config.store.paymentExpirationMinutes,
          autoCloseTicketMinutes: config.store.autoCloseTicketMinutes,
          aiSalesAssistantEnabled: config.store.aiSalesAssistantEnabled,
          saleTicketCategory: config.store.saleTicketCategory,
          saleNotificationChannelId: config.store.saleNotificationChannelId,
          storeCatalogChannelId: config.store.storeCatalogChannelId,
          supportRoleIds: config.store.supportRoleIds,
          currencySymbol: config.store.currencySymbol,
          maxPendingSalesPerUser: config.store.maxPendingSalesPerUser,
        };
        saleService.registerClient(TENANT_ID, c, storeConfig);
        logger.debug('Store module registered with Discord client');
      }

      // Register Roblox whitelist with Discord client
      if (whitelistService && config.roblox.enabled) {
        const wlConfig: WhitelistConfig = {
          verifiedRoleId: config.roblox.verifiedRoleId,
          unverifiedRoleId: config.roblox.unverifiedRoleId || undefined,
          verificationChannelId: config.roblox.verificationChannelId || undefined,
          logChannelId: config.roblox.logChannelId || undefined,
          welcomeMessage: config.roblox.welcomeMessage || undefined,
          antiAlt: {
            minRobloxAccountAgeDays: config.roblox.minRobloxAccountAgeDays,
            minDiscordAccountAgeDays: config.roblox.minDiscordAccountAgeDays,
            maxRobloxAccountsPerDiscord: config.roblox.maxRobloxAccountsPerDiscord,
            maxDiscordAccountsPerRoblox: config.roblox.maxDiscordAccountsPerRoblox,
            allowCrossServerVerification: config.roblox.allowCrossServerVerification,
            blockBannedAccounts: config.roblox.blockBannedAccounts,
          },
        };
        whitelistService.registerClient(TENANT_ID, c, wlConfig);
        logger.debug('Roblox module registered with Discord client');
      }

      // Register org service with Discord client
      if (orgService) {
        orgService.registerClient(TENANT_ID, c, {
          enabled: true,
          maxOrgsPerServer: 20,
          maxMembersPerOrg: 50,
          createPrivateChannels: true,
          orgCategoryName: 'Organizações',
        });
        logger.debug('Orgs module registered with Discord client');
      }

      // Register broadcast service with Discord client and start active broadcasts
      if (broadcastService) {
        broadcastService.registerClient(TENANT_ID, c);
        broadcastService.startAll(TENANT_ID).then((count) => {
          if (count > 0) logger.debug(`Started ${count} active broadcasts`);
        }).catch((err) => {
          logger.warn('Failed to start broadcasts on boot', { error: err });
        });
      }
    });

    // Handle messages → route to command handler + AI sales assistant
    client.on(Events.MessageCreate, async (message: Message) => {
      if (message.author.bot) return;
      if (!commandHandler) return;

      // Try AI sales assistant for messages in sale ticket channels
      if (aiSalesService && config.store.enabled) {
        try {
          await aiSalesService.handleTicketMessage(TENANT_ID, message);
        } catch (err) {
          logger.debug('AI sales handler error', { error: err });
        }
      }

      const parsed = commandHandler.parseMessage(TENANT_ID, message);
      if (!parsed) return;

      const { command, args } = parsed;
      const result = await commandHandler.executeCommand(TENANT_ID, message, command, args);

      try {
        if (result.response) {
          // Split long messages (Discord 2000 char limit)
          const chunks = splitMessage(result.response, 1900);
          for (const chunk of chunks) {
            await message.reply(chunk);
          }
        } else if (result.error) {
          await message.reply(`❌ ${result.error}`);
        }
      } catch (err) {
        logger.error('Failed to send response', { error: err });
      }
    });

    // Handle button interactions (buy, cancel sale)
    client.on(Events.InteractionCreate, async (interaction: Interaction) => {
      if (!interaction.isButton()) return;

      const customId = interaction.customId;

      try {
        // Buy product button from !loja
        if (customId.startsWith('buy_product:') && saleService) {
          const productId = customId.split(':')[1];
          await interaction.deferReply({ ephemeral: true });

          try {
            const productService = new ProductService();
            const product = await productService.getProduct(TENANT_ID, productId);
            if (!product) {
              await interaction.editReply('❌ Produto não encontrado.');
              return;
            }

            const sale = await saleService.createSale(TENANT_ID, {
              productId,
              userId: interaction.user.id,
              userTag: interaction.user.tag,
              guildId: interaction.guildId || '',
            });

            await interaction.editReply(
              `✅ Compra iniciada! Acesse o ticket ${sale.ticketChannelId ? `<#${sale.ticketChannelId}>` : ''} para pagar via Pix.`
            );
          } catch (err) {
            const errorMsg = err instanceof Error ? err.message : 'Erro ao processar compra';
            await interaction.editReply(`❌ ${errorMsg}`);
          }
        }

        // Cancel sale button from sale ticket
        if (customId.startsWith('cancel_sale:') && saleService) {
          const saleId = customId.split(':')[1];
          await interaction.deferReply();

          try {
            await saleService.cancelSale(TENANT_ID, saleId, 'Cancelado pelo comprador');
            await interaction.editReply('✅ Compra cancelada. O estoque foi devolvido.');
          } catch (err) {
            const errorMsg = err instanceof Error ? err.message : 'Erro ao cancelar';
            await interaction.editReply(`❌ ${errorMsg}`);
          }
        }
        // Roblox verify button from verification panel
        if (customId === 'roblox_verify_start' && whitelistService) {
          await interaction.reply({
            content: '🎮 **Verificação Roblox**\n\nDigite seu nome de usuário do Roblox usando o comando:\n`!connect <seu_nome_no_roblox>`\n\nExemplo: `!connect SteveBuildsMC`',
            ephemeral: true,
          });
        }

        // Roblox check status button
        if (customId === 'roblox_check_status' && whitelistService) {
          await interaction.deferReply({ ephemeral: true });
          try {
            const verification = await whitelistService.getVerificationByDiscord(
              TENANT_ID, interaction.user.id
            );
            if (verification) {
              await interaction.editReply(
                `✅ Você está verificado como **${verification.robloxUsername}** (ID: ${verification.robloxUserId})`
              );
            } else {
              await interaction.editReply(
                '❌ Você ainda não está verificado. Use `!connect <username>` para verificar.'
              );
            }
          } catch {
            await interaction.editReply('❌ Erro ao verificar status.');
          }
        }
      } catch (err) {
        logger.error('Button interaction error', { customId, error: err });
      }
    });

    // Handle errors
    client.on(Events.Error, (error) => {
      logger.error('Discord client error', { error });
    });

    // Login to Discord
    await client.login(config.discord.token);

    logger.info('Nero Discord Bot started successfully', {
      prefix: config.discord.prefix,
      commands: commandHandler.getCommandHelp(TENANT_ID).split('\n').length,
    });
  } catch (error) {
    logger.error('Failed to start bot', { error });
    process.exit(1);
  }
}

async function shutdown(): Promise<void> {
  logger.info('Shutting down Nero Discord Bot...');
  try {
    // Shutdown store services
    if (saleService) {
      await saleService.shutdown();
    }
    if (aiSalesService) {
      aiSalesService.shutdown();
    }
    if (webhookServer) {
      await webhookServer.stop();
    }
    if (broadcastService) {
      broadcastService.stopAll();
    }

    if (client) {
      client.destroy();
    }
    await cache.close();
    try { await db.close(); } catch { /* db may not be connected */ }
    logger.info('Shutdown complete');
    process.exit(0);
  } catch (error) {
    logger.error('Error during shutdown', { error });
    process.exit(1);
  }
}

function splitMessage(text: string, maxLength: number): string[] {
  if (text.length <= maxLength) return [text];
  const chunks: string[] = [];
  let remaining = text;
  while (remaining.length > 0) {
    let splitAt = remaining.lastIndexOf('\n', maxLength);
    if (splitAt <= 0) splitAt = maxLength;
    chunks.push(remaining.slice(0, splitAt));
    remaining = remaining.slice(splitAt).trimStart();
  }
  return chunks;
}

// Handle shutdown signals
process.on('SIGTERM', () => void shutdown());
process.on('SIGINT', () => void shutdown());

// Start the application
void bootstrap();

// Export license manager for commands
export function getLicenseManager() {
  return licenseManager;
}
