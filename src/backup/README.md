# Backup Service

The Backup Service provides automated backup and recovery capabilities for the Nero Discord Bot, ensuring data safety and disaster recovery.

## Features

- **Automated Backups**: Daily tenant configuration backups and weekly audit data backups
- **Configurable Retention**: Automatic cleanup of old backups based on retention policies
- **Integrity Validation**: Checksum verification and data structure validation
- **Restore Capabilities**: Restore tenant configurations from any valid backup
- **Failure Alerting**: Automatic alerts when backups fail
- **Compression**: Gzip compression to minimize storage requirements

## Usage

### Initialize the Service

```typescript
import backupService from './backup';

await backupService.initialize();
```

### Backup Tenant Configurations

```typescript
// Backup all tenants
const result = await backupService.backupTenantConfigs();

// Backup specific tenant
const result = await backupService.backupTenantConfigs('tenant-id');

console.log(`Backup created: ${result.backupId}`);
console.log(`Size: ${result.size} bytes`);
console.log(`Checksum: ${result.checksum}`);
```

### Backup Audit Data

```typescript
// Backup all audit data
const result = await backupService.backupAuditData();

// Backup audit data for specific tenant
const result = await backupService.backupAuditData('tenant-id');
```

### Restore Configuration

```typescript
const result = await backupService.restoreTenantConfig('tenant-id', 'backup-id');

if (result.success) {
  console.log(`Restored ${result.restoredItems} items`);
} else {
  console.error(`Restore failed: ${result.error}`);
}
```

### Validate Backup

```typescript
const validation = await backupService.validateBackup('backup-id');

if (validation.valid) {
  console.log('Backup is valid');
} else {
  console.error('Backup validation failed:', validation.errors);
}
```

### List Backups

```typescript
// List all backups
const backups = await backupService.listBackups();

// List with filters
const backups = await backupService.listBackups({
  type: 'config',
  tenantId: 'tenant-id',
  startDate: new Date('2024-01-01'),
  limit: 50,
});

backups.forEach((backup) => {
  console.log(`${backup.backupId} - ${backup.type} - ${backup.size} bytes`);
});
```

### Cleanup Old Backups

```typescript
// Delete backups older than 30 days
const deletedCount = await backupService.cleanupOldBackups(30);
console.log(`Deleted ${deletedCount} old backups`);
```

### Schedule Automatic Backups

```typescript
await backupService.scheduleBackups({
  dailyConfigBackup: true,
  weeklyAuditBackup: true,
  retentionDays: 30,
  alertChannel: 'channel-id', // Optional Discord channel for alerts
});
```

### Get Backup Status

```typescript
const status = await backupService.getBackupStatus();

console.log('Last config backup:', status.lastConfigBackup);
console.log('Last audit backup:', status.lastAuditBackup);
console.log('Total backups:', status.totalBackups);
console.log('Total size:', status.totalSize, 'bytes');
console.log('Failed backups:', status.failedBackups);
```

## Backup Types

### Config Backup

Includes:
- Tenant information (name, status)
- Tenant configurations (key-value pairs)
- Module configurations (enabled/disabled, settings)
- Permissions (roles, resources, actions)
- Webhooks (URLs, events, headers)

### Audit Backup

Includes:
- Audit logs (all actions, commands, errors)
- Moderation actions (warnings, bans, kicks)

## Backup Format

Backups are stored as compressed JSON files with the following structure:

```json
{
  "version": "1.0.0",
  "type": "config",
  "tenantId": "tenant-id",
  "timestamp": "2024-01-01T00:00:00.000Z",
  "data": {
    "tenant": { ... },
    "configs": [ ... ],
    "modules": [ ... ],
    "permissions": [ ... ],
    "webhooks": [ ... ]
  }
}
```

## Database Schema

The service requires a `backups` table:

```sql
CREATE TABLE backups (
  backup_id VARCHAR(255) PRIMARY KEY,
  type VARCHAR(50) NOT NULL,
  tenant_id UUID,
  size BIGINT NOT NULL,
  created_at TIMESTAMP DEFAULT NOW(),
  checksum VARCHAR(64) NOT NULL,
  compressed BOOLEAN DEFAULT true,
  location TEXT NOT NULL,
  success BOOLEAN DEFAULT true
);

CREATE INDEX idx_backups_type_created ON backups(type, created_at DESC);
CREATE INDEX idx_backups_tenant ON backups(tenant_id, created_at DESC);
```

## Error Handling

The service handles errors gracefully:

- Failed backups are logged and alerts are sent
- Validation errors are reported with detailed error messages
- Restore operations are transactional (all-or-nothing)
- File system errors are caught and logged

## Best Practices

1. **Regular Backups**: Schedule daily config backups and weekly audit backups
2. **Retention Policy**: Set appropriate retention days based on compliance requirements
3. **Validation**: Periodically validate backup integrity
4. **Test Restores**: Regularly test restore procedures in non-production environments
5. **Monitoring**: Monitor backup status and set up alerts for failures
6. **Storage**: Ensure adequate disk space for backup storage
7. **Security**: Protect backup files with appropriate file system permissions

## Integration with Scheduler

For automated backups, integrate with the Scheduler service:

```typescript
import scheduler from './scheduler';
import backupService from './backup';

// Schedule daily config backups at 2 AM
await scheduler.scheduleCommand('system', {
  command: 'backup:config',
  args: [],
  schedule: '0 2 * * *', // Cron expression
  recurring: true,
});

// Schedule weekly audit backups on Sundays at 3 AM
await scheduler.scheduleCommand('system', {
  command: 'backup:audit',
  args: [],
  schedule: '0 3 * * 0',
  recurring: true,
});
```

## Monitoring

Monitor backup health:

```typescript
// Check backup status regularly
const status = await backupService.getBackupStatus();

if (status.failedBackups > 0) {
  // Alert administrators
  console.error(`${status.failedBackups} backups have failed`);
}

// Check if backups are recent
const hoursSinceLastConfig = status.lastConfigBackup
  ? (Date.now() - status.lastConfigBackup.getTime()) / (1000 * 60 * 60)
  : Infinity;

if (hoursSinceLastConfig > 25) {
  // Alert: config backup is overdue
  console.warn('Config backup is overdue');
}
```

## Requirements Satisfied

This implementation satisfies the following requirements:

- **19.1**: Daily backup of tenant configurations
- **19.2**: Weekly backup of audit logs and data
- **19.3**: Configurable retention policy with automatic cleanup
- **19.4**: Restore capability for tenant configurations
- **19.5**: Alert system for backup failures
- **19.6**: Integrity validation with checksums
