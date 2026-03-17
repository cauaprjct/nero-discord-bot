/**
 * Scheduler Interface
 *
 * Manages scheduled command execution with support for:
 * - One-time scheduled commands with specific date/time
 * - Recurring schedules (daily, weekly, monthly) using cron expressions
 * - Command execution at scheduled times
 * - Schedule cancellation
 * - Retry logic on execution failure
 */

export interface IScheduler {
  /**
   * Schedule a command for execution
   * @returns The schedule ID
   */
  scheduleCommand(tenantId: string, schedule: ScheduleConfig): Promise<string>;

  /**
   * Cancel a scheduled command
   */
  cancelSchedule(tenantId: string, scheduleId: string): Promise<void>;

  /**
   * Update an existing schedule
   */
  updateSchedule(
    tenantId: string,
    scheduleId: string,
    schedule: Partial<ScheduleConfig>
  ): Promise<void>;

  /**
   * Get a specific schedule
   */
  getSchedule(tenantId: string, scheduleId: string): Promise<Schedule | null>;

  /**
   * Get all schedules for a tenant with optional filtering
   */
  getSchedules(tenantId: string, filter?: ScheduleFilter): Promise<Schedule[]>;

  /**
   * Execute a scheduled command immediately (manual trigger)
   */
  executeScheduledCommand(scheduleId: string): Promise<void>;

  /**
   * Start the scheduler (begins monitoring and executing schedules)
   */
  start(): Promise<void>;

  /**
   * Stop the scheduler (stops all scheduled tasks)
   */
  stop(): Promise<void>;
}

export interface ScheduleConfig {
  command: string;
  args: string[];
  schedule: CronExpression | Date;
  recurring: boolean;
  timezone?: string;
  retryPolicy?: ScheduleRetryPolicy;
  enabled?: boolean;
}

export interface ScheduleRetryPolicy {
  maxAttempts: number;
  retryDelay: number; // in milliseconds
}

export type CronExpression = string; // e.g., "0 9 * * *" for daily at 9am

export interface Schedule {
  id: string;
  tenantId: string;
  command: string;
  args: string[];
  schedule: string; // cron expression or ISO date string
  recurring: boolean;
  timezone: string;
  nextExecution?: Date;
  lastExecution?: Date;
  enabled: boolean;
  retryPolicy: ScheduleRetryPolicy;
  createdAt: Date;
}

export interface ScheduleFilter {
  command?: string;
  enabled?: boolean;
  recurring?: boolean;
}

export interface ScheduleExecution {
  scheduleId: string;
  tenantId: string;
  command: string;
  args: string[];
  success: boolean;
  error?: string;
  executionTime: number;
  timestamp: Date;
  attemptNumber: number;
}
