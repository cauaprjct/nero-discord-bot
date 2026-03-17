/**
 * Backup Service Interface
 *
 * Provides automated backup and recovery capabilities for tenant configurations,
 * audit logs, and other critical data.
 */

export interface IBackupService {
  /**
   * Create a backup of tenant configurations
   */
  backupTenantConfigs(tenantId?: string): Promise<BackupResult>;

  /**
   * Create a backup of audit logs and data
   */
  backupAuditData(tenantId?: string): Promise<BackupResult>;

  /**
   * Restore tenant configuration from backup
   */
  restoreTenantConfig(tenantId: string, backupId: string): Promise<RestoreResult>;

  /**
   * Validate backup integrity
   */
  validateBackup(backupId: string): Promise<ValidationResult>;

  /**
   * List available backups
   */
  listBackups(filter?: BackupFilter): Promise<BackupMetadata[]>;

  /**
   * Delete old backups based on retention policy
   */
  cleanupOldBackups(retentionDays: number): Promise<number>;

  /**
   * Schedule automatic backups
   */
  scheduleBackups(schedule: BackupSchedule): Promise<void>;

  /**
   * Get backup status and statistics
   */
  getBackupStatus(): Promise<BackupStatus>;
}

export interface BackupResult {
  backupId: string;
  type: BackupType;
  tenantId?: string;
  size: number;
  timestamp: Date;
  success: boolean;
  error?: string;
  checksum: string;
}

export interface RestoreResult {
  success: boolean;
  tenantId: string;
  backupId: string;
  restoredItems: number;
  timestamp: Date;
  error?: string;
}

export interface ValidationResult {
  valid: boolean;
  backupId: string;
  checksumMatch: boolean;
  dataIntegrity: boolean;
  errors: string[];
}

export interface BackupMetadata {
  backupId: string;
  type: BackupType;
  tenantId?: string;
  size: number;
  createdAt: Date;
  checksum: string;
  compressed: boolean;
  location: string;
}

export interface BackupFilter {
  type?: BackupType;
  tenantId?: string;
  startDate?: Date;
  endDate?: Date;
  limit?: number;
}

export interface BackupSchedule {
  dailyConfigBackup: boolean;
  weeklyAuditBackup: boolean;
  retentionDays: number;
  alertChannel?: string;
}

export interface BackupStatus {
  lastConfigBackup?: Date;
  lastAuditBackup?: Date;
  totalBackups: number;
  totalSize: number;
  oldestBackup?: Date;
  newestBackup?: Date;
  failedBackups: number;
}

export type BackupType = 'config' | 'audit' | 'full';

export interface BackupData {
  version: string;
  type: BackupType;
  tenantId?: string;
  timestamp: Date;
  data: TenantConfigBackup | AuditDataBackup;
}

export interface TenantConfigBackup {
  tenant: {
    id: string;
    name: string;
    status: string;
    createdAt: Date;
  };
  configs: Array<{
    key: string;
    value: Record<string, unknown>;
  }>;
  modules: Array<{
    moduleId: string;
    enabled: boolean;
    config: Record<string, unknown>;
  }>;
  permissions: Array<{
    resourceType: string;
    resourceId?: string;
    action: string;
    roleId: string;
  }>;
  webhooks: Array<{
    url: string;
    events: string[];
    headers?: Record<string, string>;
    enabled: boolean;
  }>;
}

export interface AuditDataBackup {
  logs: Array<{
    actionType: string;
    actorId: string;
    targetId?: string;
    details: Record<string, unknown>;
    result: string;
    timestamp: Date;
  }>;
  moderationActions: Array<{
    userId: string;
    moderatorId?: string;
    actionType: string;
    reason?: string;
    confidence?: number;
    timestamp: Date;
  }>;
}
