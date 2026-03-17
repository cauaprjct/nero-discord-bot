import { TenantId, ChannelId } from '../types';

// ─── Broadcast Types ─────────────────────────────────────────────────────────

export type BroadcastId = string;
export type TemplateId = string;

export enum BroadcastStatus {
  ACTIVE = 'active',
  PAUSED = 'paused',
  COMPLETED = 'completed',
  FAILED = 'failed',
}

export enum BroadcastType {
  RECURRING = 'recurring',
  ONE_TIME = 'one_time',
  PRODUCT_ROTATION = 'product_rotation',
}

export interface Broadcast {
  id: BroadcastId;
  tenantId: TenantId;
  name: string;
  type: BroadcastType;
  channelIds: ChannelId[];
  templateId?: TemplateId;
  customContent?: BroadcastContent;
  cronExpression: string;
  timezone: string;
  status: BroadcastStatus;
  mentionRoleIds: string[];
  /** For product_rotation: rotate through active products */
  productRotation: boolean;
  /** Current product index for rotation */
  rotationIndex: number;
  /** Max times to send (0 = unlimited) */
  maxExecutions: number;
  executionCount: number;
  lastExecutedAt?: Date;
  nextExecutionAt?: Date;
  createdBy: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface CreateBroadcastInput {
  name: string;
  type: BroadcastType;
  channelIds: ChannelId[];
  templateId?: TemplateId;
  customContent?: BroadcastContent;
  cronExpression: string;
  timezone?: string;
  mentionRoleIds?: string[];
  productRotation?: boolean;
  maxExecutions?: number;
  createdBy: string;
}

// ─── Broadcast Content ───────────────────────────────────────────────────────

export interface BroadcastContent {
  title?: string;
  description: string;
  color?: number;
  imageUrl?: string;
  thumbnailUrl?: string;
  footerText?: string;
  /** Discord button components */
  buttons?: BroadcastButton[];
  /** Plain text message above embed */
  plainText?: string;
}

export interface BroadcastButton {
  label: string;
  style: 'primary' | 'secondary' | 'success' | 'danger' | 'link';
  customId?: string;
  url?: string;
  emoji?: string;
}

// ─── Template Types ──────────────────────────────────────────────────────────

export interface BroadcastTemplate {
  id: TemplateId;
  tenantId: TenantId;
  name: string;
  description: string;
  content: BroadcastContent;
  /** Template variables like {{product_name}}, {{price}}, {{stock}} */
  variables: string[];
  builtIn: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface CreateTemplateInput {
  name: string;
  description: string;
  content: BroadcastContent;
  variables?: string[];
}

// ─── Execution Log ───────────────────────────────────────────────────────────

export interface BroadcastExecution {
  id: string;
  broadcastId: BroadcastId;
  channelId: ChannelId;
  messageId?: string;
  success: boolean;
  error?: string;
  executedAt: Date;
}

// ─── Built-in Template Names ─────────────────────────────────────────────────

export enum BuiltInTemplate {
  STORE = 'loja',
  PROMOTION = 'promocao',
  NEW_PRODUCT = 'novo_produto',
  LOW_STOCK = 'estoque_baixo',
  WELCOME = 'boas_vindas',
  RULES = 'regras',
  CUSTOM = 'personalizado',
}
