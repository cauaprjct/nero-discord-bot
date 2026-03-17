import { CommandHandler } from '../commands/CommandHandler';
import { TenantId } from '../types';
import logger from '../utils/logger';
import { WhitelistService } from './whitelist.service';
import { createWlCommand } from './commands/wl';
import { createUnwlCommand } from './commands/unwl';
import { createConnectCommand } from './commands/connect';
import { createListWlCommand } from './commands/listwl';

/**
 * Register all Roblox whitelist commands for a tenant.
 */
export function registerRobloxCommands(
  handler: CommandHandler,
  tenantId: TenantId,
  whitelistService: WhitelistService
): void {
  const commands = [
    createWlCommand(whitelistService),
    createUnwlCommand(whitelistService),
    createConnectCommand(whitelistService),
    createListWlCommand(whitelistService),
  ];

  let registered = 0;
  for (const cmd of commands) {
    try {
      handler.registerCommand(tenantId, cmd);
      registered++;
    } catch (error) {
      logger.warn('Failed to register roblox command', { command: cmd.name, error });
    }
  }

  logger.info(`Registered ${registered}/${commands.length} roblox commands`, { tenantId });
}
