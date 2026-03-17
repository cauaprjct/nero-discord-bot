/**
 * Audit Logger Interface
 *
 * Provides comprehensive logging and auditing capabilities for the Nero Discord Bot.
 * Supports logging of actions, commands, errors, and provides querying and export functionality.
 */

export interface IAuditLogger {
  /**
   * Log a general action
   */
  logAction(tenantId: string, action: AuditAction): Promise<void>;

  /**
   * Log an error with context
   */
  logError(tenantId: string, error: Error, context?: Record<string, unknown>): Promise<void>;

  /**
   * Log a command execution
   */
  logCommand(tenantId: string, command: CommandExecution): Promise<void>;

  /**
   * Query logs with filters
   */
  queryLogs(tenantId: string, query: LogQuery): Promise<AuditLog[]>;

  /**
   * Export logs in specified format
   */
  exportLogs(tenantId: string, query: LogQuery, format: 'json' | 'csv'): Promise<string>;

  /**
   * Clean up old logs based on retention policy
   */
  cleanupOldLogs(tenantId: string, retentionDays: number): Promise<number>;
}

export type ActionType =
  | 'moderation'
  | 'command'
  | 'error'
  | 'config_change'
  | 'user_join'
  | 'user_leave'
  | 'webhook'
  | 'plugin'
  | 'system';

export interface AuditAction {
  type: ActionType;
  actor: string; // user ID or 'system'
  target?: string; // affected resource
  details: Record<string, unknown>;
  timestamp?: Date;
  result: 'success' | 'failure';
}

export interface CommandExecution {
  commandName: string;
  args: string[];
  userId: string;
  channelId: string;
  guildId?: string;
  result: 'success' | 'failure';
  executionTime: number;
  error?: string;
  timestamp?: Date;
}

export interface LogQuery {
  startDate?: Date;
  endDate?: Date;
  actionTypes?: ActionType[];
  actorId?: string;
  targetId?: string;
  result?: 'success' | 'failure';
  limit?: number;
  offset?: number;
}

export interface AuditLog {
  id: string;
  tenantId: string;
  actionType: ActionType;
  actorId: string;
  targetId?: string;
  details: Record<string, unknown>;
  result: 'success' | 'failure';
  timestamp: Date;
}
