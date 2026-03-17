import { GuildMember } from 'discord.js';
import db from '../database/client';
import cache from '../database/redis';
import logger from '../utils/logger';
import { TenantId } from '../types';
import {
  AntiAltFlag,
  AntiAltFlagType,
  AntiAltConfig,
  RobloxUser,
  RobloxBlacklistEntry,
  BlacklistInput,
} from './types';
import { RobloxApiService } from './roblox-api.service';

/**
 * Anti-Alt Service
 *
 * Detects and blocks alternate accounts from verifying.
 * Checks performed:
 * 1. Roblox account age (configurable minimum)
 * 2. Discord account age (configurable minimum)
 * 3. Roblox account already linked to another Discord user
 * 4. Discord user already linked to another Roblox account
 * 5. Roblox account banned status
 * 6. Blacklist check (roblox user, discord user)
 * 7. Cross-server verification check
 *
 * Uses Redis for fast lookups and PostgreSQL for persistence.
 */
export class AntiAltService {
  private configs: Map<TenantId, AntiAltConfig> = new Map();

  constructor(private robloxApi: RobloxApiService) {}

  // ─── Configuration ─────────────────────────────────────────────────────────

  setConfig(tenantId: TenantId, config: AntiAltConfig): void {
    this.configs.set(tenantId, config);
  }

  getConfig(tenantId: TenantId): AntiAltConfig {
    return this.configs.get(tenantId) || this.getDefaultConfig();
  }

  private getDefaultConfig(): AntiAltConfig {
    return {
      minRobloxAccountAgeDays: 30,
      minDiscordAccountAgeDays: 7,
      maxRobloxAccountsPerDiscord: 1,
      maxDiscordAccountsPerRoblox: 1,
      allowCrossServerVerification: true,
      blockBannedAccounts: true,
    };
  }

  // ─── Run All Checks ────────────────────────────────────────────────────────

  /**
   * Runs all anti-alt checks for a verification attempt.
   * Returns array of flags (warnings + blocks).
   * If any flag has severity 'block', verification should be denied.
   */
  async runChecks(
    tenantId: TenantId,
    discordMember: GuildMember,
    robloxUser: RobloxUser
  ): Promise<AntiAltFlag[]> {
    const config = this.getConfig(tenantId);
    const flags: AntiAltFlag[] = [];

    // Run all checks in parallel
    const checks = await Promise.allSettled([
      this.checkRobloxAccountAge(robloxUser, config),
      this.checkDiscordAccountAge(discordMember, config),
      this.checkRobloxBanned(robloxUser, config),
      this.checkBlacklist(tenantId, robloxUser.id, discordMember.id),
      this.checkExistingRobloxLink(tenantId, robloxUser.id, discordMember.id, config),
      this.checkExistingDiscordLink(tenantId, discordMember.id, robloxUser.id, config),
      this.checkCrossServerVerification(tenantId, robloxUser.id, discordMember.id, config),
    ]);

    for (const result of checks) {
      if (result.status === 'fulfilled' && result.value) {
        flags.push(result.value);
      } else if (result.status === 'rejected') {
        logger.warn('Anti-alt check failed', { error: result.reason });
      }
    }

    if (flags.length > 0) {
      logger.info('Anti-alt flags detected', {
        tenantId,
        discordUserId: discordMember.id,
        robloxUserId: robloxUser.id,
        flags: flags.map((f) => f.type),
      });
    }

    return flags;
  }

  hasBlockingFlags(flags: AntiAltFlag[]): boolean {
    return flags.some((f) => f.severity === 'block');
  }

  // ─── Individual Checks ─────────────────────────────────────────────────────

  private async checkRobloxAccountAge(
    robloxUser: RobloxUser,
    config: AntiAltConfig
  ): Promise<AntiAltFlag | null> {
    const ageDays = this.robloxApi.calculateAccountAgeDays(robloxUser.created);

    if (ageDays < config.minRobloxAccountAgeDays) {
      return {
        type: AntiAltFlagType.ACCOUNT_TOO_NEW,
        severity: 'block',
        message: `Conta Roblox muito nova (${ageDays} dias). Mínimo: ${config.minRobloxAccountAgeDays} dias.`,
        details: { ageDays, minRequired: config.minRobloxAccountAgeDays },
      };
    }

    return null;
  }

  private async checkDiscordAccountAge(
    member: GuildMember,
    config: AntiAltConfig
  ): Promise<AntiAltFlag | null> {
    const createdAt = member.user.createdAt;
    const ageDays = Math.floor(
      (Date.now() - createdAt.getTime()) / (1000 * 60 * 60 * 24)
    );

    if (ageDays < config.minDiscordAccountAgeDays) {
      return {
        type: AntiAltFlagType.DISCORD_ACCOUNT_TOO_NEW,
        severity: 'block',
        message: `Conta Discord muito nova (${ageDays} dias). Mínimo: ${config.minDiscordAccountAgeDays} dias.`,
        details: { ageDays, minRequired: config.minDiscordAccountAgeDays },
      };
    }

    return null;
  }

  private async checkRobloxBanned(
    robloxUser: RobloxUser,
    config: AntiAltConfig
  ): Promise<AntiAltFlag | null> {
    if (config.blockBannedAccounts && robloxUser.isBanned) {
      return {
        type: AntiAltFlagType.ROBLOX_ACCOUNT_BANNED,
        severity: 'block',
        message: 'Conta Roblox banida. Verificação bloqueada.',
      };
    }

    return null;
  }

  private async checkBlacklist(
    tenantId: TenantId,
    robloxUserId: number,
    discordUserId: string
  ): Promise<AntiAltFlag | null> {
    const result = await db.query<{ id: string; reason: string }>(
      `SELECT id, reason FROM roblox_blacklist
       WHERE tenant_id = $1 AND (roblox_user_id = $2 OR discord_user_id = $3)
       LIMIT 1`,
      [tenantId, robloxUserId, discordUserId]
    );

    if (result.length > 0) {
      return {
        type: AntiAltFlagType.BLACKLISTED,
        severity: 'block',
        message: `Usuário está na blacklist. Motivo: ${result[0].reason || 'Não informado'}`,
        details: { reason: result[0].reason },
      };
    }

    return null;
  }

  private async checkExistingRobloxLink(
    tenantId: TenantId,
    robloxUserId: number,
    discordUserId: string,
    config: AntiAltConfig
  ): Promise<AntiAltFlag | null> {
    // Check if this Roblox account is already linked to another Discord user in this server
    const result = await db.query<{ discord_user_id: string; discord_user_tag: string }>(
      `SELECT discord_user_id, discord_user_tag FROM roblox_verifications
       WHERE tenant_id = $1 AND roblox_user_id = $2 AND discord_user_id != $3 AND status = 'verified'`,
      [tenantId, robloxUserId, discordUserId]
    );

    if (result.length >= config.maxDiscordAccountsPerRoblox) {
      return {
        type: AntiAltFlagType.ALREADY_VERIFIED_OTHER_DISCORD,
        severity: 'block',
        message: `Esta conta Roblox já está vinculada a outro usuário Discord neste servidor.`,
        details: { linkedTo: result[0]?.discord_user_tag },
      };
    }

    return null;
  }

  private async checkExistingDiscordLink(
    tenantId: TenantId,
    discordUserId: string,
    robloxUserId: number,
    config: AntiAltConfig
  ): Promise<AntiAltFlag | null> {
    // Check if this Discord user already has a Roblox account linked in this server
    const result = await db.query<{ roblox_username: string; roblox_user_id: number }>(
      `SELECT roblox_username, roblox_user_id FROM roblox_verifications
       WHERE tenant_id = $1 AND discord_user_id = $2 AND roblox_user_id != $3 AND status = 'verified'`,
      [tenantId, discordUserId, robloxUserId]
    );

    if (result.length >= config.maxRobloxAccountsPerDiscord) {
      return {
        type: AntiAltFlagType.MAX_ACCOUNTS_REACHED,
        severity: 'block',
        message: `Você já está verificado com outra conta Roblox (${result[0]?.roblox_username}). Desvincule primeiro.`,
        details: { linkedRoblox: result[0]?.roblox_username },
      };
    }

    return null;
  }

  private async checkCrossServerVerification(
    tenantId: TenantId,
    robloxUserId: number,
    discordUserId: string,
    config: AntiAltConfig
  ): Promise<AntiAltFlag | null> {
    if (config.allowCrossServerVerification) return null;

    // Check if this Roblox account is verified in another server
    const result = await db.query<{ tenant_id: string }>(
      `SELECT tenant_id FROM roblox_verifications
       WHERE roblox_user_id = $1 AND discord_user_id = $2 AND tenant_id != $3 AND status = 'verified'
       LIMIT 1`,
      [robloxUserId, discordUserId, tenantId]
    );

    if (result.length > 0) {
      return {
        type: AntiAltFlagType.ALREADY_VERIFIED_OTHER_SERVER,
        severity: 'warning',
        message: 'Esta conta já está verificada em outro servidor.',
      };
    }

    return null;
  }

  // ─── Blacklist Management ──────────────────────────────────────────────────

  async addToBlacklist(tenantId: TenantId, input: BlacklistInput): Promise<RobloxBlacklistEntry> {
    const result = await db.query<Record<string, unknown>>(
      `INSERT INTO roblox_blacklist (tenant_id, roblox_user_id, roblox_username, discord_user_id, reason, added_by)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING *`,
      [tenantId, input.robloxUserId || null, input.robloxUsername || null, input.discordUserId || null, input.reason, input.addedBy]
    );

    // Invalidate cache
    if (input.robloxUserId) {
      await cache.del(`roblox:bl:${tenantId}:r:${input.robloxUserId}`);
    }
    if (input.discordUserId) {
      await cache.del(`roblox:bl:${tenantId}:d:${input.discordUserId}`);
    }

    logger.info('Added to Roblox blacklist', { tenantId, ...input });

    return this.mapBlacklistRow(result[0]);
  }

  async removeFromBlacklist(tenantId: TenantId, entryId: string): Promise<boolean> {
    const result = await db.query<Record<string, unknown>>(
      `DELETE FROM roblox_blacklist WHERE tenant_id = $1 AND id = $2 RETURNING *`,
      [tenantId, entryId]
    );

    return result.length > 0;
  }

  async getBlacklist(tenantId: TenantId): Promise<RobloxBlacklistEntry[]> {
    const result = await db.query<Record<string, unknown>>(
      `SELECT * FROM roblox_blacklist WHERE tenant_id = $1 ORDER BY created_at DESC`,
      [tenantId]
    );

    return result.map((row) => this.mapBlacklistRow(row));
  }

  async isBlacklisted(
    tenantId: TenantId,
    robloxUserId?: number,
    discordUserId?: string
  ): Promise<boolean> {
    const conditions: string[] = ['tenant_id = $1'];
    const params: unknown[] = [tenantId];
    let idx = 2;

    if (robloxUserId) {
      conditions.push(`roblox_user_id = $${idx++}`);
      params.push(robloxUserId);
    }
    if (discordUserId) {
      conditions.push(`discord_user_id = $${idx++}`);
      params.push(discordUserId);
    }

    if (params.length === 1) return false;

    // Join with OR for roblox/discord checks
    const whereClause = `${conditions[0]} AND (${conditions.slice(1).join(' OR ')})`;

    const result = await db.query<{ count: string }>(
      `SELECT COUNT(*) as count FROM roblox_blacklist WHERE ${whereClause}`,
      params
    );

    return parseInt(result[0].count, 10) > 0;
  }

  // ─── Mapping ───────────────────────────────────────────────────────────────

  private mapBlacklistRow(row: Record<string, unknown>): RobloxBlacklistEntry {
    return {
      id: row.id as string,
      tenantId: row.tenant_id as string,
      robloxUserId: row.roblox_user_id ? Number(row.roblox_user_id) : undefined,
      robloxUsername: (row.roblox_username as string) || undefined,
      discordUserId: (row.discord_user_id as string) || undefined,
      reason: row.reason as string,
      addedBy: row.added_by as string,
      createdAt: row.created_at as Date,
    };
  }
}
