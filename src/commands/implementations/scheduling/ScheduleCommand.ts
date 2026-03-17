import { Command, CommandContext, CommandResult } from '../../interfaces/ICommandHandler';
import { IScheduler, ScheduleConfig } from '../../../scheduler/interfaces/IScheduler';

/**
 * Schedule Command
 * Schedule a command for future execution
 *
 * Requirements: 14.1, 14.4
 */
export class ScheduleCommand {
  constructor(private scheduler: IScheduler) {}

  getCommand(): Command {
    return {
      name: 'schedule',
      description: 'Schedule a command for future execution',
      aliases: ['sched', 'plan'],
      parameters: [
        {
          name: 'time',
          description: 'When to execute (e.g., "10m", "2h", "1d", or cron expression)',
          type: 'string',
          required: true,
        },
        {
          name: 'command',
          description: 'Command to execute (without prefix)',
          type: 'string',
          required: true,
        },
        {
          name: 'args',
          description: 'Command arguments',
          type: 'string',
          required: false,
        },
      ],
      permissions: [
        {
          resource: 'scheduler',
          action: 'create',
        },
      ],
      execute: async (context: CommandContext): Promise<CommandResult> => {
        const startTime = Date.now();

        if (context.args.length < 2) {
          return {
            success: false,
            error: 'Usage: !schedule <time> <command> [args...]',
            executionTime: Date.now() - startTime,
          };
        }

        const timeArg = context.args[0];
        const command = context.args[1];
        const args = context.args.slice(2);

        try {
          // Parse time argument
          const scheduleTime = this.parseTimeArgument(timeArg);

          if (!scheduleTime) {
            return {
              success: false,
              error:
                'Invalid time format. Use formats like "10m", "2h", "1d" or cron expressions like "0 9 * * *"',
              executionTime: Date.now() - startTime,
            };
          }

          // Create schedule config
          const scheduleConfig: ScheduleConfig = {
            command,
            args,
            schedule: scheduleTime.value,
            recurring: scheduleTime.recurring,
            timezone: 'UTC',
            enabled: true,
          };

          // Schedule the command
          const scheduleId = await this.scheduler.scheduleCommand(
            context.tenantId,
            scheduleConfig
          );

          const response = [
            '✅ **Command Scheduled**',
            '',
            `**Schedule ID:** ${scheduleId}`,
            `**Command:** ${command} ${args.join(' ')}`,
            `**Schedule:** ${scheduleTime.description}`,
            `**Recurring:** ${scheduleTime.recurring ? 'Yes' : 'No'}`,
            '',
            '💡 Use `!schedules` to view all scheduled commands',
            '💡 Use `!cancel <schedule-id>` to cancel this schedule',
          ].join('\n');

          return {
            success: true,
            response,
            executionTime: Date.now() - startTime,
          };
        } catch (error) {
          return {
            success: false,
            error: 'Failed to schedule command. Please check your permissions and try again.',
            executionTime: Date.now() - startTime,
          };
        }
      },
    };
  }

  /**
   * Parse time argument into schedule configuration
   */
  private parseTimeArgument(timeArg: string): {
    value: Date | string;
    recurring: boolean;
    description: string;
  } | null {
    // Check for relative time (e.g., "10m", "2h", "1d")
    const relativeMatch = timeArg.match(/^(\d+)([mhd])$/);
    if (relativeMatch) {
      const amount = parseInt(relativeMatch[1]);
      const unit = relativeMatch[2];

      let milliseconds = 0;
      let description = '';

      switch (unit) {
        case 'm':
          milliseconds = amount * 60 * 1000;
          description = `in ${amount} minute${amount > 1 ? 's' : ''}`;
          break;
        case 'h':
          milliseconds = amount * 60 * 60 * 1000;
          description = `in ${amount} hour${amount > 1 ? 's' : ''}`;
          break;
        case 'd':
          milliseconds = amount * 24 * 60 * 60 * 1000;
          description = `in ${amount} day${amount > 1 ? 's' : ''}`;
          break;
      }

      const executeAt = new Date(Date.now() + milliseconds);
      return {
        value: executeAt,
        recurring: false,
        description,
      };
    }

    // Check for cron expression (basic validation)
    const cronMatch = timeArg.match(/^[\d\*\-,\/\s]+$/);
    if (cronMatch) {
      const parts = timeArg.split(/\s+/);
      if (parts.length === 5) {
        return {
          value: timeArg,
          recurring: true,
          description: `cron: ${timeArg}`,
        };
      }
    }

    return null;
  }
}
