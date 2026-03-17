import { Command, CommandContext, CommandResult } from '../../interfaces/ICommandHandler';
import { IScheduler } from '../../../scheduler/interfaces/IScheduler';

/**
 * Cancel Command
 * Cancel a scheduled command
 *
 * Requirements: 14.1, 14.4
 */
export class CancelCommand {
  constructor(private scheduler: IScheduler) {}

  getCommand(): Command {
    return {
      name: 'cancel',
      description: 'Cancel a scheduled command',
      aliases: ['cancel-schedule', 'unschedule'],
      parameters: [
        {
          name: 'schedule-id',
          description: 'ID of the schedule to cancel',
          type: 'string',
          required: true,
        },
      ],
      permissions: [
        {
          resource: 'scheduler',
          action: 'delete',
        },
      ],
      execute: async (context: CommandContext): Promise<CommandResult> => {
        const startTime = Date.now();

        const scheduleId = context.args[0];

        if (!scheduleId) {
          return {
            success: false,
            error: 'Please provide a schedule ID',
            executionTime: Date.now() - startTime,
          };
        }

        try {
          // Get the schedule to verify it exists and get details
          const schedule = await this.scheduler.getSchedule(context.tenantId, scheduleId);

          if (!schedule) {
            return {
              success: false,
              error: 'Schedule not found. Use `!schedules` to see all scheduled commands.',
              executionTime: Date.now() - startTime,
            };
          }

          // Cancel the schedule
          await this.scheduler.cancelSchedule(context.tenantId, scheduleId);

          const response = [
            '✅ **Schedule Cancelled**',
            '',
            `**Command:** ${schedule.command} ${schedule.args.join(' ')}`,
            `**Schedule ID:** ${scheduleId}`,
            '',
            'The scheduled command will no longer execute.',
          ].join('\n');

          return {
            success: true,
            response,
            executionTime: Date.now() - startTime,
          };
        } catch (error) {
          return {
            success: false,
            error: 'Failed to cancel schedule. Please check the schedule ID and try again.',
            executionTime: Date.now() - startTime,
          };
        }
      },
    };
  }
}
