import {
  IAuditLogger,
  AuditAction,
  CommandExecution,
  LogQuery,
  AuditLog,
  ActionType,
} from './interfaces/IAuditLogger';
import db from '../database/client';
import logger from '../utils/logger';

/**
 * AuditLogger Implementation
 *
 * Provides comprehensive audit logging with support for:
 * - Action logging (moderation, commands, errors, etc.)
 * - Flexible querying with filters
 * - Export to JSON and CSV formats
 * - Configurable log retention
 */
export class AuditLogger implements IAuditLogger {
  /**
   * Log a general action
   */
  async logAction(tenantId: string, action: AuditAction): Promise<void> {
    try {
      const timestamp = action.timestamp || new Date();

      await db.query(
        `INSERT INTO audit_logs (tenant_id, action_type, actor_id, target_id, details, result, timestamp)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [
          tenantId,
          action.type,
          action.actor,
          action.target || null,
          JSON.stringify(action.details),
          action.result,
          timestamp,
        ]
      );

      logger.debug('Action logged', {
        tenantId,
        type: action.type,
        actor: action.actor,
        result: action.result,
      });
    } catch (error) {
      logger.error('Failed to log action', { tenantId, action, error });
      throw error;
    }
  }

  /**
   * Log an error with context
   */
  async logError(tenantId: string, error: Error, context?: Record<string, unknown>): Promise<void> {
    try {
      const action: AuditAction = {
        type: 'error',
        actor: 'system',
        details: {
          errorName: error.name,
          errorMessage: error.message,
          errorStack: error.stack,
          context: context || {},
        },
        result: 'failure',
        timestamp: new Date(),
      };

      await this.logAction(tenantId, action);
    } catch (logError) {
      // Fallback to console if database logging fails
      logger.error('Failed to log error to database', {
        tenantId,
        originalError: error,
        logError,
      });
    }
  }

  /**
   * Log a command execution
   */
  async logCommand(tenantId: string, command: CommandExecution): Promise<void> {
    try {
      const action: AuditAction = {
        type: 'command',
        actor: command.userId,
        target: command.channelId,
        details: {
          commandName: command.commandName,
          args: command.args,
          guildId: command.guildId,
          executionTime: command.executionTime,
          error: command.error,
        },
        result: command.result,
        timestamp: command.timestamp || new Date(),
      };

      await this.logAction(tenantId, action);
    } catch (error) {
      logger.error('Failed to log command', { tenantId, command, error });
      throw error;
    }
  }

  /**
   * Query logs with filters
   */
  async queryLogs(tenantId: string, query: LogQuery): Promise<AuditLog[]> {
    try {
      const conditions: string[] = ['tenant_id = $1'];
      const params: unknown[] = [tenantId];
      let paramIndex = 2;

      // Build WHERE clause based on query filters
      if (query.startDate) {
        conditions.push(`timestamp >= $${paramIndex}`);
        params.push(query.startDate);
        paramIndex++;
      }

      if (query.endDate) {
        conditions.push(`timestamp <= $${paramIndex}`);
        params.push(query.endDate);
        paramIndex++;
      }

      if (query.actionTypes && query.actionTypes.length > 0) {
        conditions.push(`action_type = ANY($${paramIndex})`);
        params.push(query.actionTypes);
        paramIndex++;
      }

      if (query.actorId) {
        conditions.push(`actor_id = $${paramIndex}`);
        params.push(query.actorId);
        paramIndex++;
      }

      if (query.targetId) {
        conditions.push(`target_id = $${paramIndex}`);
        params.push(query.targetId);
        paramIndex++;
      }

      if (query.result) {
        conditions.push(`result = $${paramIndex}`);
        params.push(query.result);
        paramIndex++;
      }

      const whereClause = conditions.join(' AND ');
      const limit = query.limit || 100;
      const offset = query.offset || 0;

      const sql = `
        SELECT id, tenant_id, action_type, actor_id, target_id, details, result, timestamp
        FROM audit_logs
        WHERE ${whereClause}
        ORDER BY timestamp DESC
        LIMIT $${paramIndex} OFFSET $${paramIndex + 1}
      `;

      params.push(limit, offset);

      const rows = await db.query<{
        id: string;
        tenant_id: string;
        action_type: ActionType;
        actor_id: string;
        target_id: string | null;
        details: string;
        result: 'success' | 'failure';
        timestamp: Date;
      }>(sql, params);

      return rows.map((row) => ({
        id: row.id,
        tenantId: row.tenant_id,
        actionType: row.action_type,
        actorId: row.actor_id,
        targetId: row.target_id || undefined,
        details:
          typeof row.details === 'string'
            ? (JSON.parse(row.details) as Record<string, unknown>)
            : (row.details as Record<string, unknown>),
        result: row.result,
        timestamp: new Date(row.timestamp),
      }));
    } catch (error) {
      logger.error('Failed to query logs', { tenantId, query, error });
      throw error;
    }
  }

  /**
   * Export logs in specified format
   */
  async exportLogs(tenantId: string, query: LogQuery, format: 'json' | 'csv'): Promise<string> {
    try {
      const logs = await this.queryLogs(tenantId, query);

      if (format === 'json') {
        return this.exportAsJson(logs);
      } else {
        return this.exportAsCsv(logs);
      }
    } catch (error) {
      logger.error('Failed to export logs', { tenantId, query, format, error });
      throw error;
    }
  }

  /**
   * Clean up old logs based on retention policy
   */
  async cleanupOldLogs(tenantId: string, retentionDays: number): Promise<number> {
    try {
      const cutoffDate = new Date();
      cutoffDate.setDate(cutoffDate.getDate() - retentionDays);

      const result = await db.query<{ count: number }>(
        `DELETE FROM audit_logs
         WHERE tenant_id = $1 AND timestamp < $2
         RETURNING id`,
        [tenantId, cutoffDate]
      );

      const deletedCount = result.length;

      logger.info('Cleaned up old logs', {
        tenantId,
        retentionDays,
        deletedCount,
        cutoffDate,
      });

      return deletedCount;
    } catch (error) {
      logger.error('Failed to cleanup old logs', { tenantId, retentionDays, error });
      throw error;
    }
  }

  /**
   * Export logs as JSON
   */
  private exportAsJson(logs: AuditLog[]): string {
    return JSON.stringify(logs, null, 2);
  }

  /**
   * Export logs as CSV
   */
  private exportAsCsv(logs: AuditLog[]): string {
    if (logs.length === 0) {
      return 'id,tenantId,actionType,actorId,targetId,result,timestamp,details\n';
    }

    const headers = [
      'id',
      'tenantId',
      'actionType',
      'actorId',
      'targetId',
      'result',
      'timestamp',
      'details',
    ];

    const rows = logs.map((log) => {
      return [
        this.escapeCsvValue(log.id),
        this.escapeCsvValue(log.tenantId),
        this.escapeCsvValue(log.actionType),
        this.escapeCsvValue(log.actorId),
        this.escapeCsvValue(log.targetId || ''),
        this.escapeCsvValue(log.result),
        this.escapeCsvValue(log.timestamp.toISOString()),
        this.escapeCsvValue(JSON.stringify(log.details)),
      ].join(',');
    });

    return [headers.join(','), ...rows].join('\n');
  }

  /**
   * Escape CSV value
   */
  private escapeCsvValue(value: string): string {
    if (value.includes(',') || value.includes('"') || value.includes('\n')) {
      return `"${value.replace(/"/g, '""')}"`;
    }
    return value;
  }
}

export default new AuditLogger();
