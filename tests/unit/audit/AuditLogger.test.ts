import { AuditLogger } from '../../../src/audit/AuditLogger';
import {
  AuditAction,
  CommandExecution,
  LogQuery,
} from '../../../src/audit/interfaces/IAuditLogger';
import db from '../../../src/database/client';

jest.mock('../../../src/database/client');
jest.mock('../../../src/utils/logger');

describe('AuditLogger', () => {
  let auditLogger: AuditLogger;
  const mockTenantId = 'tenant-123';

  beforeEach(() => {
    auditLogger = new AuditLogger();
    jest.clearAllMocks();
  });

  describe('logAction', () => {
    it('should log an action successfully', async () => {
      const action: AuditAction = {
        type: 'moderation',
        actor: 'user-123',
        target: 'user-456',
        details: { reason: 'spam', action: 'warn' },
        result: 'success',
      };

      (db.query as jest.Mock).mockResolvedValue([]);

      await auditLogger.logAction(mockTenantId, action);

      expect(db.query).toHaveBeenCalledWith(
        expect.stringContaining('INSERT INTO audit_logs'),
        expect.arrayContaining([
          mockTenantId,
          'moderation',
          'user-123',
          'user-456',
          expect.any(String),
          'success',
          expect.any(Date),
        ])
      );
    });

    it('should log action without target', async () => {
      const action: AuditAction = {
        type: 'system',
        actor: 'system',
        details: { event: 'startup' },
        result: 'success',
      };

      (db.query as jest.Mock).mockResolvedValue([]);

      await auditLogger.logAction(mockTenantId, action);

      expect(db.query).toHaveBeenCalledWith(
        expect.stringContaining('INSERT INTO audit_logs'),
        expect.arrayContaining([
          mockTenantId,
          'system',
          'system',
          null,
          expect.any(String),
          'success',
          expect.any(Date),
        ])
      );
    });

    it('should use provided timestamp', async () => {
      const customTimestamp = new Date('2024-01-01T00:00:00Z');
      const action: AuditAction = {
        type: 'command',
        actor: 'user-123',
        details: { command: 'test' },
        result: 'success',
        timestamp: customTimestamp,
      };

      (db.query as jest.Mock).mockResolvedValue([]);

      await auditLogger.logAction(mockTenantId, action);

      expect(db.query).toHaveBeenCalledWith(
        expect.any(String),
        expect.arrayContaining([customTimestamp])
      );
    });

    it('should throw error if database query fails', async () => {
      const action: AuditAction = {
        type: 'error',
        actor: 'system',
        details: {},
        result: 'failure',
      };

      (db.query as jest.Mock).mockRejectedValue(new Error('Database error'));

      await expect(auditLogger.logAction(mockTenantId, action)).rejects.toThrow('Database error');
    });
  });

  describe('logError', () => {
    it('should log error with stack trace', async () => {
      const error = new Error('Test error');
      const context = { module: 'test', operation: 'testOp' };

      (db.query as jest.Mock).mockResolvedValue([]);

      await auditLogger.logError(mockTenantId, error, context);

      expect(db.query).toHaveBeenCalledWith(
        expect.stringContaining('INSERT INTO audit_logs'),
        expect.arrayContaining([
          mockTenantId,
          'error',
          'system',
          null,
          expect.stringContaining('Test error'),
          'failure',
          expect.any(Date),
        ])
      );
    });

    it('should log error without context', async () => {
      const error = new Error('Test error');

      (db.query as jest.Mock).mockResolvedValue([]);

      await auditLogger.logError(mockTenantId, error);

      expect(db.query).toHaveBeenCalledWith(
        expect.stringContaining('INSERT INTO audit_logs'),
        expect.arrayContaining([
          mockTenantId,
          'error',
          'system',
          null,
          expect.any(String),
          'failure',
          expect.any(Date),
        ])
      );
    });

    it('should not throw if logging fails', async () => {
      const error = new Error('Test error');

      (db.query as jest.Mock).mockRejectedValue(new Error('Database error'));

      await expect(auditLogger.logError(mockTenantId, error)).resolves.not.toThrow();
    });
  });

  describe('logCommand', () => {
    it('should log command execution successfully', async () => {
      const command: CommandExecution = {
        commandName: 'ban',
        args: ['@user', 'spam'],
        userId: 'user-123',
        channelId: 'channel-456',
        guildId: 'guild-789',
        result: 'success',
        executionTime: 150,
      };

      (db.query as jest.Mock).mockResolvedValue([]);

      await auditLogger.logCommand(mockTenantId, command);

      expect(db.query).toHaveBeenCalledWith(
        expect.stringContaining('INSERT INTO audit_logs'),
        expect.arrayContaining([
          mockTenantId,
          'command',
          'user-123',
          'channel-456',
          expect.stringContaining('ban'),
          'success',
          expect.any(Date),
        ])
      );
    });

    it('should log failed command with error', async () => {
      const command: CommandExecution = {
        commandName: 'kick',
        args: ['@user'],
        userId: 'user-123',
        channelId: 'channel-456',
        result: 'failure',
        executionTime: 50,
        error: 'Permission denied',
      };

      (db.query as jest.Mock).mockResolvedValue([]);

      await auditLogger.logCommand(mockTenantId, command);

      expect(db.query).toHaveBeenCalledWith(
        expect.stringContaining('INSERT INTO audit_logs'),
        expect.arrayContaining([
          mockTenantId,
          'command',
          'user-123',
          'channel-456',
          expect.stringContaining('Permission denied'),
          'failure',
          expect.any(Date),
        ])
      );
    });
  });

  describe('queryLogs', () => {
    it('should query logs with all filters', async () => {
      const query: LogQuery = {
        startDate: new Date('2024-01-01'),
        endDate: new Date('2024-01-31'),
        actionTypes: ['moderation', 'command'],
        actorId: 'user-123',
        targetId: 'user-456',
        result: 'success',
        limit: 50,
        offset: 10,
      };

      const mockRows = [
        {
          id: 'log-1',
          tenant_id: mockTenantId,
          action_type: 'moderation',
          actor_id: 'user-123',
          target_id: 'user-456',
          details: JSON.stringify({ action: 'warn' }),
          result: 'success',
          timestamp: new Date('2024-01-15'),
        },
      ];

      (db.query as jest.Mock).mockResolvedValue(mockRows);

      const result = await auditLogger.queryLogs(mockTenantId, query);

      expect(db.query).toHaveBeenCalledWith(
        expect.stringContaining('SELECT'),
        expect.arrayContaining([
          mockTenantId,
          query.startDate,
          query.endDate,
          query.actionTypes,
          query.actorId,
          query.targetId,
          query.result,
          50,
          10,
        ])
      );

      expect(result).toHaveLength(1);
      expect(result[0]).toMatchObject({
        id: 'log-1',
        tenantId: mockTenantId,
        actionType: 'moderation',
        actorId: 'user-123',
        targetId: 'user-456',
        result: 'success',
      });
      expect(result[0].details).toEqual({ action: 'warn' });
    });

    it('should query logs with minimal filters', async () => {
      const query: LogQuery = {};

      (db.query as jest.Mock).mockResolvedValue([]);

      await auditLogger.queryLogs(mockTenantId, query);

      expect(db.query).toHaveBeenCalledWith(
        expect.stringContaining('WHERE tenant_id = $1'),
        expect.arrayContaining([mockTenantId, 100, 0])
      );
    });

    it('should apply default limit and offset', async () => {
      const query: LogQuery = {};

      (db.query as jest.Mock).mockResolvedValue([]);

      await auditLogger.queryLogs(mockTenantId, query);

      expect(db.query).toHaveBeenCalledWith(expect.any(String), expect.arrayContaining([100, 0]));
    });

    it('should handle logs without target', async () => {
      const mockRows = [
        {
          id: 'log-1',
          tenant_id: mockTenantId,
          action_type: 'system',
          actor_id: 'system',
          target_id: null,
          details: JSON.stringify({ event: 'startup' }),
          result: 'success',
          timestamp: new Date(),
        },
      ];

      (db.query as jest.Mock).mockResolvedValue(mockRows);

      const result = await auditLogger.queryLogs(mockTenantId, {});

      expect(result[0].targetId).toBeUndefined();
    });
  });

  describe('exportLogs', () => {
    const mockLogs = [
      {
        id: 'log-1',
        tenantId: mockTenantId,
        actionType: 'moderation' as const,
        actorId: 'user-123',
        targetId: 'user-456',
        details: { action: 'warn', reason: 'spam' },
        result: 'success' as const,
        timestamp: new Date('2024-01-15T10:00:00Z'),
      },
      {
        id: 'log-2',
        tenantId: mockTenantId,
        actionType: 'command' as const,
        actorId: 'user-789',
        details: { command: 'ban' },
        result: 'failure' as const,
        timestamp: new Date('2024-01-16T11:00:00Z'),
      },
    ];

    beforeEach(() => {
      (db.query as jest.Mock).mockResolvedValue(
        mockLogs.map((log) => ({
          id: log.id,
          tenant_id: log.tenantId,
          action_type: log.actionType,
          actor_id: log.actorId,
          target_id: log.targetId || null,
          details: JSON.stringify(log.details),
          result: log.result,
          timestamp: log.timestamp,
        }))
      );
    });

    it('should export logs as JSON', async () => {
      const result = await auditLogger.exportLogs(mockTenantId, {}, 'json');

      const parsed = JSON.parse(result);
      expect(parsed).toHaveLength(2);
      expect(parsed[0]).toMatchObject({
        id: 'log-1',
        actionType: 'moderation',
        actorId: 'user-123',
      });
    });

    it('should export logs as CSV', async () => {
      const result = await auditLogger.exportLogs(mockTenantId, {}, 'csv');

      const lines = result.split('\n');
      expect(lines[0]).toContain('id,tenantId,actionType');
      expect(lines[1]).toContain('log-1');
      expect(lines[1]).toContain('moderation');
      expect(lines[2]).toContain('log-2');
      expect(lines[2]).toContain('command');
    });

    it('should escape CSV values with commas', async () => {
      const mockLogsWithCommas = [
        {
          id: 'log-1',
          tenant_id: mockTenantId,
          action_type: 'moderation',
          actor_id: 'user-123',
          target_id: null,
          details: JSON.stringify({ reason: 'spam, harassment' }),
          result: 'success',
          timestamp: new Date(),
        },
      ];

      (db.query as jest.Mock).mockResolvedValue(mockLogsWithCommas);

      const result = await auditLogger.exportLogs(mockTenantId, {}, 'csv');

      expect(result).toContain('"spam, harassment"');
    });

    it('should handle empty logs for CSV export', async () => {
      (db.query as jest.Mock).mockResolvedValue([]);

      const result = await auditLogger.exportLogs(mockTenantId, {}, 'csv');

      expect(result).toBe('id,tenantId,actionType,actorId,targetId,result,timestamp,details\n');
    });
  });

  describe('cleanupOldLogs', () => {
    it('should delete logs older than retention period', async () => {
      const retentionDays = 90;
      const mockDeletedLogs = [{ id: 'log-1' }, { id: 'log-2' }, { id: 'log-3' }];

      (db.query as jest.Mock).mockResolvedValue(mockDeletedLogs);

      const result = await auditLogger.cleanupOldLogs(mockTenantId, retentionDays);

      expect(db.query).toHaveBeenCalledWith(
        expect.stringContaining('DELETE FROM audit_logs'),
        expect.arrayContaining([mockTenantId, expect.any(Date)])
      );

      expect(result).toBe(3);
    });

    it('should calculate correct cutoff date', async () => {
      const retentionDays = 30;
      const now = new Date('2024-02-15T00:00:00Z');
      jest.useFakeTimers();
      jest.setSystemTime(now);

      (db.query as jest.Mock).mockResolvedValue([]);

      await auditLogger.cleanupOldLogs(mockTenantId, retentionDays);

      const expectedCutoff = new Date('2024-01-16T00:00:00Z');

      expect(db.query).toHaveBeenCalledWith(
        expect.any(String),
        expect.arrayContaining([mockTenantId, expectedCutoff])
      );

      jest.useRealTimers();
    });

    it('should return 0 if no logs deleted', async () => {
      (db.query as jest.Mock).mockResolvedValue([]);

      const result = await auditLogger.cleanupOldLogs(mockTenantId, 90);

      expect(result).toBe(0);
    });

    it('should throw error if cleanup fails', async () => {
      (db.query as jest.Mock).mockRejectedValue(new Error('Database error'));

      await expect(auditLogger.cleanupOldLogs(mockTenantId, 90)).rejects.toThrow('Database error');
    });
  });
});
