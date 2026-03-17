import { TenantId, UserId } from '../types';

// ─── Roblox User Types ───────────────────────────────────────────────────────

export interface RobloxUser {
  id: number;
  name: string;
  displayName: string;
  description: string;
  created: string;
  isBanned: boolean;
  hasVerifiedBadge: boolean;
}

export interface RobloxUserSearchResult {
  previousPageCursor: string | null;
  nextPageCursor: string | null;
  data: Array<{
    id: number;
    name: string;
    displayName: string;
    hasVerifiedBadge: boolean;
  }>;
}

export interface RobloxPresence {
  userPresenceType: number; // 0=Offline, 1=Online, 2=InGame, 3=InStudio
  lastLocation: string;
  lastOnline: string;
}

// ─── Verification Types ──────────────────────────────────────────────────────

export enum VerificationStatus {
  VERIFIED = 'verified',
  PENDING = 'pending',
  REJECTED = 'rejected',
  REVOKED = 'revoked',
}

export interface RobloxVerification {
  id: string;
  tenantId: TenantId;
  discordUserId: UserId;
  discordUserTag: string;
  robloxUserId: number;
  robloxUsername: string;
  robloxDisplayName: string;
  robloxAccountAgeDays: number;
  status: VerificationStatus;
  verifiedAt: Date;
  updatedAt: Date;
}

export interface VerificationResult {
  success: boolean;
  verification?: RobloxVerification;
  error?: string;
  antiAltFlags?: AntiAltFlag[];
}

// ─── Anti-Alt Types ──────────────────────────────────────────────────────────

export enum AntiAltFlagType {
  ACCOUNT_TOO_NEW = 'account_too_new',
  ALREADY_VERIFIED_OTHER_SERVER = 'already_verified_other_server',
  ALREADY_VERIFIED_OTHER_DISCORD = 'already_verified_other_discord',
  BLACKLISTED = 'blacklisted',
  DISCORD_ACCOUNT_TOO_NEW = 'discord_account_too_new',
  ROBLOX_ACCOUNT_BANNED = 'roblox_account_banned',
  MAX_ACCOUNTS_REACHED = 'max_accounts_reached',
}

export interface AntiAltFlag {
  type: AntiAltFlagType;
  severity: 'warning' | 'block';
  message: string;
  details?: Record<string, unknown>;
}

export interface AntiAltConfig {
  /** Minimum Roblox account age in days (default: 30) */
  minRobloxAccountAgeDays: number;
  /** Minimum Discord account age in days (default: 7) */
  minDiscordAccountAgeDays: number;
  /** Max Roblox accounts per Discord user across all servers (default: 1) */
  maxRobloxAccountsPerDiscord: number;
  /** Max Discord accounts per Roblox user across all servers (default: 1) */
  maxDiscordAccountsPerRoblox: number;
  /** Allow users already verified in other servers (default: true) */
  allowCrossServerVerification: boolean;
  /** Block banned Roblox accounts (default: true) */
  blockBannedAccounts: boolean;
}

// ─── Blacklist Types ─────────────────────────────────────────────────────────

export interface RobloxBlacklistEntry {
  id: string;
  tenantId: TenantId;
  robloxUserId?: number;
  robloxUsername?: string;
  discordUserId?: string;
  reason: string;
  addedBy: string;
  createdAt: Date;
}

export interface BlacklistInput {
  robloxUserId?: number;
  robloxUsername?: string;
  discordUserId?: string;
  reason: string;
  addedBy: string;
}

// ─── Whitelist Config ────────────────────────────────────────────────────────

export interface WhitelistConfig {
  /** Discord role ID to assign after verification */
  verifiedRoleId: string;
  /** Discord role ID to remove after verification (e.g., "Unverified" role) */
  unverifiedRoleId?: string;
  /** Channel ID where verification panel is posted */
  verificationChannelId?: string;
  /** Channel ID for verification logs */
  logChannelId?: string;
  /** Custom welcome message after verification */
  welcomeMessage?: string;
  /** Anti-alt configuration */
  antiAlt: AntiAltConfig;
}

// ─── Roblox Module Config ────────────────────────────────────────────────────

export interface RobloxModuleConfig {
  enabled: boolean;
  whitelist: WhitelistConfig;
}
