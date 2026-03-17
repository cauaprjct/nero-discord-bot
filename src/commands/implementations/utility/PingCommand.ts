import { Command, CommandContext, CommandResult } from '../../interfaces/ICommandHandler';

/**
 * Ping Command
 * Checks bot latency and responsiveness
 *
 * Requirements: 2.1, 2.2
 */
export const PingCommand: Command = {
  name: 'ping',
  description: 'Check bot latency and responsiveness',
  aliases: ['latency'],
  parameters: [],
  permissions: [],
  execute: async (context: CommandContext): Promise<CommandResult> => {
    const startTime = Date.now();

    // Calculate message latency
    const messageLatency = startTime - context.message.createdTimestamp;

    // Calculate API latency (WebSocket ping)
    const wsLatency = context.message.client.ws.ping;

    const response = [
      '🏓 **Pong!**',
      '',
      `📨 Message Latency: ${messageLatency}ms`,
      `🌐 WebSocket Latency: ${wsLatency}ms`,
    ].join('\n');

    return {
      success: true,
      response,
      executionTime: Date.now() - startTime,
    };
  },
};
