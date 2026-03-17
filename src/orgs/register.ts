import { CommandHandler } from '../commands/CommandHandler';
import { TenantId } from '../types';
import logger from '../utils/logger';
import { OrgService } from './org.service';
import { createOrgCommand } from './commands/org';

/**
 * Register all organization commands for a tenant.
 */
export function registerOrgCommands(
  handler: CommandHandler,
  tenantId: TenantId,
  orgService: OrgService
): void {
  const commands = [
    createOrgCommand(orgService),
  ];

  let registered = 0;
  for (const cmd of commands) {
    try {
      handler.registerCommand(tenantId, cmd);
      registered++;
    } catch (error) {
      logger.warn('Failed to register org command', { command: cmd.name, error });
    }
  }

  logger.info(`Registered ${registered}/${commands.length} org commands`, { tenantId });
}
