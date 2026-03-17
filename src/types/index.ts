// Core types
export type TenantId = string;
export type UserId = string;
export type ChannelId = string;
export type MessageId = string;

// Tenant
export interface Tenant {
  id: TenantId;
  name: string;
  discordToken: string;
  status: 'active' | 'suspended' | 'inactive';
  createdAt: Date;
  updatedAt: Date;
}

// Configuration
export interface TenantConfig {
  commandPrefix: string;
  modules: ModuleConfig[];
  moderation: ModerationConfig;
  ai: AIConfig;
  permissions: PermissionConfig;
  webhooks: WebhookConfig[];
  analytics: AnalyticsConfig;
}

export interface ModuleConfig {
  moduleId: string;
  enabled: boolean;
  config: Record<string, unknown>;
}

export interface ModerationConfig {
  enabled: boolean;
  sensitivity: 'low' | 'medium' | 'high';
  autoActions: {
    spam: ModerationAction;
    toxicity: ModerationAction;
    nsfw: ModerationAction;
  };
  whitelist: string[];
  blacklist: string[];
  monitoredChannels: ChannelId[];
}

export interface AIConfig {
  model: string;
  personality: string;
  maxContextMessages: number;
  temperature: number;
  maxTokens: number;
}

export interface PermissionConfig {
  roles: Record<string, string[]>;
  hierarchy: string[];
}

export interface WebhookConfig {
  id: string;
  url: string;
  events: string[];
  headers?: Record<string, string>;
  retryPolicy: RetryPolicy;
}

export interface AnalyticsConfig {
  enabled: boolean;
  retentionDays: number;
  reportTypes?: ('usage' | 'moderation' | 'performance' | 'users')[];
  exportFormats?: ('pdf' | 'csv')[];
}

export interface RetryPolicy {
  maxAttempts: number;
  backoffMultiplier: number;
  initialDelay: number;
}

// Moderation
export type ViolationCategory =
  | 'spam'
  | 'toxicity'
  | 'harassment'
  | 'nsfw'
  | 'hate_speech'
  | 'self_harm'
  | 'violence';

export type ModerationAction = 'none' | 'warn' | 'delete' | 'mute' | 'kick' | 'ban';

export interface ModerationResult {
  isViolation: boolean;
  confidence: number;
  categories: ViolationCategory[];
  suggestedAction: ModerationAction;
  explanation: string;
}

// Health status
export interface HealthStatus {
  status: 'healthy' | 'degraded' | 'unhealthy';
  components: ComponentHealth[];
  timestamp: Date;
}

export interface ComponentHealth {
  name: string;
  status: 'up' | 'down' | 'degraded';
  latency?: number;
  error?: string;
}
