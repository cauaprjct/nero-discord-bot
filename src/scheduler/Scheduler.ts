import * as cron from 'node-cron';
import {
  IScheduler,
  Schedule,
  ScheduleConfig,
  ScheduleFilter,
  ScheduleRetryPolicy,
} from './interfaces/IScheduler';
import db from '../database/client';
import logger from '../utils/logger';
import { IAuditLogger } from '../audit/interfaces/IAuditLogger';

/**
 * Scheduler Implementation
 *
 * Manages scheduled command execution with cron-based scheduling.
 * Supports one-time and recurring schedules with retry logic.
 */
export class Scheduler implements IScheduler {
  private tasks: Map<string, cron.ScheduledTask> = new Map();
  private auditLogger: IAuditLogger;
  private isRunning = false;
  private readonly DEFAULT_RETRY_POLICY: ScheduleRetryPolicy = {
    maxAttempts: 3,
    retryDelay: 5000, // 5 seconds
  };

  constructor(auditLogger: IAuditLogger) {
    this.auditLogger = auditLogger;
  }

  /**
   * Schedule a command for execution
   */
  async scheduleCommand(tenantId: string, schedule: ScheduleConfig): Promise<string> {
    try {
      // Validate schedule
      this.validateScheduleConfig(schedule);

      // Calculate next execution time
      const nextExecution = this.calculateNextExecution(schedule);

      // Insert into database
      const result = await db.query<{ id: string }>(
        `INSERT INTO scheduled_commands 
         (tenant_id, command, args, schedule, recurring, timezone, next_execution, enabled)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         RETURNING id`,
        [
          tenantId,
          schedule.command,
          JSON.stringify(schedule.args),
          this.scheduleToString(schedule.schedule),
          schedule.recurring,
          schedule.timezone || 'UTC',
          nextExecution,
          schedule.enabled !== false,
        ]
      );

      const scheduleId = result[0].id;

      // Log the action
      await this.auditLogger.logAction(tenantId, {
        type: 'system',
        actor: 'system',
        target: scheduleId,
        details: {
          action: 'schedule_created',
          command: schedule.command,
          schedule: this.scheduleToString(schedule.schedule),
          recurring: schedule.recurring,
        },
        result: 'success',
      });

      // If scheduler is running and schedule is enabled, register the cron task
      if (this.isRunning && schedule.enabled !== false) {
        await this.registerCronTask(scheduleId, tenantId, schedule);
      }

      logger.info('Command scheduled', {
        tenantId,
        scheduleId,
        command: schedule.command,
        nextExecution,
      });

      return scheduleId;
    } catch (error) {
      logger.error('Failed to schedule command', { tenantId, error });
      throw error;
    }
  }

  /**
   * Cancel a scheduled command
   */
  async cancelSchedule(tenantId: string, scheduleId: string): Promise<void> {
    try {
      // Verify schedule belongs to tenant
      const schedules = await db.query<Schedule>(
        'SELECT * FROM scheduled_commands WHERE id = $1 AND tenant_id = $2',
        [scheduleId, tenantId]
      );

      if (schedules.length === 0) {
        throw new Error('Schedule not found or access denied');
      }

      // Delete from database
      await db.query('DELETE FROM scheduled_commands WHERE id = $1 AND tenant_id = $2', [
        scheduleId,
        tenantId,
      ]);

      // Stop the cron task if running
      this.stopCronTask(scheduleId);

      // Log the action
      await this.auditLogger.logAction(tenantId, {
        type: 'system',
        actor: 'system',
        target: scheduleId,
        details: {
          action: 'schedule_cancelled',
          command: schedules[0].command,
        },
        result: 'success',
      });

      logger.info('Schedule cancelled', { tenantId, scheduleId });
    } catch (error) {
      logger.error('Failed to cancel schedule', { tenantId, scheduleId, error });
      throw error;
    }
  }

  /**
   * Update an existing schedule
   */
  async updateSchedule(
    tenantId: string,
    scheduleId: string,
    schedule: Partial<ScheduleConfig>
  ): Promise<void> {
    try {
      // Verify schedule exists
      const existing = await this.getSchedule(tenantId, scheduleId);
      if (!existing) {
        throw new Error('Schedule not found');
      }

      // Build update query dynamically
      const updates: string[] = [];
      const values: unknown[] = [];
      let paramIndex = 1;

      if (schedule.command !== undefined) {
        updates.push(`command = $${paramIndex++}`);
        values.push(schedule.command);
      }
      if (schedule.args !== undefined) {
        updates.push(`args = $${paramIndex++}`);
        values.push(JSON.stringify(schedule.args));
      }
      if (schedule.schedule !== undefined) {
        const scheduleStr = this.scheduleToString(schedule.schedule);
        updates.push(`schedule = $${paramIndex++}`);
        values.push(scheduleStr);

        // Recalculate next execution
        const nextExecution = this.calculateNextExecution({
          ...existing,
          schedule: schedule.schedule,
        });
        updates.push(`next_execution = $${paramIndex++}`);
        values.push(nextExecution);
      }
      if (schedule.recurring !== undefined) {
        updates.push(`recurring = $${paramIndex++}`);
        values.push(schedule.recurring);
      }
      if (schedule.timezone !== undefined) {
        updates.push(`timezone = $${paramIndex++}`);
        values.push(schedule.timezone);
      }
      if (schedule.enabled !== undefined) {
        updates.push(`enabled = $${paramIndex++}`);
        values.push(schedule.enabled);
      }

      if (updates.length === 0) {
        return; // Nothing to update
      }

      values.push(scheduleId, tenantId);
      await db.query(
        `UPDATE scheduled_commands SET ${updates.join(', ')} 
         WHERE id = $${paramIndex++} AND tenant_id = $${paramIndex++}`,
        values
      );

      // Restart cron task with new schedule
      this.stopCronTask(scheduleId);
      if (this.isRunning && schedule.enabled !== false) {
        const updated = await this.getSchedule(tenantId, scheduleId);
        if (updated) {
          await this.registerCronTask(scheduleId, tenantId, updated);
        }
      }

      logger.info('Schedule updated', { tenantId, scheduleId });
    } catch (error) {
      logger.error('Failed to update schedule', { tenantId, scheduleId, error });
      throw error;
    }
  }

  /**
   * Get a specific schedule
   */
  async getSchedule(tenantId: string, scheduleId: string): Promise<Schedule | null> {
    const result = await db.query<Schedule>(
      `SELECT id, tenant_id as "tenantId", command, args::text, schedule, recurring, 
              timezone, next_execution as "nextExecution", last_execution as "lastExecution",
              enabled, created_at as "createdAt"
       FROM scheduled_commands 
       WHERE id = $1 AND tenant_id = $2`,
      [scheduleId, tenantId]
    );

    if (result.length === 0) {
      return null;
    }

    const schedule = result[0];
    const parsedArgs =
      typeof schedule.args === 'string' ? JSON.parse(schedule.args) : schedule.args;
    return {
      ...schedule,
      args: parsedArgs as string[],
      retryPolicy: this.DEFAULT_RETRY_POLICY,
    };
  }

  /**
   * Get all schedules for a tenant with optional filtering
   */
  async getSchedules(tenantId: string, filter?: ScheduleFilter): Promise<Schedule[]> {
    let query = `
      SELECT id, tenant_id as "tenantId", command, args::text, schedule, recurring,
             timezone, next_execution as "nextExecution", last_execution as "lastExecution",
             enabled, created_at as "createdAt"
      FROM scheduled_commands 
      WHERE tenant_id = $1
    `;
    const params: unknown[] = [tenantId];
    let paramIndex = 2;

    if (filter?.command) {
      query += ` AND command = $${paramIndex++}`;
      params.push(filter.command);
    }
    if (filter?.enabled !== undefined) {
      query += ` AND enabled = $${paramIndex++}`;
      params.push(filter.enabled);
    }
    if (filter?.recurring !== undefined) {
      query += ` AND recurring = $${paramIndex++}`;
      params.push(filter.recurring);
    }

    query += ' ORDER BY next_execution ASC';

    const result = await db.query<Schedule>(query, params);

    return result.map((schedule) => {
      const parsedArgs =
        typeof schedule.args === 'string' ? JSON.parse(schedule.args) : schedule.args;
      return {
        ...schedule,
        args: parsedArgs as string[],
        retryPolicy: this.DEFAULT_RETRY_POLICY,
      };
    });
  }

  /**
   * Execute a scheduled command immediately
   */
  async executeScheduledCommand(scheduleId: string): Promise<void> {
    try {
      // Get schedule details
      const result = await db.query<Schedule>(
        `SELECT id, tenant_id as "tenantId", command, args::text, schedule, recurring,
                timezone, enabled
         FROM scheduled_commands 
         WHERE id = $1`,
        [scheduleId]
      );

      if (result.length === 0) {
        throw new Error('Schedule not found');
      }

      const schedule = result[0];
      const args = typeof schedule.args === 'string' ? JSON.parse(schedule.args) : schedule.args;

      await this.executeCommand(
        schedule.tenantId,
        scheduleId,
        schedule.command,
        args as string[],
        1
      );
    } catch (error) {
      logger.error('Failed to execute scheduled command', { scheduleId, error });
      throw error;
    }
  }

  /**
   * Start the scheduler
   */
  async start(): Promise<void> {
    if (this.isRunning) {
      logger.warn('Scheduler is already running');
      return;
    }

    try {
      // Load all enabled schedules from database
      const schedules = await db.query<Schedule>(
        `SELECT id, tenant_id as "tenantId", command, args::text, schedule, recurring,
                timezone, next_execution as "nextExecution", enabled
         FROM scheduled_commands 
         WHERE enabled = true`
      );

      // Register cron tasks for each schedule
      for (const schedule of schedules) {
        const args = typeof schedule.args === 'string' ? JSON.parse(schedule.args) : schedule.args;
        await this.registerCronTask(schedule.id, schedule.tenantId, {
          command: schedule.command,
          args: args as string[],
          schedule: schedule.schedule,
          recurring: schedule.recurring,
          timezone: schedule.timezone,
        });
      }

      this.isRunning = true;
      logger.info('Scheduler started', { schedulesLoaded: schedules.length });
    } catch (error) {
      logger.error('Failed to start scheduler', { error });
      throw error;
    }
  }

  /**
   * Stop the scheduler
   */
  async stop(): Promise<void> {
    if (!this.isRunning) {
      logger.warn('Scheduler is not running');
      return;
    }

    // Stop all cron tasks
    for (const [scheduleId, task] of this.tasks.entries()) {
      task.stop();
      this.tasks.delete(scheduleId);
    }

    this.isRunning = false;
    logger.info('Scheduler stopped');
  }

  /**
   * Register a cron task for a schedule
   */
  private async registerCronTask(
    scheduleId: string,
    tenantId: string,
    schedule: ScheduleConfig
  ): Promise<void> {
    try {
      // Convert schedule to cron expression
      const cronExpression = this.toCronExpression(schedule);

      if (!cron.validate(cronExpression)) {
        throw new Error(`Invalid cron expression: ${cronExpression}`);
      }

      // Create cron task
      const task = cron.schedule(
        cronExpression,
        async () => {
          await this.executeCommand(tenantId, scheduleId, schedule.command, schedule.args, 1);

          // If not recurring, disable the schedule after execution
          if (!schedule.recurring) {
            await this.updateSchedule(tenantId, scheduleId, { enabled: false });
            this.stopCronTask(scheduleId);
          }
        },
        {
          scheduled: true,
          timezone: schedule.timezone || 'UTC',
        }
      );

      this.tasks.set(scheduleId, task);
      logger.debug('Cron task registered', { scheduleId, cronExpression });
    } catch (error) {
      logger.error('Failed to register cron task', { scheduleId, error });
      throw error;
    }
  }

  /**
   * Stop a cron task
   */
  private stopCronTask(scheduleId: string): void {
    const task = this.tasks.get(scheduleId);
    if (task) {
      task.stop();
      this.tasks.delete(scheduleId);
      logger.debug('Cron task stopped', { scheduleId });
    }
  }

  /**
   * Execute a command with retry logic
   */
  private async executeCommand(
    tenantId: string,
    scheduleId: string,
    command: string,
    args: string[],
    attemptNumber: number
  ): Promise<void> {
    const startTime = Date.now();
    let success = false;
    let error: string | undefined;

    try {
      // TODO: Integrate with CommandHandler to actually execute the command
      // For now, we just log the execution
      logger.info('Executing scheduled command', {
        tenantId,
        scheduleId,
        command,
        args,
        attemptNumber,
      });

      // Simulate command execution
      // In real implementation, this would call CommandHandler.executeCommand()
      success = true;

      // Update last execution time
      await db.query('UPDATE scheduled_commands SET last_execution = NOW() WHERE id = $1', [
        scheduleId,
      ]);

      // Update next execution time if recurring
      const scheduleData = await this.getSchedule(tenantId, scheduleId);
      if (scheduleData && scheduleData.recurring) {
        const nextExecution = this.calculateNextExecution(scheduleData);
        await db.query('UPDATE scheduled_commands SET next_execution = $1 WHERE id = $2', [
          nextExecution,
          scheduleId,
        ]);
      }
    } catch (err) {
      success = false;
      error = err instanceof Error ? err.message : String(err);
      logger.error('Scheduled command execution failed', {
        tenantId,
        scheduleId,
        command,
        attemptNumber,
        error,
      });

      // Retry if not max attempts
      if (attemptNumber < this.DEFAULT_RETRY_POLICY.maxAttempts) {
        logger.info('Retrying scheduled command', {
          scheduleId,
          attemptNumber: attemptNumber + 1,
        });
        setTimeout(() => {
          this.executeCommand(tenantId, scheduleId, command, args, attemptNumber + 1);
        }, this.DEFAULT_RETRY_POLICY.retryDelay);
      }
    } finally {
      const executionTime = Date.now() - startTime;

      // Log execution to audit logger
      await this.auditLogger.logAction(tenantId, {
        type: 'system',
        actor: 'system',
        target: scheduleId,
        details: {
          action: 'scheduled_command_executed',
          command,
          args,
          attemptNumber,
          executionTime,
          error,
        },
        result: success ? 'success' : 'failure',
      });
    }
  }

  /**
   * Validate schedule configuration
   */
  private validateScheduleConfig(schedule: ScheduleConfig): void {
    if (!schedule.command || schedule.command.trim() === '') {
      throw new Error('Command is required');
    }

    if (!Array.isArray(schedule.args)) {
      throw new Error('Args must be an array');
    }

    if (schedule.recurring && typeof schedule.schedule === 'object') {
      throw new Error('Recurring schedules must use cron expressions, not Date objects');
    }

    if (!schedule.recurring && typeof schedule.schedule === 'string') {
      throw new Error('One-time schedules must use Date objects, not cron expressions');
    }

    // Validate cron expression if recurring
    if (schedule.recurring && typeof schedule.schedule === 'string') {
      if (!cron.validate(schedule.schedule)) {
        throw new Error(`Invalid cron expression: ${schedule.schedule}`);
      }
    }

    // Validate date if one-time
    if (!schedule.recurring && schedule.schedule instanceof Date) {
      if (schedule.schedule < new Date()) {
        throw new Error('Schedule date must be in the future');
      }
    }
  }

  /**
   * Convert schedule to cron expression
   */
  private toCronExpression(schedule: ScheduleConfig): string {
    if (typeof schedule.schedule === 'string') {
      return schedule.schedule;
    }

    // Convert Date to cron expression (one-time execution)
    const date = schedule.schedule as Date;
    const minute = date.getMinutes();
    const hour = date.getHours();
    const dayOfMonth = date.getDate();
    const month = date.getMonth() + 1;
    const dayOfWeek = '*';

    return `${minute} ${hour} ${dayOfMonth} ${month} ${dayOfWeek}`;
  }

  /**
   * Convert schedule to string for storage
   */
  private scheduleToString(schedule: string | Date): string {
    if (typeof schedule === 'string') {
      return schedule;
    }
    return schedule.toISOString();
  }

  /**
   * Calculate next execution time
   */
  private calculateNextExecution(schedule: Schedule | ScheduleConfig): Date {
    if (typeof schedule.schedule === 'string') {
      // For cron expressions, we can't easily calculate next execution
      // without a library, so we return current time + 1 minute as placeholder
      // In production, you'd use a library like 'cron-parser'
      return new Date(Date.now() + 60000);
    }

    return schedule.schedule as Date;
  }
}
