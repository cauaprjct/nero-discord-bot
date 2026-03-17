import { GuildMember, TextChannel, EmbedBuilder } from 'discord.js';
import { TenantId } from '../types';
import { BaseModule } from '../core/BaseModule';
import { ModuleContext } from '../core/interfaces/IModule';
import { IWelcomeModule, WelcomeTemplate, WelcomeConfig } from './interfaces/IWelcomeModule';
import { IAIService } from '../ai/interfaces/IAIService';
import logger from '../utils/logger';

/**
 * Welcome Module
 * Generates personalized welcome messages for new members using AI
 */
export class WelcomeModule extends BaseModule implements IWelcomeModule {
  readonly id = 'welcome';
  readonly name = 'Welcome Module';
  readonly version = '1.0.0';

  private configs: Map<TenantId, WelcomeConfig> = new Map();
  private aiService: IAIService;

  constructor(aiService: IAIService) {
    super();
    this.aiService = aiService;
  }

  protected initialize(context: ModuleContext): Promise<void> {
    // Initialize default configuration for tenant
    const defaultConfig: WelcomeConfig = {
      enabled: true,
      template: {
        baseTemplate:
          'Welcome {username} to {serverName}! We are glad to have you here. {rules} {serverInfo}',
        includeRules: true,
        includeServerInfo: true,
        analyzeProfile: false,
        deliveryMethod: 'channel',
      },
    };

    this.configs.set(context.tenantId, defaultConfig);

    logger.info('Welcome module initialized', {
      tenantId: context.tenantId,
      moduleId: this.id,
    });

    return Promise.resolve();
  }

  protected cleanup(context: ModuleContext): Promise<void> {
    this.configs.delete(context.tenantId);

    logger.info('Welcome module cleaned up', {
      tenantId: context.tenantId,
      moduleId: this.id,
    });

    return Promise.resolve();
  }

  /**
   * Generate personalized welcome message using AI
   */
  async generateWelcomeMessage(tenantId: TenantId, member: GuildMember): Promise<string> {
    const config = this.configs.get(tenantId);
    if (!config) {
      throw new Error(`Welcome module not initialized for tenant ${tenantId}`);
    }

    try {
      // Build context for AI
      const context = await this.buildWelcomeContext(tenantId, member, config.template);

      // Generate personalized message using AI
      const prompt = this.buildAIPrompt(member, config.template, context);

      const aiResponse = await this.aiService.processText(tenantId, prompt);

      logger.info('Welcome message generated', {
        tenantId,
        userId: member.id,
        username: member.user.username,
      });

      return aiResponse.text;
    } catch (error) {
      logger.error('Failed to generate welcome message', {
        tenantId,
        userId: member.id,
        error,
      });

      // Fallback to template-based message
      return this.generateFallbackMessage(member, config.template);
    }
  }

  /**
   * Set welcome template for a tenant
   */
  setTemplate(tenantId: TenantId, template: WelcomeTemplate): Promise<void> {
    const config = this.configs.get(tenantId);
    if (!config) {
      throw new Error(`Welcome module not initialized for tenant ${tenantId}`);
    }

    config.template = template;
    this.configs.set(tenantId, config);

    logger.info('Welcome template updated', {
      tenantId,
      template,
    });

    return Promise.resolve();
  }

  /**
   * Set welcome channel for a tenant
   */
  setChannel(tenantId: TenantId, channelId: string): Promise<void> {
    const config = this.configs.get(tenantId);
    if (!config) {
      throw new Error(`Welcome module not initialized for tenant ${tenantId}`);
    }

    config.channelId = channelId;
    this.configs.set(tenantId, config);

    logger.info('Welcome channel updated', {
      tenantId,
      channelId,
    });

    return Promise.resolve();
  }

  /**
   * Send welcome message to new member
   */
  async sendWelcome(tenantId: TenantId, member: GuildMember, message: string): Promise<void> {
    const config = this.configs.get(tenantId);
    if (!config) {
      throw new Error(`Welcome module not initialized for tenant ${tenantId}`);
    }

    const deliveryMethod = config.template.deliveryMethod;

    try {
      // Create embed for better presentation
      const embed = new EmbedBuilder()
        .setColor(0x00ff00)
        .setTitle(`Welcome to ${member.guild.name}!`)
        .setDescription(message)
        .setThumbnail(member.user.displayAvatarURL())
        .setTimestamp()
        .setFooter({ text: `Member #${member.guild.memberCount}` });

      // Send to channel
      if (deliveryMethod === 'channel' || deliveryMethod === 'both') {
        if (config.channelId) {
          const channel = member.guild.channels.cache.get(config.channelId) as TextChannel;
          if (channel && channel.isTextBased()) {
            await channel.send({ embeds: [embed] });
            logger.info('Welcome message sent to channel', {
              tenantId,
              userId: member.id,
              channelId: config.channelId,
            });
          }
        }
      }

      // Send to DM
      if (deliveryMethod === 'dm' || deliveryMethod === 'both') {
        try {
          await member.send({ embeds: [embed] });
          logger.info('Welcome message sent to DM', {
            tenantId,
            userId: member.id,
          });
        } catch (error) {
          logger.warn('Failed to send welcome DM (user may have DMs disabled)', {
            tenantId,
            userId: member.id,
            error,
          });
        }
      }
    } catch (error) {
      logger.error('Failed to send welcome message', {
        tenantId,
        userId: member.id,
        error,
      });
      throw error;
    }
  }

  /**
   * Handle member join event
   */
  async handleMemberJoin(tenantId: TenantId, member: GuildMember): Promise<void> {
    const config = this.configs.get(tenantId);
    if (!config || !config.enabled) {
      return;
    }

    try {
      const message = await this.generateWelcomeMessage(tenantId, member);
      await this.sendWelcome(tenantId, member, message);

      logger.info('Member join handled successfully', {
        tenantId,
        userId: member.id,
        username: member.user.username,
      });
    } catch (error) {
      logger.error('Failed to handle member join', {
        tenantId,
        userId: member.id,
        error,
      });
      // Don't throw - welcome failures shouldn't break the bot
    }
  }

  /**
   * Build context for AI message generation
   */
  private buildWelcomeContext(
    _tenantId: TenantId,
    member: GuildMember,
    template: WelcomeTemplate
  ): Promise<string> {
    const parts: string[] = [];

    // Server information
    if (template.includeServerInfo) {
      parts.push(`Server: ${member.guild.name}`);
      parts.push(`Member count: ${member.guild.memberCount}`);
      if (member.guild.description) {
        parts.push(`Description: ${member.guild.description}`);
      }
    }

    // Server rules
    if (template.includeRules && member.guild.rulesChannel) {
      parts.push(`Rules channel: <#${member.guild.rulesChannelId}>`);
    }

    // User profile analysis
    if (template.analyzeProfile) {
      const profileInfo = this.analyzeUserProfile(member);
      if (profileInfo) {
        parts.push(profileInfo);
      }
    }

    return Promise.resolve(parts.join('\n'));
  }

  /**
   * Build AI prompt for welcome message generation
   */
  private buildAIPrompt(member: GuildMember, template: WelcomeTemplate, context: string): string {
    return `Generate a warm and personalized welcome message for a new Discord server member.

Base template: ${template.baseTemplate}

New member information:
- Username: ${member.user.username}
- Display name: ${member.displayName}
- Account created: ${member.user.createdAt.toLocaleDateString()}

Server context:
${context}

Instructions:
- Use the base template as inspiration but make it natural and personalized
- Keep the message friendly and welcoming
- Include relevant server information from the context
- Keep it concise (2-3 sentences)
- Don't use excessive emojis
- Make the new member feel valued and excited to join

Generate the welcome message:`;
  }

  /**
   * Analyze user profile for personalization
   */
  private analyzeUserProfile(member: GuildMember): string | null {
    const parts: string[] = [];

    // Account age
    const accountAge = Date.now() - member.user.createdAt.getTime();
    const daysOld = Math.floor(accountAge / (1000 * 60 * 60 * 24));

    if (daysOld < 7) {
      parts.push('New Discord user (account less than a week old)');
    } else if (daysOld < 30) {
      parts.push('Relatively new Discord user');
    }

    // Avatar
    if (member.user.avatar) {
      parts.push('Has custom avatar');
    } else {
      parts.push('Using default avatar');
    }

    return parts.length > 0 ? parts.join(', ') : null;
  }

  /**
   * Generate fallback message when AI fails
   */
  private generateFallbackMessage(member: GuildMember, template: WelcomeTemplate): string {
    let message = template.baseTemplate;

    // Replace placeholders
    message = message.replace('{username}', member.user.username);
    message = message.replace('{serverName}', member.guild.name);

    // Add rules reference
    if (template.includeRules && member.guild.rulesChannelId) {
      message = message.replace(
        '{rules}',
        `Please check out our rules in <#${member.guild.rulesChannelId}>.`
      );
    } else {
      message = message.replace('{rules}', '');
    }

    // Add server info
    if (template.includeServerInfo) {
      message = message.replace('{serverInfo}', `We now have ${member.guild.memberCount} members!`);
    } else {
      message = message.replace('{serverInfo}', '');
    }

    return message.trim();
  }
}
