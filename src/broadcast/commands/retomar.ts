import { Command, CommandContext, CommandResult } from '../../commands/interfaces/ICommandHandler';
import { BroadcastService } from '../broadcast.service';

// !retomar <id> — Resumes a paused broadcast
export function createRetomarCommand(broadcastService: BroadcastService): Command {
  return {
    name: 'retomar',
    description: 'Retomar uma divulgação pausada (Admin)',
    aliases: ['resumebroadcast', 'resumead'],
    parameters: [
      { name: 'id', description: 'ID da divulgação', type: 'string', required: true },
    ],
    permissions: [{ resource: 'broadcast', action: 'manage' }],
    rateLimit: { maxRequests: 5, windowMs: 30000, perUser: true },
    execute: async (context: CommandContext): Promise<CommandResult> => {
      const startTime = Date.now();

      if (!context.message.member?.permissions.has('Administrator')) {
        return { success: false, error: 'Apenas administradores.', executionTime: Date.now() - startTime };
      }

      if (context.args.length === 0) {
        return { success: false, error: 'Use: `!retomar <id>`', executionTime: Date.now() - startTime };
      }

      const identifier = context.args[0];

      try {
        const broadcasts = await broadcastService.listBroadcasts(context.tenantId);
        const broadcast = broadcasts.find(
          (b) => b.id.startsWith(identifier) || b.name.toLowerCase() === identifier.toLowerCase()
        );

        if (!broadcast) {
          return { success: false, error: `Divulgação "${identifier}" não encontrada.`, executionTime: Date.now() - startTime };
        }

        const resumed = await broadcastService.resumeBroadcast(context.tenantId, broadcast.id);
        if (!resumed) {
          return { success: false, error: `Divulgação **${broadcast.name}** não está pausada.`, executionTime: Date.now() - startTime };
        }

        await context.message.reply(`🟢 Divulgação **${broadcast.name}** retomada!`);
        return { success: true, executionTime: Date.now() - startTime };
      } catch (error) {
        return { success: false, error: error instanceof Error ? error.message : 'Erro.', executionTime: Date.now() - startTime };
      }
    },
  };
}
