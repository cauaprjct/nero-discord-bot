import {
  Client,
  GuildMember,
  TextChannel,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
} from 'discord.js';
import db from '../database/client';
import logger from '../utils/logger';
import { TenantId } from '../types';
import {
  RobloxVerification,
  VerificationStatus,
  VerificationResult,
  WhitelistConfig,
  RobloxUser,
} from './types';
import { RobloxApiService } from './roblox-api.service';
import { AntiAltService } from './anti-alt.service';

/**
 * Whitelist Service
 *
 * Manages the full Roblox verification flow:
 * 1. User provides Roblox username
 * 2. Validate user exists on Roblox
 * 3. Run anti-alt checks
 * 4. Create verification record
 * 5. Assign "Verified" role + remove "Unverified" role
 * 6. Send confirmation DM + log to channel
 */
export class WhitelistService {
  private clients: Map<TenantId, Client> = new Map();
  private configs: Map<TenantId, WhitelistConfig> = new Map();

  constructor(
    private robloxApi: RobloxApiService,
    private antiAlt: AntiAltService
  ) {}

  // ─── Configuration ─────────────────────────────────────────────────────────

  registerClient(tenantId: TenantId, client: Client, config: WhitelistConfig): void {
    this.clients.set(tenantId, client);
    this.configs.set(tenantId, config);
    this.antiAlt.setConfig(tenantId, config.antiAlt);
  }

  getConfig(tenantId: TenantId): WhitelistConfig | undefined {
    return this.configs.get(tenantId);
  }

  // ─── Verify User ───────────────────────────────────────────────────────────

  /**
   * Full verification flow for a user.
   */
  async verifyUser(
    tenantId: TenantId,
    member: GuildMember,
    robloxUsername: string
  ): Promise<VerificationResult> {
    const config = this.configs.get(tenantId);
    if (!config) {
      return { success: false, error: 'Whitelist não configurada neste servidor.' };
    }

    // 1. Check if user is already verified
    const existing = await this.getVerificationByDiscord(tenantId, member.id);
    if (existing && existing.status === VerificationStatus.VERIFIED) {
      return {
        success: false,
        error: `Você já está verificado como **${existing.robloxUsername}**. Use \`!unwl\` para desvincular primeiro.`,
      };
    }

    // 2. Search Roblox user
    const robloxUser = await this.robloxApi.searchUser(robloxUsername);
    if (!robloxUser) {
      return {
        success: false,
        error: `Usuário Roblox "${robloxUsername}" não encontrado. Verifique o nome e tente novamente.`,
      };
    }

    // 3. Run anti-alt checks
    const flags = await this.antiAlt.runChecks(tenantId, member, robloxUser);
    const blocking = this.antiAlt.hasBlockingFlags(flags);

    if (blocking) {
      const blockMessages = flags
        .filter((f) => f.severity === 'block')
        .map((f) => `❌ ${f.message}`)
        .join('\n');

      // Log the blocked attempt
      await this.logVerificationAttempt(tenantId, member, robloxUser, false, blockMessages);

      return {
        success: false,
        error: `Verificação bloqueada:\n${blockMessages}`,
        antiAltFlags: flags,
      };
    }

    // 4. Create or update verification record
    const accountAge = this.robloxApi.calculateAccountAgeDays(robloxUser.created);
    const verification = await this.upsertVerification(tenantId, member, robloxUser, accountAge);

    // 5. Assign roles
    await this.assignRoles(member, config);

    // 6. Send confirmation + log
    await this.sendVerificationConfirmation(tenantId, member, robloxUser, verification);
    await this.logVerificationAttempt(tenantId, member, robloxUser, true);

    logger.info('User verified', {
      tenantId,
      discordUserId: member.id,
      robloxUserId: robloxUser.id,
      robloxUsername: robloxUser.name,
    });

    return {
      success: true,
      verification,
      antiAltFlags: flags.length > 0 ? flags : undefined,
    };
  }

  // ─── Unverify User ─────────────────────────────────────────────────────────

  async unverifyUser(tenantId: TenantId, member: GuildMember): Promise<boolean> {
    const config = this.configs.get(tenantId);
    const existing = await this.getVerificationByDiscord(tenantId, member.id);

    if (!existing || existing.status !== VerificationStatus.VERIFIED) {
      return false;
    }

    // Revoke verification
    await db.query(
      `UPDATE roblox_verifications SET status = $1 WHERE tenant_id = $2 AND discord_user_id = $3`,
      [VerificationStatus.REVOKED, tenantId, member.id]
    );

    // Remove verified role, add unverified role
    if (config) {
      try {
        if (config.verifiedRoleId) {
          await member.roles.remove(config.verifiedRoleId).catch(() => {});
        }
        if (config.unverifiedRoleId) {
          await member.roles.add(config.unverifiedRoleId).catch(() => {});
        }
      } catch (error) {
        logger.warn('Failed to update roles on unverify', { error });
      }
    }

    logger.info('User unverified', {
      tenantId,
      discordUserId: member.id,
      robloxUsername: existing.robloxUsername,
    });

    return true;
  }

  // ─── Admin: Force Whitelist ─────────────────────────────────────────────────

  async forceWhitelist(
    tenantId: TenantId,
    member: GuildMember,
    robloxUsername: string
  ): Promise<VerificationResult> {
    const config = this.configs.get(tenantId);
    if (!config) {
      return { success: false, error: 'Whitelist não configurada.' };
    }

    const robloxUser = await this.robloxApi.searchUser(robloxUsername);
    if (!robloxUser) {
      return { success: false, error: `Usuário Roblox "${robloxUsername}" não encontrado.` };
    }

    const accountAge = this.robloxApi.calculateAccountAgeDays(robloxUser.created);
    const verification = await this.upsertVerification(tenantId, member, robloxUser, accountAge);
    await this.assignRoles(member, config);

    logger.info('User force-whitelisted', {
      tenantId,
      discordUserId: member.id,
      robloxUsername: robloxUser.name,
    });

    return { success: true, verification };
  }

  // ─── Query Verifications ───────────────────────────────────────────────────

  async getVerificationByDiscord(
    tenantId: TenantId,
    discordUserId: string
  ): Promise<RobloxVerification | null> {
    const result = await db.query<Record<string, unknown>>(
      `SELECT * FROM roblox_verifications
       WHERE tenant_id = $1 AND discord_user_id = $2 AND status = 'verified'`,
      [tenantId, discordUserId]
    );

    if (result.length === 0) return null;
    return this.mapVerificationRow(result[0]);
  }

  async getVerificationByRoblox(
    tenantId: TenantId,
    robloxUserId: number
  ): Promise<RobloxVerification | null> {
    const result = await db.query<Record<string, unknown>>(
      `SELECT * FROM roblox_verifications
       WHERE tenant_id = $1 AND roblox_user_id = $2 AND status = 'verified'`,
      [tenantId, robloxUserId]
    );

    if (result.length === 0) return null;
    return this.mapVerificationRow(result[0]);
  }

  async listVerifications(
    tenantId: TenantId,
    limit: number = 50,
    offset: number = 0
  ): Promise<{ verifications: RobloxVerification[]; total: number }> {
    const countResult = await db.query<{ count: string }>(
      `SELECT COUNT(*) as count FROM roblox_verifications WHERE tenant_id = $1 AND status = 'verified'`,
      [tenantId]
    );
    const total = parseInt(countResult[0].count, 10);

    const result = await db.query<Record<string, unknown>>(
      `SELECT * FROM roblox_verifications
       WHERE tenant_id = $1 AND status = 'verified'
       ORDER BY verified_at DESC LIMIT $2 OFFSET $3`,
      [tenantId, limit, offset]
    );

    return {
      verifications: result.map((row) => this.mapVerificationRow(row)),
      total,
    };
  }

  // ─── Verification Panel ────────────────────────────────────────────────────

  /**
   * Posts an interactive verification panel embed with a "Verificar" button
   * in the configured verification channel.
   */
  async postVerificationPanel(tenantId: TenantId): Promise<boolean> {
    const client = this.clients.get(tenantId);
    const config = this.configs.get(tenantId);
    if (!client || !config?.verificationChannelId) return false;

    try {
      const channel = await client.channels.fetch(config.verificationChannelId);
      if (!channel || !('send' in channel)) return false;

      const embed = new EmbedBuilder()
        .setTitle('🎮 Verificação Roblox')
        .setDescription(
          '**Vincule sua conta Roblox para acessar o servidor!**\n\n' +
          '**Como verificar:**\n' +
          '1️⃣ Clique no botão **Verificar** abaixo\n' +
          '2️⃣ Digite seu **nome de usuário do Roblox**\n' +
          '3️⃣ Aguarde a verificação automática\n' +
          '4️⃣ Pronto! Você receberá o cargo de verificado\n\n' +
          '**Requisitos:**\n' +
          `• Conta Roblox com pelo menos **${config.antiAlt.minRobloxAccountAgeDays} dias**\n` +
          `• Conta Discord com pelo menos **${config.antiAlt.minDiscordAccountAgeDays} dias**\n` +
          '• Conta Roblox não pode estar banida\n\n' +
          '💡 Você também pode usar o comando `!connect <username>` ou `!wl <username>`'
        )
        .setColor(0x00bfff)
        .setThumbnail('https://www.roblox.com/Thumbs/Avatar.ashx?x=150&y=150&userId=1')
        .setFooter({ text: 'Nero Bot • Whitelist Roblox' })
        .setTimestamp();

      const button = new ActionRowBuilder<ButtonBuilder>().addComponents(
        new ButtonBuilder()
          .setCustomId('roblox_verify_start')
          .setLabel('🎮 Verificar Roblox')
          .setStyle(ButtonStyle.Success),
        new ButtonBuilder()
          .setCustomId('roblox_check_status')
          .setLabel('📋 Meu Status')
          .setStyle(ButtonStyle.Secondary),
      );

      await (channel as TextChannel).send({
        embeds: [embed],
        components: [button],
      });

      logger.info('Verification panel posted', { tenantId, channelId: config.verificationChannelId });
      return true;
    } catch (error) {
      logger.error('Failed to post verification panel', { tenantId, error });
      return false;
    }
  }

  // ─── Internal Helpers ──────────────────────────────────────────────────────

  private async upsertVerification(
    tenantId: TenantId,
    member: GuildMember,
    robloxUser: RobloxUser,
    accountAgeDays: number
  ): Promise<RobloxVerification> {
    const result = await db.query<Record<string, unknown>>(
      `INSERT INTO roblox_verifications
         (tenant_id, discord_user_id, discord_user_tag, roblox_user_id, roblox_username, roblox_display_name, roblox_account_age_days, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7, 'verified')
       ON CONFLICT (tenant_id, discord_user_id) DO UPDATE SET
         roblox_user_id = $4,
         roblox_username = $5,
         roblox_display_name = $6,
         roblox_account_age_days = $7,
         status = 'verified',
         discord_user_tag = $3
       RETURNING *`,
      [
        tenantId,
        member.id,
        member.user.tag,
        robloxUser.id,
        robloxUser.name,
        robloxUser.displayName || robloxUser.name,
        accountAgeDays,
      ]
    );

    return this.mapVerificationRow(result[0]);
  }

  private async assignRoles(member: GuildMember, config: WhitelistConfig): Promise<void> {
    try {
      if (config.verifiedRoleId) {
        const role = member.guild.roles.cache.get(config.verifiedRoleId);
        if (role) {
          await member.roles.add(role);
        } else {
          logger.warn('Verified role not found', { roleId: config.verifiedRoleId });
        }
      }

      if (config.unverifiedRoleId) {
        await member.roles.remove(config.unverifiedRoleId).catch(() => {});
      }
    } catch (error) {
      logger.error('Failed to assign verification roles', { error });
    }
  }

  private async sendVerificationConfirmation(
    tenantId: TenantId,
    member: GuildMember,
    robloxUser: RobloxUser,
    _verification: RobloxVerification
  ): Promise<void> {
    const config = this.configs.get(tenantId);
    const avatarUrl = await this.robloxApi.getAvatarUrl(robloxUser.id);
    const accountAge = this.robloxApi.calculateAccountAgeDays(robloxUser.created);

    const embed = new EmbedBuilder()
      .setTitle('✅ Verificação Concluída!')
      .setDescription(
        config?.welcomeMessage ||
        `Bem-vindo(a), **${robloxUser.displayName}**! Sua conta Roblox foi vinculada com sucesso.`
      )
      .addFields(
        { name: '🎮 Roblox', value: robloxUser.name, inline: true },
        { name: '🏷️ Display', value: robloxUser.displayName || robloxUser.name, inline: true },
        { name: '📅 Idade da Conta', value: `${accountAge} dias`, inline: true },
      )
      .setColor(0x00ff00)
      .setTimestamp()
      .setFooter({ text: 'Nero Bot • Whitelist Roblox' });

    if (avatarUrl) {
      embed.setThumbnail(avatarUrl);
    }

    // Send DM
    try {
      await member.send({ embeds: [embed] });
    } catch {
      logger.debug('Could not send verification DM', { userId: member.id });
    }
  }

  private async logVerificationAttempt(
    tenantId: TenantId,
    member: GuildMember,
    robloxUser: RobloxUser,
    success: boolean,
    reason?: string
  ): Promise<void> {
    const client = this.clients.get(tenantId);
    const config = this.configs.get(tenantId);
    if (!client || !config?.logChannelId) return;

    try {
      const channel = await client.channels.fetch(config.logChannelId);
      if (!channel || !('send' in channel)) return;

      const embed = new EmbedBuilder()
        .setTitle(success ? '✅ Verificação Aprovada' : '❌ Verificação Negada')
        .addFields(
          { name: 'Discord', value: `<@${member.id}> (${member.user.tag})`, inline: true },
          { name: 'Roblox', value: `${robloxUser.name} (ID: ${robloxUser.id})`, inline: true },
        )
        .setColor(success ? 0x00ff00 : 0xff0000)
        .setTimestamp()
        .setFooter({ text: 'Nero Bot • Log de Verificação' });

      if (reason) {
        embed.addFields({ name: 'Motivo', value: reason });
      }

      await (channel as TextChannel).send({ embeds: [embed] });
    } catch (error) {
      logger.debug('Failed to log verification attempt', { error });
    }
  }

  // ─── Mapping ───────────────────────────────────────────────────────────────

  private mapVerificationRow(row: Record<string, unknown>): RobloxVerification {
    return {
      id: row.id as string,
      tenantId: row.tenant_id as string,
      discordUserId: row.discord_user_id as string,
      discordUserTag: row.discord_user_tag as string,
      robloxUserId: Number(row.roblox_user_id),
      robloxUsername: row.roblox_username as string,
      robloxDisplayName: (row.roblox_display_name as string) || '',
      robloxAccountAgeDays: row.roblox_account_age_days as number,
      status: row.status as VerificationStatus,
      verifiedAt: row.verified_at as Date,
      updatedAt: row.updated_at as Date,
    };
  }
}
