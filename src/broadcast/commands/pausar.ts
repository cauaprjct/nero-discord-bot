import { Command, CommandContext, CommandResult } from '../../commands/interfaces/ICommandHandler';
import { BroadcastService } from '../broadcast.service';

// !pausar <id> — Pauses an active broadcast
export function createPausarCommand(broadcastService: BroadcastService): Command {
  return {
    name: 'pausar',
    description: 'Pausar uma divulgação automática (Admin)',
    aliases: ['pausebroadcast', 'pausead'],
    parameters: [
      { name: 'id', description: 'ID da divulgação (primeiros 8 caracteres)', type: 'string', required: true },
    ],
    permissions: [{ resource: 'broadcast', action: 'manage' }],
    rateLimit: { maxRequests: 5, windowMs: 30000, perUser: true },
    execute: async (context: CommandContext): Promise<CommandResult> => {
      const startTime = Date.now();

      if (!context.message.member?.permissions.has('Administrator')) {
        return { success: false, error: 'Apenas administradores.', executionTime: Date.now() - startTime };
      }

      if (context.args.length === 0) {
        return { success: false, error: 'Use: `!pausar <id>`\nVeja IDs com `!divulgacoes`', executionTime: Date.now() - startTime };
      }

      const identifier = context.args[0];

      try {
        // Find by ID prefix or name
        const broadcasts = await broadcastService.listBroadcasts(context.tenantId);
        const broadcast = broadcasts.find(
          (b) => b.id.startsWith(identifier) || b.name.toLowerCase() === identifier.toLowerCase()
        );

        if (!broadcast) {
          return { success: false, error: `Divulgação "${identifier}" não encontrada.`, executionTime: Date.now() - startTime };
        }

        const paused = await broadcastService.pauseBroadcast(context.tenantId, broadcast.id);
        if (!paused) {
          return { success: false, error: `Divulgação **${broadcast.name}** não está ativa.`, executionTime: Date.now() - startTime };
        }

        await context.message.reply(`🟡 Divulgação **${broadcast.name}** pausada. Use \`!retomar ${identifier}\` para retomar.`);
        return { success: true, executionTime: Date.now() - startTime };
      } catch (error) {
        return { success: false, error: error instanceof Error ? error.message : 'Erro.', executionTime: Date.now() - startTime };
      }
    },
  };
}
