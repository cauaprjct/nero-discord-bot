import { Command, CommandContext, CommandResult } from '../../interfaces/ICommandHandler';
import { IScheduler } from '../../../scheduler/interfaces/IScheduler';

/**
 * Schedules Command
 * List all scheduled commands
 *
 * Requirements: 14.1, 14.4
 */
export class SchedulesCommand {
  constructor(private scheduler: IScheduler) {}

  getCommand(): Command {
    return {
      name: 'schedules',
      description: 'List all scheduled commands',
      aliases: ['list-schedules', 'scheduled'],
      parameters: [],
      permissions: [
        {
          resource: 'scheduler',
          action: 'view',
        },
      ],
      execute: async (context: CommandContext): Promise<CommandResult> => {
        const startTime = Date.now();

        try {
          // Get all schedules for this tenant
          const schedules = await this.scheduler.getSchedules(context.tenantId);

          if (schedules.length === 0) {
            return {
              success: true,
              response: '📅 No scheduled commands found',
              executionTime: Date.now() - startTime,
            };
          }

          // Sort by next execution
          schedules.sort((a, b) => {
            if (!a.nextExecution) return 1;
            if (!b.nextExecution) return -1;
            return a.nextExecution.getTime() - b.nextExecution.getTime();
          });

          // Build response
          const lines = ['📅 **Scheduled Commands**', ''];

          for (const schedule of schedules) {
            const status = schedule.enabled ? '✅' : '❌';
            const recurring = schedule.recurring ? '🔄' : '⏰';
            const nextExec = schedule.nextExecution
              ? new Date(schedule.nextExecution).toLocaleString()
              : 'N/A';
            const lastExec = schedule.lastExecution
              ? new Date(schedule.lastExecution).toLocaleString()
              : 'Never';

            lines.push(
              `${status} ${recurring} **${schedule.command}** ${schedule.args.join(' ')}`,
              `   ID: \`${schedule.id}\``,
              `   Next: ${nextExec}`,
              `   Last: ${lastExec}`,
              ''
            );
          }

          lines.push('💡 Use `!cancel <schedule-id>` to cancel a schedule');

          const response = lines.join('\n');

          // Truncate if too long
          if (response.length > 2000) {
            return {
              success: true,
              response: response.substring(0, 1900) + '\n\n_(List truncated)_',
              executionTime: Date.now() - startTime,
            };
          }

          return {
            success: true,
            response,
            executionTime: Date.now() - startTime,
          };
        } catch (error) {
          return {
            success: false,
            error: 'Failed to retrieve scheduled commands. Please try again later.',
            executionTime: Date.now() - startTime,
          };
        }
      },
    };
  }
}
