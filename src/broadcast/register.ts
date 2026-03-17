import { CommandHandler } from '../commands/CommandHandler';
import { TenantId } from '../types';
import logger from '../utils/logger';
import { BroadcastService } from './broadcast.service';
import { TemplateEngine } from './template.engine';
import { createDivulgarCommand } from './commands/divulgar';
import { createDivulgacoesCommand } from './commands/divulgacoes';
import { createPausarCommand } from './commands/pausar';
import { createRetomarCommand } from './commands/retomar';
import { createTemplateCommand } from './commands/template';

/**
 * Register all broadcast commands for a tenant.
 */
export function registerBroadcastCommands(
  handler: CommandHandler,
  tenantId: TenantId,
  broadcastService: BroadcastService,
  templateEngine: TemplateEngine
): void {
  const commands = [
    createDivulgarCommand(broadcastService, templateEngine),
    createDivulgacoesCommand(broadcastService),
    createPausarCommand(broadcastService),
    createRetomarCommand(broadcastService),
    createTemplateCommand(templateEngine),
  ];

  let registered = 0;
  for (const cmd of commands) {
    try {
      handler.registerCommand(tenantId, cmd);
      registered++;
    } catch (error) {
      logger.warn('Failed to register broadcast command', { command: cmd.name, error });
    }
  }

  logger.info(`Registered ${registered}/${commands.length} broadcast commands`, { tenantId });
}
