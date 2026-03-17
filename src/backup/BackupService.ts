import {
  IBackupService,
  BackupResult,
  RestoreResult,
  ValidationResult,
  BackupMetadata,
  BackupFilter,
  BackupSchedule,
  BackupStatus,
  BackupType,
  BackupData,
  TenantConfigBackup,
  AuditDataBackup,
} from './interfaces/IBackupService';
import db from '../database/client';
import logger from '../utils/logger';
import * as crypto from 'crypto';
import * as fs from 'fs/promises';
import * as path from 'path';
import * as zlib from 'zlib';
import { promisify } from 'util';

const gzip = promisify(zlib.gzip);
const gunzip = promisify(zlib.gunzip);

/**
 * BackupService Implementation
 *
 * Provides automated backup and recovery with:
 * - Daily tenant configuration backups
 * - Weekly audit data backups
 * - Configurable retention policies
 * - Integrity validation
 * - Restore capabilities
 * - Failure alerting
 */
export class BackupService implements IBackupService {
  private backupDir: string;
  private version = '1.0.0';
  private alertChannel?: string;

  constructor(backupDir: string = './backups') {
    this.backupDir = backupDir;
  }

  /**
   * Initialize backup directory
   */
  async initialize(): Promise<void> {
    try {
      await fs.mkdir(this.backupDir, { recursive: true });
      await fs.mkdir(path.join(this.backupDir, 'config'), { recursive: true });
      await fs.mkdir(path.join(this.backupDir, 'audit'), { recursive: true });
      logger.info('Backup service initialized', { backupDir: this.backupDir });
    } catch (error) {
      logger.error('Failed to initialize backup service', { error });
      throw error;
    }
  }

  /**
   * Create a backup of tenant configurations
   */
  async backupTenantConfigs(tenantId?: string): Promise<BackupResult> {
    const startTime = Date.now();
    const backupId = this.generateBackupId('config', tenantId);

    try {
      logger.info('Starting tenant config backup', { tenantId, backupId });

      // Fetch tenant data
      const tenants = tenantId
        ? await this.fetchTenant(tenantId)
        : await this.fetchAllTenants();

      if (tenants.length === 0) {
        throw new Error(`No tenants found${tenantId ? ` for ID: ${tenantId}` : ''}`);
      }

      // Backup each tenant
      const backupData: BackupData[] = [];
      for (const tenant of tenants) {
        const configBackup = await this.fetchTenantConfigData(tenant.id);
        backupData.push({
          version: this.version,
          type: 'config',
          tenantId: tenant.id,
          timestamp: new Date(),
          data: configBackup,
        });
      }

      // Serialize and compress
      const jsonData = JSON.stringify(backupData, null, 2);
      const compressed = await gzip(Buffer.from(jsonData, 'utf-8'));
      const checksum = this.calculateChecksum(compressed);

      // Save to file
      const filename = `${backupId}.json.gz`;
      const filepath = path.join(this.backupDir, 'config', filename);
      await fs.writeFile(filepath, compressed);

      // Record backup metadata
      await this.recordBackupMetadata({
        backupId,
        type: 'config',
        tenantId,
        size: compressed.length,
        createdAt: new Date(),
        checksum,
        compressed: true,
        location: filepath,
      });

      const duration = Date.now() - startTime;
      logger.info('Tenant config backup completed', {
        backupId,
        tenantId,
        size: compressed.length,
        duration,
      });

      return {
        backupId,
        type: 'config',
        tenantId,
        size: compressed.length,
        timestamp: new Date(),
        success: true,
        checksum,
      };
    } catch (error) {
      logger.error('Tenant config backup failed', { tenantId, backupId, error });
      await this.sendAlert('config_backup_failed', { tenantId, backupId, error });

      return {
        backupId,
        type: 'config',
        tenantId,
        size: 0,
        timestamp: new Date(),
        success: false,
        error: error instanceof Error ? error.message : String(error),
        checksum: '',
      };
    }
  }

  /**
   * Create a backup of audit logs and data
   */
  async backupAuditData(tenantId?: string): Promise<BackupResult> {
    const startTime = Date.now();
    const backupId = this.generateBackupId('audit', tenantId);

    try {
      logger.info('Starting audit data backup', { tenantId, backupId });

      // Fetch audit data
      const auditData = await this.fetchAuditData(tenantId);

      const backupData: BackupData = {
        version: this.version,
        type: 'audit',
        tenantId,
        timestamp: new Date(),
        data: auditData,
      };

      // Serialize and compress
      const jsonData = JSON.stringify(backupData, null, 2);
      const compressed = await gzip(Buffer.from(jsonData, 'utf-8'));
      const checksum = this.calculateChecksum(compressed);

      // Save to file
      const filename = `${backupId}.json.gz`;
      const filepath = path.join(this.backupDir, 'audit', filename);
      await fs.writeFile(filepath, compressed);

      // Record backup metadata
      await this.recordBackupMetadata({
        backupId,
        type: 'audit',
        tenantId,
        size: compressed.length,
        createdAt: new Date(),
        checksum,
        compressed: true,
        location: filepath,
      });

      const duration = Date.now() - startTime;
      logger.info('Audit data backup completed', {
        backupId,
        tenantId,
        size: compressed.length,
        duration,
      });

      return {
        backupId,
        type: 'audit',
        tenantId,
        size: compressed.length,
        timestamp: new Date(),
        success: true,
        checksum,
      };
    } catch (error) {
      logger.error('Audit data backup failed', { tenantId, backupId, error });
      await this.sendAlert('audit_backup_failed', { tenantId, backupId, error });

      return {
        backupId,
        type: 'audit',
        tenantId,
        size: 0,
        timestamp: new Date(),
        success: false,
        error: error instanceof Error ? error.message : String(error),
        checksum: '',
      };
    }
  }

  /**
   * Restore tenant configuration from backup
   */
  async restoreTenantConfig(tenantId: string, backupId: string): Promise<RestoreResult> {
    try {
      logger.info('Starting tenant config restore', { tenantId, backupId });

      // Validate backup
      const validation = await this.validateBackup(backupId);
      if (!validation.valid) {
        throw new Error(`Backup validation failed: ${validation.errors.join(', ')}`);
      }

      // Load backup data
      const metadata = await this.getBackupMetadata(backupId);
      if (!metadata) {
        throw new Error(`Backup not found: ${backupId}`);
      }

      const backupData = await this.loadBackupData(metadata);
      if (backupData.type !== 'config') {
        throw new Error(`Invalid backup type: ${backupData.type}, expected: config`);
      }

      // Find tenant data in backup
      const tenantBackups = Array.isArray(backupData.data) ? backupData.data : [backupData];
      const tenantData = tenantBackups.find(
        (b: BackupData) => b.tenantId === tenantId
      );

      if (!tenantData) {
        throw new Error(`Tenant ${tenantId} not found in backup ${backupId}`);
      }

      // Restore tenant configuration
      const restoredItems = await this.restoreTenantConfigData(
        tenantId,
        tenantData.data as TenantConfigBackup
      );

      logger.info('Tenant config restored', { tenantId, backupId, restoredItems });

      return {
        success: true,
        tenantId,
        backupId,
        restoredItems,
        timestamp: new Date(),
      };
    } catch (error) {
      logger.error('Tenant config restore failed', { tenantId, backupId, error });

      return {
        success: false,
        tenantId,
        backupId,
        restoredItems: 0,
        timestamp: new Date(),
        error: error instanceof Error ? error.message : String(error),
      };
    }
  }

  /**
   * Validate backup integrity
   */
  async validateBackup(backupId: string): Promise<ValidationResult> {
    const errors: string[] = [];

    try {
      // Get backup metadata
      const metadata = await this.getBackupMetadata(backupId);
      if (!metadata) {
        errors.push('Backup metadata not found');
        return {
          valid: false,
          backupId,
          checksumMatch: false,
          dataIntegrity: false,
          errors,
        };
      }

      // Check file exists
      try {
        await fs.access(metadata.location);
      } catch {
        errors.push('Backup file not found');
      }

      // Verify checksum
      const fileData = await fs.readFile(metadata.location);
      const actualChecksum = this.calculateChecksum(fileData);
      const checksumMatch = actualChecksum === metadata.checksum;

      if (!checksumMatch) {
        errors.push('Checksum mismatch');
      }

      // Validate data structure
      let dataIntegrity = false;
      try {
        const backupData = await this.loadBackupData(metadata);
        dataIntegrity = this.validateBackupStructure(backupData);
        if (!dataIntegrity) {
          errors.push('Invalid backup data structure');
        }
      } catch (error) {
        errors.push(`Data validation error: ${error instanceof Error ? error.message : String(error)}`);
      }

      const valid = errors.length === 0;

      logger.info('Backup validation completed', {
        backupId,
        valid,
        checksumMatch,
        dataIntegrity,
        errors,
      });

      return {
        valid,
        backupId,
        checksumMatch,
        dataIntegrity,
        errors,
      };
    } catch (error) {
      logger.error('Backup validation failed', { backupId, error });
      errors.push(error instanceof Error ? error.message : String(error));

      return {
        valid: false,
        backupId,
        checksumMatch: false,
        dataIntegrity: false,
        errors,
      };
    }
  }

  /**
   * List available backups
   */
  async listBackups(filter?: BackupFilter): Promise<BackupMetadata[]> {
    try {
      const conditions: string[] = [];
      const params: unknown[] = [];
      let paramIndex = 1;

      if (filter?.type) {
        conditions.push(`type = $${paramIndex}`);
        params.push(filter.type);
        paramIndex++;
      }

      if (filter?.tenantId) {
        conditions.push(`tenant_id = $${paramIndex}`);
        params.push(filter.tenantId);
        paramIndex++;
      }

      if (filter?.startDate) {
        conditions.push(`created_at >= $${paramIndex}`);
        params.push(filter.startDate);
        paramIndex++;
      }

      if (filter?.endDate) {
        conditions.push(`created_at <= $${paramIndex}`);
        params.push(filter.endDate);
        paramIndex++;
      }

      const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
      const limit = filter?.limit || 100;

      const sql = `
        SELECT backup_id, type, tenant_id, size, created_at, checksum, compressed, location
        FROM backups
        ${whereClause}
        ORDER BY created_at DESC
        LIMIT $${paramIndex}
      `;
      params.push(limit);

      const rows = await db.query<{
        backup_id: string;
        type: BackupType;
        tenant_id: string | null;
        size: number;
        created_at: Date;
        checksum: string;
        compressed: boolean;
        location: string;
      }>(sql, params);

      return rows.map((row) => ({
        backupId: row.backup_id,
        type: row.type,
        tenantId: row.tenant_id || undefined,
        size: row.size,
        createdAt: new Date(row.created_at),
        checksum: row.checksum,
        compressed: row.compressed,
        location: row.location,
      }));
    } catch (error) {
      logger.error('Failed to list backups', { filter, error });
      throw error;
    }
  }

  /**
   * Delete old backups based on retention policy
   */
  async cleanupOldBackups(retentionDays: number): Promise<number> {
    try {
      const cutoffDate = new Date();
      cutoffDate.setDate(cutoffDate.getDate() - retentionDays);

      // Get backups to delete
      const backupsToDelete = await db.query<{
        backup_id: string;
        location: string;
      }>(
        `SELECT backup_id, location FROM backups WHERE created_at < $1`,
        [cutoffDate]
      );

      let deletedCount = 0;

      // Delete files and database records
      for (const backup of backupsToDelete) {
        try {
          await fs.unlink(backup.location);
          await db.query(`DELETE FROM backups WHERE backup_id = $1`, [backup.backup_id]);
          deletedCount++;
        } catch (error) {
          logger.error('Failed to delete backup', { backupId: backup.backup_id, error });
        }
      }

      logger.info('Cleaned up old backups', {
        retentionDays,
        cutoffDate,
        deletedCount,
      });

      return deletedCount;
    } catch (error) {
      logger.error('Failed to cleanup old backups', { retentionDays, error });
      throw error;
    }
  }

  /**
   * Schedule automatic backups
   */
  async scheduleBackups(schedule: BackupSchedule): Promise<void> {
    this.alertChannel = schedule.alertChannel;

    // Note: In production, this would integrate with a job scheduler like node-cron
    // For now, we'll log the schedule configuration
    logger.info('Backup schedule configured', { schedule });
  }

  /**
   * Get backup status and statistics
   */
  async getBackupStatus(): Promise<BackupStatus> {
    try {
      const stats = await db.query<{
        type: BackupType;
        last_backup: Date;
        total_count: number;
        total_size: number;
        oldest_backup: Date;
        newest_backup: Date;
        failed_count: number;
      }>(
        `SELECT 
          type,
          MAX(created_at) as last_backup,
          COUNT(*) as total_count,
          SUM(size) as total_size,
          MIN(created_at) as oldest_backup,
          MAX(created_at) as newest_backup,
          SUM(CASE WHEN success = false THEN 1 ELSE 0 END) as failed_count
        FROM backups
        GROUP BY type`
      );

      const configStats = stats.find((s) => s.type === 'config');
      const auditStats = stats.find((s) => s.type === 'audit');

      const totalBackups = stats.reduce((sum, s) => sum + Number(s.total_count), 0);
      const totalSize = stats.reduce((sum, s) => sum + Number(s.total_size), 0);
      const failedBackups = stats.reduce((sum, s) => sum + Number(s.failed_count), 0);

      const allDates = stats.flatMap((s) => [s.oldest_backup, s.newest_backup]).filter((d): d is Date => d != null);
      const oldestBackup = allDates.length > 0 ? new Date(Math.min(...allDates.map((d) => d.getTime()))) : undefined;
      const newestBackup = allDates.length > 0 ? new Date(Math.max(...allDates.map((d) => d.getTime()))) : undefined;

      return {
        lastConfigBackup: configStats ? new Date(configStats.last_backup) : undefined,
        lastAuditBackup: auditStats ? new Date(auditStats.last_backup) : undefined,
        totalBackups,
        totalSize,
        oldestBackup,
        newestBackup,
        failedBackups,
      };
    } catch (error) {
      logger.error('Failed to get backup status', { error });
      throw error;
    }
  }

  // Private helper methods

  private generateBackupId(type: BackupType, tenantId?: string): string {
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const tenant = tenantId ? `_${tenantId}` : '_all';
    return `backup_${type}${tenant}_${timestamp}`;
  }

  private calculateChecksum(data: Buffer): string {
    return crypto.createHash('sha256').update(data).digest('hex');
  }

  private async fetchTenant(tenantId: string) {
    return db.query<{ id: string; name: string; status: string; created_at: Date }>(
      `SELECT id, name, status, created_at FROM tenants WHERE id = $1`,
      [tenantId]
    );
  }

  private async fetchAllTenants() {
    return db.query<{ id: string; name: string; status: string; created_at: Date }>(
      `SELECT id, name, status, created_at FROM tenants`
    );
  }

  private async fetchTenantConfigData(tenantId: string): Promise<TenantConfigBackup> {
    const [tenant] = await this.fetchTenant(tenantId);

    const configs = await db.query<{ key: string; value: string }>(
      `SELECT key, value FROM tenant_configs WHERE tenant_id = $1`,
      [tenantId]
    );

    const modules = await db.query<{ module_id: string; enabled: boolean; config: string }>(
      `SELECT module_id, enabled, config FROM tenant_modules WHERE tenant_id = $1`,
      [tenantId]
    );

    const permissions = await db.query<{
      resource_type: string;
      resource_id: string | null;
      action: string;
      role_id: string;
    }>(
      `SELECT resource_type, resource_id, action, role_id FROM permissions WHERE tenant_id = $1`,
      [tenantId]
    );

    const webhooks = await db.query<{
      url: string;
      events: string[];
      headers: string | null;
      enabled: boolean;
    }>(
      `SELECT url, events, headers, enabled FROM webhooks WHERE tenant_id = $1`,
      [tenantId]
    );

    return {
      tenant: {
        id: tenant.id,
        name: tenant.name,
        status: tenant.status,
        createdAt: tenant.created_at,
      },
      configs: configs.map((c) => ({
        key: c.key,
        value: typeof c.value === 'string' ? JSON.parse(c.value) : c.value,
      })),
      modules: modules.map((m) => ({
        moduleId: m.module_id,
        enabled: m.enabled,
        config: typeof m.config === 'string' ? JSON.parse(m.config) : m.config || {},
      })),
      permissions: permissions.map((p) => ({
        resourceType: p.resource_type,
        resourceId: p.resource_id || undefined,
        action: p.action,
        roleId: p.role_id,
      })),
      webhooks: webhooks.map((w) => ({
        url: w.url,
        events: w.events,
        headers: w.headers ? (typeof w.headers === 'string' ? JSON.parse(w.headers) : w.headers) : undefined,
        enabled: w.enabled,
      })),
    };
  }

  private async fetchAuditData(tenantId?: string): Promise<AuditDataBackup> {
    const logCondition = tenantId ? 'WHERE tenant_id = $1' : '';
    const logParams = tenantId ? [tenantId] : [];

    const logs = await db.query<{
      action_type: string;
      actor_id: string;
      target_id: string | null;
      details: string;
      result: string;
      timestamp: Date;
    }>(
      `SELECT action_type, actor_id, target_id, details, result, timestamp 
       FROM audit_logs ${logCondition}
       ORDER BY timestamp DESC`,
      logParams
    );

    const moderationActions = await db.query<{
      user_id: string;
      moderator_id: string | null;
      action_type: string;
      reason: string | null;
      confidence: number | null;
      timestamp: Date;
    }>(
      `SELECT user_id, moderator_id, action_type, reason, confidence, timestamp 
       FROM moderation_actions ${logCondition}
       ORDER BY timestamp DESC`,
      logParams
    );

    return {
      logs: logs.map((l) => ({
        actionType: l.action_type,
        actorId: l.actor_id,
        targetId: l.target_id || undefined,
        details: typeof l.details === 'string' ? JSON.parse(l.details) : l.details,
        result: l.result,
        timestamp: l.timestamp,
      })),
      moderationActions: moderationActions.map((m) => ({
        userId: m.user_id,
        moderatorId: m.moderator_id || undefined,
        actionType: m.action_type,
        reason: m.reason || undefined,
        confidence: m.confidence || undefined,
        timestamp: m.timestamp,
      })),
    };
  }

  private async restoreTenantConfigData(
    tenantId: string,
    configData: TenantConfigBackup
  ): Promise<number> {
    let restoredItems = 0;

    await db.transaction(async (client) => {
      // Restore tenant configs
      for (const config of configData.configs) {
        await client.query(
          `INSERT INTO tenant_configs (tenant_id, key, value, updated_at)
           VALUES ($1, $2, $3, NOW())
           ON CONFLICT (tenant_id, key) DO UPDATE SET value = $3, updated_at = NOW()`,
          [tenantId, config.key, JSON.stringify(config.value)]
        );
        restoredItems++;
      }

      // Restore modules
      for (const module of configData.modules) {
        await client.query(
          `INSERT INTO tenant_modules (tenant_id, module_id, enabled, config)
           VALUES ($1, $2, $3, $4)
           ON CONFLICT (tenant_id, module_id) DO UPDATE SET enabled = $3, config = $4`,
          [tenantId, module.moduleId, module.enabled, JSON.stringify(module.config)]
        );
        restoredItems++;
      }

      // Restore permissions (delete existing first)
      await client.query(`DELETE FROM permissions WHERE tenant_id = $1`, [tenantId]);
      for (const permission of configData.permissions) {
        await client.query(
          `INSERT INTO permissions (tenant_id, resource_type, resource_id, action, role_id)
           VALUES ($1, $2, $3, $4, $5)`,
          [tenantId, permission.resourceType, permission.resourceId, permission.action, permission.roleId]
        );
        restoredItems++;
      }

      // Restore webhooks (delete existing first)
      await client.query(`DELETE FROM webhooks WHERE tenant_id = $1`, [tenantId]);
      for (const webhook of configData.webhooks) {
        await client.query(
          `INSERT INTO webhooks (tenant_id, url, events, headers, enabled, created_at)
           VALUES ($1, $2, $3, $4, $5, NOW())`,
          [
            tenantId,
            webhook.url,
            webhook.events,
            webhook.headers ? JSON.stringify(webhook.headers) : null,
            webhook.enabled,
          ]
        );
        restoredItems++;
      }
    });

    return restoredItems;
  }

  private async recordBackupMetadata(metadata: BackupMetadata): Promise<void> {
    await db.query(
      `INSERT INTO backups (backup_id, type, tenant_id, size, created_at, checksum, compressed, location, success)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, true)`,
      [
        metadata.backupId,
        metadata.type,
        metadata.tenantId || null,
        metadata.size,
        metadata.createdAt,
        metadata.checksum,
        metadata.compressed,
        metadata.location,
      ]
    );
  }

  private async getBackupMetadata(backupId: string): Promise<BackupMetadata | null> {
    const rows = await db.query<{
      backup_id: string;
      type: BackupType;
      tenant_id: string | null;
      size: number;
      created_at: Date;
      checksum: string;
      compressed: boolean;
      location: string;
    }>(`SELECT * FROM backups WHERE backup_id = $1`, [backupId]);

    if (rows.length === 0) return null;

    const row = rows[0];
    return {
      backupId: row.backup_id,
      type: row.type,
      tenantId: row.tenant_id || undefined,
      size: row.size,
      createdAt: new Date(row.created_at),
      checksum: row.checksum,
      compressed: row.compressed,
      location: row.location,
    };
  }

  private async loadBackupData(metadata: BackupMetadata): Promise<BackupData> {
    const fileData = await fs.readFile(metadata.location);
    const decompressed = metadata.compressed ? await gunzip(fileData) : fileData;
    return JSON.parse(decompressed.toString('utf-8'));
  }

  private validateBackupStructure(backupData: BackupData): boolean {
    if (!backupData.version || !backupData.type || !backupData.timestamp) {
      return false;
    }

    if (backupData.type === 'config') {
      const data = backupData.data as TenantConfigBackup;
      return !!(data.tenant && data.configs && data.modules);
    }

    if (backupData.type === 'audit') {
      const data = backupData.data as AuditDataBackup;
      return !!(data.logs && data.moderationActions);
    }

    return false;
  }

  private async sendAlert(type: string, details: Record<string, unknown>): Promise<void> {
    logger.warn('Backup alert', { type, details, alertChannel: this.alertChannel });
    // In production, this would send a Discord message to the alert channel
  }
}

export default new BackupService();
