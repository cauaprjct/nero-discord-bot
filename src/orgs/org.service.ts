import {
  Client,
  Guild,
  ChannelType,
  PermissionFlagsBits,
  EmbedBuilder,
} from 'discord.js';
import db from '../database/client';
import logger from '../utils/logger';
import { TenantId, UserId } from '../types';
import {
  Organization,
  OrgId,
  OrgStatus,
  OrgRank,
  OrgMember,
  OrgLog,
  OrgLogAction,
  CreateOrgInput,
  OrgsModuleConfig,
  RANK_HIERARCHY,
  RANK_LABELS,
} from './types';

/**
 * Organization Service
 *
 * Full CRUD for organizations/clãs with:
 * - 5-rank hierarchy (Leader → Co-Leader → Veteran → Member → Recruit)
 * - Private text + voice channels per org
 * - Discord role per org (color-coded)
 * - Points/level system
 * - Action logging
 * - Member limits (configurable per server + per org)
 */
export class OrgService {
  private clients: Map<TenantId, Client> = new Map();
  private configs: Map<TenantId, OrgsModuleConfig> = new Map();

  registerClient(tenantId: TenantId, client: Client, config: OrgsModuleConfig): void {
    this.clients.set(tenantId, client);
    this.configs.set(tenantId, config);
  }

  private getConfig(tenantId: TenantId): OrgsModuleConfig {
    return this.configs.get(tenantId) || {
      enabled: true, maxOrgsPerServer: 20, maxMembersPerOrg: 50,
      createPrivateChannels: true, orgCategoryName: 'Organizações',
    };
  }

  // ─── Create Organization ───────────────────────────────────────────────────

  async createOrg(tenantId: TenantId, guildId: string, input: CreateOrgInput): Promise<Organization> {
    const config = this.getConfig(tenantId);

    // Validate limits
    const orgCount = await this.countOrgs(tenantId);
    if (orgCount >= config.maxOrgsPerServer) {
      throw new Error(`Limite de ${config.maxOrgsPerServer} organizações atingido neste servidor.`);
    }

    // Check if user already leads an org
    const existingLeader = await this.getOrgByLeader(tenantId, input.leaderId);
    if (existingLeader) {
      throw new Error(`Você já é líder da organização **${existingLeader.name}**. Disbande-a primeiro.`);
    }

    // Check if user is in another org
    const existingMember = await this.getUserOrg(tenantId, input.leaderId);
    if (existingMember) {
      throw new Error(`Você já é membro da **${existingMember.orgName}**. Saia primeiro com \`!org leave\`.`);
    }

    // Validate name/tag uniqueness
    if (input.name.length < 2 || input.name.length > 50) {
      throw new Error('Nome da org deve ter entre 2 e 50 caracteres.');
    }
    if (input.tag.length < 1 || input.tag.length > 6) {
      throw new Error('Tag da org deve ter entre 1 e 6 caracteres.');
    }

    const color = input.color || Math.floor(Math.random() * 0xffffff);

    const result = await db.query<Record<string, unknown>>(
      `INSERT INTO organizations (tenant_id, name, tag, description, leader_id, color, max_members)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING *`,
      [tenantId, input.name, input.tag.toUpperCase(), input.description || '', input.leaderId, color, input.maxMembers || config.maxMembersPerOrg]
    );

    const org = this.mapOrgRow(result[0]);

    // Add leader as member
    await db.query(
      `INSERT INTO org_members (org_id, user_id, user_tag, rank, points)
       VALUES ($1, $2, $3, $4, 0)`,
      [org.id, input.leaderId, '', OrgRank.LEADER]
    );

    // Create Discord resources (role + channels)
    const client = this.clients.get(tenantId);
    if (client) {
      try {
        const guild = await client.guilds.fetch(guildId);
        await this.createOrgDiscordResources(org, guild, config);
      } catch (error) {
        logger.warn('Failed to create Discord resources for org', { orgId: org.id, error });
      }
    }

    // Log
    await this.logAction(org.id, OrgLogAction.CREATED, input.leaderId, undefined, `Org "${org.name}" [${org.tag}] criada`);

    logger.info('Organization created', { tenantId, orgId: org.id, name: org.name, tag: org.tag });
    return org;
  }

  // ─── Join Organization ─────────────────────────────────────────────────────

  async joinOrg(tenantId: TenantId, orgId: OrgId, userId: UserId, userTag: string): Promise<OrgMember> {
    const org = await this.getOrg(tenantId, orgId);
    if (!org) throw new Error('Organização não encontrada.');
    if (org.status !== OrgStatus.ACTIVE) throw new Error('Esta organização não está ativa.');

    // Check if already in an org
    const existing = await this.getUserOrg(tenantId, userId);
    if (existing) {
      throw new Error(`Você já é membro da **${existing.orgName}**. Saia primeiro.`);
    }

    // Check member limit
    const memberCount = await this.countMembers(orgId);
    if (memberCount >= org.maxMembers) {
      throw new Error(`Organização **${org.name}** está cheia (${memberCount}/${org.maxMembers}).`);
    }

    await db.query(
      `INSERT INTO org_members (org_id, user_id, user_tag, rank) VALUES ($1, $2, $3, $4)`,
      [orgId, userId, userTag, OrgRank.RECRUIT]
    );

    // Assign org role
    await this.assignOrgRole(tenantId, org, userId);

    await this.logAction(orgId, OrgLogAction.MEMBER_JOINED, userId, undefined, `${userTag} entrou`);

    const member = await this.getMember(orgId, userId);
    return member!;
  }

  // ─── Leave Organization ────────────────────────────────────────────────────

  async leaveOrg(tenantId: TenantId, userId: UserId): Promise<{ orgName: string }> {
    const userOrg = await this.getUserOrg(tenantId, userId);
    if (!userOrg) throw new Error('Você não está em nenhuma organização.');

    const member = await this.getMember(userOrg.orgId, userId);
    if (member?.rank === OrgRank.LEADER) {
      throw new Error('O líder não pode sair. Transfira a liderança ou disbande a org com `!org delete`.');
    }

    await db.query(`DELETE FROM org_members WHERE org_id = $1 AND user_id = $2`, [userOrg.orgId, userId]);

    // Remove org role
    await this.removeOrgRole(tenantId, userOrg.orgId, userId);

    await this.logAction(userOrg.orgId, OrgLogAction.MEMBER_LEFT, userId, undefined, `Saiu da org`);

    return { orgName: userOrg.orgName };
  }

  // ─── Kick Member ───────────────────────────────────────────────────────────

  async kickMember(_tenantId: TenantId, orgId: OrgId, actorId: UserId, targetId: UserId): Promise<void> {
    const actorMember = await this.getMember(orgId, actorId);
    const targetMember = await this.getMember(orgId, targetId);

    if (!actorMember) throw new Error('Você não é membro desta organização.');
    if (!targetMember) throw new Error('Usuário não é membro desta organização.');

    // Check permission (must outrank target)
    if (!this.canManage(actorMember.rank, targetMember.rank)) {
      throw new Error('Você não tem permissão para expulsar este membro.');
    }

    await db.query(`DELETE FROM org_members WHERE org_id = $1 AND user_id = $2`, [orgId, targetId]);
    await this.removeOrgRole(_tenantId, orgId, targetId);
    await this.logAction(orgId, OrgLogAction.MEMBER_KICKED, actorId, targetId, `Expulso por ${actorMember.userTag}`);
  }

  // ─── Promote / Demote ──────────────────────────────────────────────────────

  async promoteMember(_tenantId: TenantId, orgId: OrgId, actorId: UserId, targetId: UserId): Promise<OrgRank> {
    const actorMember = await this.getMember(orgId, actorId);
    const targetMember = await this.getMember(orgId, targetId);

    if (!actorMember) throw new Error('Você não é membro desta organização.');
    if (!targetMember) throw new Error('Usuário não é membro desta organização.');
    if (actorId === targetId) throw new Error('Você não pode promover a si mesmo.');

    if (!this.canManage(actorMember.rank, targetMember.rank)) {
      throw new Error('Você não tem permissão para promover este membro.');
    }

    const newRank = this.getNextRankUp(targetMember.rank);
    if (!newRank) throw new Error('Este membro já está no rank máximo possível.');

    // Can't promote to same or higher than your own rank (except leader can promote to co_leader)
    if (RANK_HIERARCHY[newRank] <= RANK_HIERARCHY[actorMember.rank] && actorMember.rank !== OrgRank.LEADER) {
      throw new Error('Você não pode promover alguém para seu rank ou acima.');
    }

    await db.query(`UPDATE org_members SET rank = $1 WHERE org_id = $2 AND user_id = $3`, [newRank, orgId, targetId]);
    await this.logAction(orgId, OrgLogAction.MEMBER_PROMOTED, actorId, targetId, `Promovido para ${RANK_LABELS[newRank]}`);

    return newRank;
  }

  async demoteMember(_tenantId: TenantId, orgId: OrgId, actorId: UserId, targetId: UserId): Promise<OrgRank> {
    const actorMember = await this.getMember(orgId, actorId);
    const targetMember = await this.getMember(orgId, targetId);

    if (!actorMember) throw new Error('Você não é membro desta organização.');
    if (!targetMember) throw new Error('Usuário não é membro desta organização.');

    if (!this.canManage(actorMember.rank, targetMember.rank)) {
      throw new Error('Você não tem permissão para rebaixar este membro.');
    }

    const newRank = this.getNextRankDown(targetMember.rank);
    if (!newRank) throw new Error('Este membro já está no rank mais baixo.');

    await db.query(`UPDATE org_members SET rank = $1 WHERE org_id = $2 AND user_id = $3`, [newRank, orgId, targetId]);
    await this.logAction(orgId, OrgLogAction.MEMBER_DEMOTED, actorId, targetId, `Rebaixado para ${RANK_LABELS[newRank]}`);

    return newRank;
  }

  // ─── Delete Organization ───────────────────────────────────────────────────

  async deleteOrg(tenantId: TenantId, orgId: OrgId, actorId: UserId, guildId: string): Promise<void> {
    const org = await this.getOrg(tenantId, orgId);
    if (!org) throw new Error('Organização não encontrada.');
    if (org.leaderId !== actorId) throw new Error('Apenas o líder pode deletar a organização.');

    // Delete Discord resources
    const client = this.clients.get(tenantId);
    if (client) {
      try {
        const guild = await client.guilds.fetch(guildId);
        await this.deleteOrgDiscordResources(org, guild);
      } catch (error) {
        logger.warn('Failed to delete org Discord resources', { orgId, error });
      }
    }

    await this.logAction(orgId, OrgLogAction.DISBANDED, actorId, undefined, `Org "${org.name}" dissolvida`);

    // Delete org (cascade deletes members + logs)
    await db.query(`DELETE FROM organizations WHERE id = $1`, [orgId]);

    logger.info('Organization deleted', { tenantId, orgId, name: org.name });
  }

  // ─── Queries ───────────────────────────────────────────────────────────────

  async getOrg(tenantId: TenantId, orgId: OrgId): Promise<Organization | null> {
    const result = await db.query<Record<string, unknown>>(
      `SELECT * FROM organizations WHERE tenant_id = $1 AND id = $2`, [tenantId, orgId]
    );
    if (result.length === 0) return null;
    return this.mapOrgRow(result[0]);
  }

  async getOrgByName(tenantId: TenantId, name: string): Promise<Organization | null> {
    const result = await db.query<Record<string, unknown>>(
      `SELECT * FROM organizations WHERE tenant_id = $1 AND (LOWER(name) = LOWER($2) OR LOWER(tag) = LOWER($2))`,
      [tenantId, name]
    );
    if (result.length === 0) return null;
    return this.mapOrgRow(result[0]);
  }

  async getOrgByLeader(tenantId: TenantId, leaderId: UserId): Promise<Organization | null> {
    const result = await db.query<Record<string, unknown>>(
      `SELECT * FROM organizations WHERE tenant_id = $1 AND leader_id = $2 AND status = 'active'`,
      [tenantId, leaderId]
    );
    if (result.length === 0) return null;
    return this.mapOrgRow(result[0]);
  }

  async listOrgs(tenantId: TenantId): Promise<Organization[]> {
    const result = await db.query<Record<string, unknown>>(
      `SELECT * FROM organizations WHERE tenant_id = $1 AND status = 'active' ORDER BY points DESC, name ASC`,
      [tenantId]
    );
    return result.map((r) => this.mapOrgRow(r));
  }

  async getUserOrg(tenantId: TenantId, userId: UserId): Promise<{ orgId: OrgId; orgName: string; rank: OrgRank } | null> {
    const result = await db.query<{ org_id: string; name: string; rank: string }>(
      `SELECT m.org_id, o.name, m.rank
       FROM org_members m
       JOIN organizations o ON m.org_id = o.id
       WHERE o.tenant_id = $1 AND m.user_id = $2 AND o.status = 'active'`,
      [tenantId, userId]
    );
    if (result.length === 0) return null;
    return { orgId: result[0].org_id, orgName: result[0].name, rank: result[0].rank as OrgRank };
  }

  async getMembers(orgId: OrgId): Promise<OrgMember[]> {
    const result = await db.query<Record<string, unknown>>(
      `SELECT * FROM org_members WHERE org_id = $1 ORDER BY
        CASE rank
          WHEN 'leader' THEN 1
          WHEN 'co_leader' THEN 2
          WHEN 'veteran' THEN 3
          WHEN 'member' THEN 4
          WHEN 'recruit' THEN 5
        END, joined_at ASC`,
      [orgId]
    );
    return result.map((r) => this.mapMemberRow(r));
  }

  async getMember(orgId: OrgId, userId: UserId): Promise<OrgMember | null> {
    const result = await db.query<Record<string, unknown>>(
      `SELECT * FROM org_members WHERE org_id = $1 AND user_id = $2`, [orgId, userId]
    );
    if (result.length === 0) return null;
    return this.mapMemberRow(result[0]);
  }

  async countMembers(orgId: OrgId): Promise<number> {
    const result = await db.query<{ count: string }>(`SELECT COUNT(*) as count FROM org_members WHERE org_id = $1`, [orgId]);
    return parseInt(result[0].count, 10);
  }

  async countOrgs(tenantId: TenantId): Promise<number> {
    const result = await db.query<{ count: string }>(
      `SELECT COUNT(*) as count FROM organizations WHERE tenant_id = $1 AND status = 'active'`, [tenantId]
    );
    return parseInt(result[0].count, 10);
  }

  async getLogs(orgId: OrgId, limit: number = 20): Promise<OrgLog[]> {
    const result = await db.query<Record<string, unknown>>(
      `SELECT * FROM org_logs WHERE org_id = $1 ORDER BY created_at DESC LIMIT $2`, [orgId, limit]
    );
    return result.map((r) => ({
      id: r.id as string,
      orgId: r.org_id as string,
      action: r.action as OrgLogAction,
      actorId: r.actor_id as string,
      targetId: (r.target_id as string) || undefined,
      details: (r.details as string) || undefined,
      createdAt: r.created_at as Date,
    }));
  }

  // ─── Points System ─────────────────────────────────────────────────────────

  async addPoints(orgId: OrgId, userId: UserId, points: number, actorId: UserId): Promise<void> {
    await db.query(`UPDATE org_members SET points = points + $1 WHERE org_id = $2 AND user_id = $3`, [points, orgId, userId]);
    await db.query(`UPDATE organizations SET points = points + $1 WHERE id = $2`, [points, orgId]);

    // Level up check (every 100 points = 1 level)
    const org = await db.query<{ points: number }>(`SELECT points FROM organizations WHERE id = $1`, [orgId]);
    if (org.length > 0) {
      const newLevel = Math.floor(org[0].points / 100) + 1;
      await db.query(`UPDATE organizations SET level = $1 WHERE id = $2`, [newLevel, orgId]);
    }

    await this.logAction(orgId, OrgLogAction.POINTS_ADDED, actorId, userId, `+${points} pontos`);
  }

  // ─── Rank Helpers ──────────────────────────────────────────────────────────

  private canManage(actorRank: OrgRank, targetRank: OrgRank): boolean {
    return RANK_HIERARCHY[actorRank] < RANK_HIERARCHY[targetRank];
  }

  private getNextRankUp(rank: OrgRank): OrgRank | null {
    switch (rank) {
      case OrgRank.RECRUIT: return OrgRank.MEMBER;
      case OrgRank.MEMBER: return OrgRank.VETERAN;
      case OrgRank.VETERAN: return OrgRank.CO_LEADER;
      case OrgRank.CO_LEADER: return null; // Can't promote to leader via command
      case OrgRank.LEADER: return null;
      default: return null;
    }
  }

  private getNextRankDown(rank: OrgRank): OrgRank | null {
    switch (rank) {
      case OrgRank.CO_LEADER: return OrgRank.VETERAN;
      case OrgRank.VETERAN: return OrgRank.MEMBER;
      case OrgRank.MEMBER: return OrgRank.RECRUIT;
      case OrgRank.RECRUIT: return null;
      case OrgRank.LEADER: return null;
      default: return null;
    }
  }

  // ─── Discord Resources ─────────────────────────────────────────────────────

  private async createOrgDiscordResources(org: Organization, guild: Guild, config: OrgsModuleConfig): Promise<void> {
    // Create role
    const role = await guild.roles.create({
      name: `[${org.tag}] ${org.name}`,
      color: org.color,
      mentionable: true,
      reason: `Organização "${org.name}" criada`,
    });

    await db.query(`UPDATE organizations SET role_id = $1 WHERE id = $2`, [role.id, org.id]);

    // Assign role to leader
    try {
      const leader = await guild.members.fetch(org.leaderId);
      await leader.roles.add(role);
    } catch { /* leader may not be in guild */ }

    if (!config.createPrivateChannels) return;

    // Find or create org category
    let category = guild.channels.cache.find(
      (ch) => ch.name === config.orgCategoryName && ch.type === ChannelType.GuildCategory
    );
    if (!category) {
      category = await guild.channels.create({
        name: config.orgCategoryName,
        type: ChannelType.GuildCategory,
      });
    }

    const permissionOverwrites = [
      { id: guild.id, deny: [PermissionFlagsBits.ViewChannel] },
      { id: role.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory, PermissionFlagsBits.Connect, PermissionFlagsBits.Speak] },
    ];

    // Create text channel
    const textChannel = await guild.channels.create({
      name: `${org.tag.toLowerCase()}-chat`,
      type: ChannelType.GuildText,
      parent: category.id,
      permissionOverwrites: permissionOverwrites as never,
    });

    // Create voice channel
    const voiceChannel = await guild.channels.create({
      name: `${org.tag} Voice`,
      type: ChannelType.GuildVoice,
      parent: category.id,
      permissionOverwrites: permissionOverwrites as never,
    });

    await db.query(
      `UPDATE organizations SET text_channel_id = $1, voice_channel_id = $2 WHERE id = $3`,
      [textChannel.id, voiceChannel.id, org.id]
    );

    // Send welcome message
    await textChannel.send({
      embeds: [
        new EmbedBuilder()
          .setTitle(`🏴 ${org.name} [${org.tag}]`)
          .setDescription(`Bem-vindo ao canal da organização **${org.name}**!\n\n${org.description || 'Sem descrição.'}`)
          .setColor(org.color)
          .setTimestamp()
          .setFooter({ text: 'Nero Bot • Organizações' }),
      ],
    });

    logger.info('Org Discord resources created', { orgId: org.id, roleId: role.id, textChannelId: textChannel.id });
  }

  private async deleteOrgDiscordResources(org: Organization, guild: Guild): Promise<void> {
    if (org.roleId) {
      try { const role = guild.roles.cache.get(org.roleId); if (role) await role.delete(); } catch { /* ignore */ }
    }
    if (org.textChannelId) {
      try { const ch = guild.channels.cache.get(org.textChannelId); if (ch) await ch.delete(); } catch { /* ignore */ }
    }
    if (org.voiceChannelId) {
      try { const ch = guild.channels.cache.get(org.voiceChannelId); if (ch) await ch.delete(); } catch { /* ignore */ }
    }
  }

  private async assignOrgRole(tenantId: TenantId, org: Organization, userId: UserId): Promise<void> {
    if (!org.roleId) return;
    const client = this.clients.get(tenantId);
    if (!client) return;
    try {
      const guild = client.guilds.cache.first();
      if (!guild) return;
      const member = await guild.members.fetch(userId);
      await member.roles.add(org.roleId);
    } catch { /* ignore */ }
  }

  private async removeOrgRole(tenantId: TenantId, orgId: OrgId, userId: UserId): Promise<void> {
    const org = await db.query<{ role_id: string }>(`SELECT role_id FROM organizations WHERE id = $1`, [orgId]);
    if (org.length === 0 || !org[0].role_id) return;
    const client = this.clients.get(tenantId);
    if (!client) return;
    try {
      const guild = client.guilds.cache.first();
      if (!guild) return;
      const member = await guild.members.fetch(userId);
      await member.roles.remove(org[0].role_id);
    } catch { /* ignore */ }
  }

  // ─── Logging ───────────────────────────────────────────────────────────────

  private async logAction(orgId: OrgId, action: OrgLogAction, actorId: UserId, targetId?: UserId, details?: string): Promise<void> {
    try {
      await db.query(
        `INSERT INTO org_logs (org_id, action, actor_id, target_id, details) VALUES ($1, $2, $3, $4, $5)`,
        [orgId, action, actorId, targetId || null, details || null]
      );
    } catch (error) {
      logger.debug('Failed to log org action', { orgId, action, error });
    }
  }

  // ─── Mapping ───────────────────────────────────────────────────────────────

  private mapOrgRow(row: Record<string, unknown>): Organization {
    return {
      id: row.id as string,
      tenantId: row.tenant_id as string,
      name: row.name as string,
      tag: row.tag as string,
      description: row.description as string,
      leaderId: row.leader_id as string,
      iconUrl: (row.icon_url as string) || undefined,
      color: row.color as number,
      textChannelId: (row.text_channel_id as string) || undefined,
      voiceChannelId: (row.voice_channel_id as string) || undefined,
      roleId: (row.role_id as string) || undefined,
      status: row.status as OrgStatus,
      maxMembers: row.max_members as number,
      points: row.points as number,
      level: row.level as number,
      createdAt: row.created_at as Date,
      updatedAt: row.updated_at as Date,
    };
  }

  private mapMemberRow(row: Record<string, unknown>): OrgMember {
    return {
      id: row.id as string,
      orgId: row.org_id as string,
      userId: row.user_id as string,
      userTag: row.user_tag as string,
      rank: row.rank as OrgRank,
      points: row.points as number,
      joinedAt: row.joined_at as Date,
      updatedAt: row.updated_at as Date,
    };
  }
}
