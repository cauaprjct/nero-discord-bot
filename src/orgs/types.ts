import { TenantId, UserId, ChannelId } from '../types';

// ─── Organization Types ──────────────────────────────────────────────────────

export type OrgId = string;

export enum OrgRank {
  LEADER = 'leader',
  CO_LEADER = 'co_leader',
  VETERAN = 'veteran',
  MEMBER = 'member',
  RECRUIT = 'recruit',
}

/** Rank hierarchy (lower number = higher rank) */
export const RANK_HIERARCHY: Record<OrgRank, number> = {
  [OrgRank.LEADER]: 1,
  [OrgRank.CO_LEADER]: 2,
  [OrgRank.VETERAN]: 3,
  [OrgRank.MEMBER]: 4,
  [OrgRank.RECRUIT]: 5,
};

export const RANK_LABELS: Record<OrgRank, string> = {
  [OrgRank.LEADER]: '👑 Líder',
  [OrgRank.CO_LEADER]: '⚔️ Co-Líder',
  [OrgRank.VETERAN]: '🛡️ Veterano',
  [OrgRank.MEMBER]: '👤 Membro',
  [OrgRank.RECRUIT]: '🆕 Recruta',
};

export enum OrgStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  DISBANDED = 'disbanded',
}

export interface Organization {
  id: OrgId;
  tenantId: TenantId;
  name: string;
  tag: string;
  description: string;
  leaderId: UserId;
  iconUrl?: string;
  color: number;
  textChannelId?: ChannelId;
  voiceChannelId?: ChannelId;
  roleId?: string;
  status: OrgStatus;
  maxMembers: number;
  points: number;
  level: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface CreateOrgInput {
  name: string;
  tag: string;
  description?: string;
  leaderId: UserId;
  color?: number;
  maxMembers?: number;
}

// ─── Member Types ────────────────────────────────────────────────────────────

export interface OrgMember {
  id: string;
  orgId: OrgId;
  userId: UserId;
  userTag: string;
  rank: OrgRank;
  points: number;
  joinedAt: Date;
  updatedAt: Date;
}

// ─── Log Types ───────────────────────────────────────────────────────────────

export enum OrgLogAction {
  CREATED = 'org_created',
  DISBANDED = 'org_disbanded',
  MEMBER_JOINED = 'member_joined',
  MEMBER_LEFT = 'member_left',
  MEMBER_KICKED = 'member_kicked',
  MEMBER_INVITED = 'member_invited',
  MEMBER_PROMOTED = 'member_promoted',
  MEMBER_DEMOTED = 'member_demoted',
  SETTINGS_CHANGED = 'settings_changed',
  POINTS_ADDED = 'points_added',
}

export interface OrgLog {
  id: string;
  orgId: OrgId;
  action: OrgLogAction;
  actorId: UserId;
  targetId?: UserId;
  details?: string;
  createdAt: Date;
}

// ─── Config ──────────────────────────────────────────────────────────────────

export interface OrgsModuleConfig {
  enabled: boolean;
  maxOrgsPerServer: number;
  maxMembersPerOrg: number;
  createPrivateChannels: boolean;
  orgCategoryName: string;
}
