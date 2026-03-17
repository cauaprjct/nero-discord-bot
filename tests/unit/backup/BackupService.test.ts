import { BackupService } from '../../../src/backup/BackupService';
import db from '../../../src/database/client';
import * as fs from 'fs/promises';
import * as path from 'path';

jest.mock('../../../src/database/client');
jest.mock('fs/promises');
jest.mock('../../../src/utils/logger');

describe('BackupService', () => {
  let backupService: BackupService;
  const testBackupDir = './test-backups';

  beforeEach(() => {
    backupService = new BackupService(testBackupDir);
    jest.clearAllMocks();
    jest.restoreAllMocks();
  });

  describe('initialize', () => {
    it('should create backup directories', async () => {
      (fs.mkdir as jest.Mock).mockResolvedValue(undefined);

      await backupService.initialize();

      expect(fs.mkdir).toHaveBeenCalledWith(testBackupDir, { recursive: true });
      expect(fs.mkdir).toHaveBeenCalledWith(path.join(testBackupDir, 'config'), {
        recursive: true,
      });
      expect(fs.mkdir).toHaveBeenCalledWith(path.join(testBackupDir, 'audit'), {
        recursive: true,
      });
    });

    it('should throw error if directory creation fails', async () => {
      const error = new Error('Permission denied');
      (fs.mkdir as jest.Mock).mockRejectedValue(error);

      await expect(backupService.initialize()).rejects.toThrow('Permission denied');
    });
  });

  describe('backupTenantConfigs', () => {
    const mockTenant = {
      id: 'tenant-1',
      name: 'Test Tenant',
      status: 'active',
      created_at: new Date(),
    };

    const mockConfigs = [
      { key: 'prefix', value: JSON.stringify({ value: '!' }) },
    ];

    const mockModules = [
      { module_id: 'ai', enabled: true, config: JSON.stringify({}) },
    ];

    beforeEach(() => {
      (db.query as jest.Mock)
        .mockResolvedValueOnce([mockTenant]) // fetchTenant
        .mockResolvedValueOnce(mockConfigs) // configs
        .mockResolvedValueOnce(mockModules) // modules
        .mockResolvedValueOnce([]) // permissions
        .mockResolvedValueOnce([]) // webhooks
        .mockResolvedValueOnce([]); // recordBackupMetadata

      (fs.writeFile as jest.Mock).mockResolvedValue(undefined);
    });

    it('should create backup for specific tenant', async () => {
      const result = await backupService.backupTenantConfigs('tenant-1');

      expect(result.success).toBe(true);
      expect(result.type).toBe('config');
      expect(result.tenantId).toBe('tenant-1');
      expect(result.backupId).toContain('backup_config_tenant-1');
      expect(result.checksum).toBeTruthy();
      expect(fs.writeFile).toHaveBeenCalled();
    });

    it('should create backup for all tenants', async () => {
      (db.query as jest.Mock)
        .mockResolvedValueOnce([mockTenant, { ...mockTenant, id: 'tenant-2' }]) // fetchAllTenants
        .mockResolvedValueOnce(mockConfigs) // tenant-1 configs
        .mockResolvedValueOnce(mockModules)
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce(mockConfigs) // tenant-2 configs
        .mockResolvedValueOnce(mockModules)
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([]); // recordBackupMetadata

      const result = await backupService.backupTenantConfigs();

      expect(result.success).toBe(true);
      expect(result.tenantId).toBeUndefined();
      expect(result.backupId).toContain('backup_config_all');
    });

    it('should handle backup failure', async () => {
      (db.query as jest.Mock).mockReset();
      (db.query as jest.Mock).mockRejectedValueOnce(new Error('Database error'));

      const result = await backupService.backupTenantConfigs('tenant-1');

      expect(result.success).toBe(false);
      expect(result.error).toBe('Database error');
    });

    it('should throw error if no tenants found', async () => {
      (db.query as jest.Mock).mockReset();
      (db.query as jest.Mock).mockResolvedValueOnce([]);

      const result = await backupService.backupTenantConfigs('tenant-1');

      expect(result.success).toBe(false);
      expect(result.error).toContain('No tenants found');
    });
  });

  describe('backupAuditData', () => {
    const mockLogs = [
      {
        action_type: 'command',
        actor_id: 'user-1',
        target_id: 'channel-1',
        details: JSON.stringify({ command: 'test' }),
        result: 'success',
        timestamp: new Date(),
      },
    ];

    const mockModerationActions = [
      {
        user_id: 'user-1',
        moderator_id: 'mod-1',
        action_type: 'warn',
        reason: 'spam',
        confidence: 0.95,
        timestamp: new Date(),
      },
    ];

    beforeEach(() => {
      (db.query as jest.Mock)
        .mockResolvedValueOnce(mockLogs) // audit logs
        .mockResolvedValueOnce(mockModerationActions) // moderation actions
        .mockResolvedValueOnce([]); // recordBackupMetadata

      (fs.writeFile as jest.Mock).mockResolvedValue(undefined);
    });

    it('should create audit data backup', async () => {
      const result = await backupService.backupAuditData();

      expect(result.success).toBe(true);
      expect(result.type).toBe('audit');
      expect(result.backupId).toContain('backup_audit_all');
      expect(fs.writeFile).toHaveBeenCalled();
    });

    it('should create audit data backup for specific tenant', async () => {
      const result = await backupService.backupAuditData('tenant-1');

      expect(result.success).toBe(true);
      expect(result.tenantId).toBe('tenant-1');
      expect(result.backupId).toContain('backup_audit_tenant-1');
    });

    it('should handle backup failure', async () => {
      (db.query as jest.Mock).mockReset();
      (db.query as jest.Mock).mockRejectedValueOnce(new Error('Database error'));

      const result = await backupService.backupAuditData();

      expect(result.success).toBe(false);
      expect(result.error).toBe('Database error');
    });
  });

  describe('validateBackup', () => {
    const mockMetadata = {
      backupId: 'backup-1',
      type: 'config' as const,
      size: 1024,
      createdAt: new Date(),
      checksum: 'abc123',
      compressed: true,
      location: '/path/to/backup.json.gz',
    };

    it('should validate backup successfully', async () => {
      const mockData = Buffer.from('test data');
      (db.query as jest.Mock).mockResolvedValueOnce([
        {
          backup_id: mockMetadata.backupId,
          type: mockMetadata.type,
          tenant_id: null,
          size: mockMetadata.size,
          created_at: mockMetadata.createdAt,
          checksum: mockMetadata.checksum,
          compressed: mockMetadata.compressed,
          location: mockMetadata.location,
        },
      ]);
      (fs.access as jest.Mock).mockResolvedValue(undefined);
      (fs.readFile as jest.Mock).mockResolvedValue(mockData);

      // Mock gunzip and JSON parse
      const mockBackupData = {
        version: '1.0.0',
        type: 'config',
        timestamp: new Date(),
        data: {
          tenant: { id: 'tenant-1', name: 'Test', status: 'active', createdAt: new Date() },
          configs: [],
          modules: [],
          permissions: [],
          webhooks: [],
        },
      };

      jest.spyOn(JSON, 'parse').mockReturnValue(mockBackupData);

      const result = await backupService.validateBackup('backup-1');

      expect(result.backupId).toBe('backup-1');
      expect(fs.access).toHaveBeenCalled();
      expect(fs.readFile).toHaveBeenCalled();
    });

    it('should fail validation if backup not found', async () => {
      (db.query as jest.Mock).mockReset();
      (db.query as jest.Mock).mockResolvedValue([]);

      const result = await backupService.validateBackup('backup-1');

      expect(result.valid).toBe(false);
      expect(result.errors).toContain('Backup metadata not found');
    });

    it('should fail validation if file not found', async () => {
      (db.query as jest.Mock).mockResolvedValueOnce([
        {
          backup_id: mockMetadata.backupId,
          type: mockMetadata.type,
          tenant_id: null,
          size: mockMetadata.size,
          created_at: mockMetadata.createdAt,
          checksum: mockMetadata.checksum,
          compressed: mockMetadata.compressed,
          location: mockMetadata.location,
        },
      ]);
      (fs.access as jest.Mock).mockRejectedValueOnce(new Error('File not found'));
      (fs.readFile as jest.Mock).mockRejectedValueOnce(new Error('File not found'));

      const result = await backupService.validateBackup('backup-1');

      expect(result.valid).toBe(false);
      expect(result.errors.some((e) => e.includes('file') || e.includes('File'))).toBe(true);
    });
  });

  describe('listBackups', () => {
    const mockBackups = [
      {
        backup_id: 'backup-1',
        type: 'config',
        tenant_id: 'tenant-1',
        size: 1024,
        created_at: new Date(),
        checksum: 'abc123',
        compressed: true,
        location: '/path/to/backup1.json.gz',
      },
      {
        backup_id: 'backup-2',
        type: 'audit',
        tenant_id: null,
        size: 2048,
        created_at: new Date(),
        checksum: 'def456',
        compressed: true,
        location: '/path/to/backup2.json.gz',
      },
    ];

    it('should list all backups', async () => {
      (db.query as jest.Mock).mockReset();
      (db.query as jest.Mock).mockResolvedValueOnce(mockBackups);

      const result = await backupService.listBackups();

      expect(result).toHaveLength(2);
      expect(result[0].backupId).toBe('backup-1');
      expect(result[1].backupId).toBe('backup-2');
    });

    it('should filter backups by type', async () => {
      (db.query as jest.Mock).mockReset();
      (db.query as jest.Mock).mockResolvedValueOnce([mockBackups[0]]);

      const result = await backupService.listBackups({ type: 'config' });

      expect(result).toHaveLength(1);
      expect(result[0].type).toBe('config');
    });

    it('should filter backups by tenant', async () => {
      (db.query as jest.Mock).mockReset();
      (db.query as jest.Mock).mockResolvedValueOnce([mockBackups[0]]);

      const result = await backupService.listBackups({ tenantId: 'tenant-1' });

      expect(result).toHaveLength(1);
      expect(result[0].tenantId).toBe('tenant-1');
    });
  });

  describe('cleanupOldBackups', () => {
    it('should delete old backups', async () => {
      const mockOldBackups = [
        { backup_id: 'backup-1', location: '/path/to/backup1.json.gz' },
        { backup_id: 'backup-2', location: '/path/to/backup2.json.gz' },
      ];

      (db.query as jest.Mock).mockReset();
      (db.query as jest.Mock)
        .mockResolvedValueOnce(mockOldBackups) // SELECT old backups
        .mockResolvedValue([]); // DELETE queries (called twice)

      (fs.unlink as jest.Mock).mockResolvedValue(undefined);

      const deletedCount = await backupService.cleanupOldBackups(30);

      expect(deletedCount).toBe(2);
      expect(fs.unlink).toHaveBeenCalledTimes(2);
      // db.query is called 3 times: 1 SELECT + 2 DELETEs
      expect(db.query).toHaveBeenCalledTimes(3);
    });

    it('should handle file deletion errors gracefully', async () => {
      const mockOldBackups = [
        { backup_id: 'backup-1', location: '/path/to/backup1.json.gz' },
      ];

      (db.query as jest.Mock).mockReset();
      (db.query as jest.Mock).mockResolvedValueOnce(mockOldBackups);
      (fs.unlink as jest.Mock).mockRejectedValueOnce(new Error('File not found'));

      const deletedCount = await backupService.cleanupOldBackups(30);

      expect(deletedCount).toBe(0);
    });
  });

  describe('getBackupStatus', () => {
    it('should return backup status', async () => {
      const mockStats = [
        {
          type: 'config',
          last_backup: new Date('2024-01-15'),
          total_count: 10,
          total_size: 10240,
          oldest_backup: new Date('2024-01-01'),
          newest_backup: new Date('2024-01-15'),
          failed_count: 1,
        },
        {
          type: 'audit',
          last_backup: new Date('2024-01-14'),
          total_count: 5,
          total_size: 5120,
          oldest_backup: new Date('2024-01-01'),
          newest_backup: new Date('2024-01-14'),
          failed_count: 0,
        },
      ];

      (db.query as jest.Mock).mockReset();
      (db.query as jest.Mock).mockResolvedValueOnce(mockStats);

      const status = await backupService.getBackupStatus();

      expect(status.lastConfigBackup).toEqual(new Date('2024-01-15'));
      expect(status.lastAuditBackup).toEqual(new Date('2024-01-14'));
      expect(status.totalBackups).toBe(15);
      expect(status.totalSize).toBe(15360);
      expect(status.failedBackups).toBe(1);
    });

    it('should handle empty backup status', async () => {
      (db.query as jest.Mock).mockResolvedValue([]);

      const status = await backupService.getBackupStatus();

      expect(status.lastConfigBackup).toBeUndefined();
      expect(status.lastAuditBackup).toBeUndefined();
      expect(status.totalBackups).toBe(0);
      expect(status.totalSize).toBe(0);
      expect(status.failedBackups).toBe(0);
    });
  });

  describe('restoreTenantConfig', () => {
    it('should restore tenant configuration', async () => {
      const mockBackupData = {
        version: '1.0.0',
        type: 'config' as const,
        tenantId: 'tenant-1',
        timestamp: '2024-01-01T00:00:00.000Z',
        data: {
          tenant: { id: 'tenant-1', name: 'Test', status: 'active', createdAt: '2024-01-01T00:00:00.000Z' },
          configs: [{ key: 'prefix', value: { value: '!' } }],
          modules: [{ moduleId: 'ai', enabled: true, config: {} }],
          permissions: [],
          webhooks: [],
        },
      };

      // Build the file buffer and compute the real checksum
      const fileBuffer = Buffer.from(JSON.stringify(mockBackupData), 'utf-8');
      const crypto = require('crypto');
      const realChecksum = crypto.createHash('sha256').update(fileBuffer).digest('hex');

      const mockMetadataRow = {
        backup_id: 'backup-1',
        type: 'config',
        tenant_id: 'tenant-1',
        size: fileBuffer.length,
        created_at: new Date(),
        checksum: realChecksum,
        compressed: false,
        location: '/path/to/backup.json',
      };

      // Mock db.query: called twice by getBackupMetadata (once in validateBackup, once in restoreTenantConfig)
      (db.query as jest.Mock).mockReset();
      (db.query as jest.Mock)
        .mockResolvedValueOnce([mockMetadataRow])   // validateBackup → getBackupMetadata
        .mockResolvedValueOnce([mockMetadataRow]);   // restoreTenantConfig → getBackupMetadata

      (fs.access as jest.Mock).mockResolvedValue(undefined);
      (fs.readFile as jest.Mock).mockResolvedValue(fileBuffer);

      // Mock transaction
      const mockClient = {
        query: jest.fn().mockResolvedValue([]),
      };
      (db.transaction as jest.Mock).mockImplementation(async (callback) => {
        return callback(mockClient);
      });

      const result = await backupService.restoreTenantConfig('tenant-1', 'backup-1');

      expect(result.success).toBe(true);
      expect(result.tenantId).toBe('tenant-1');
      expect(result.backupId).toBe('backup-1');
      expect(result.restoredItems).toBeGreaterThan(0);
    });

    it('should fail if backup validation fails', async () => {
      (db.query as jest.Mock).mockResolvedValueOnce([]);

      const result = await backupService.restoreTenantConfig('tenant-1', 'backup-1');

      expect(result.success).toBe(false);
      expect(result.error).toContain('validation failed');
    });
  });
});
