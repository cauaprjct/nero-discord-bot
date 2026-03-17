import { Command, CommandContext, CommandResult } from '../../interfaces/ICommandHandler';
import { version } from '../../../../package.json';

/**
 * Info Command
 * Shows information about the bot
 *
 * Requirements: 2.1, 2.2
 */
export const InfoCommand: Command = {
  name: 'info',
  description: 'Show information about the bot',
  aliases: ['about', 'botinfo'],
  parameters: [],
  permissions: [],
  execute: async (context: CommandContext): Promise<CommandResult> => {
    const startTime = Date.now();
    const client = context.message.client;

    // Calculate uptime
    const uptime = process.uptime();
    const days = Math.floor(uptime / 86400);
    const hours = Math.floor((uptime % 86400) / 3600);
    const minutes = Math.floor((uptime % 3600) / 60);
    const seconds = Math.floor(uptime % 60);

    const uptimeStr = [
      days > 0 ? `${days}d` : '',
      hours > 0 ? `${hours}h` : '',
      minutes > 0 ? `${minutes}m` : '',
      `${seconds}s`,
    ]
      .filter(Boolean)
      .join(' ');

    // Memory usage
    const memUsage = process.memoryUsage();
    const memUsedMB = Math.round(memUsage.heapUsed / 1024 / 1024);
    const memTotalMB = Math.round(memUsage.heapTotal / 1024 / 1024);

    const response = [
      '🤖 **Nero Discord Bot**',
      '',
      `**Version:** ${version || 'Unknown'}`,
      `**Uptime:** ${uptimeStr}`,
      `**Memory:** ${memUsedMB}MB / ${memTotalMB}MB`,
      `**Servers:** ${client.guilds.cache.size}`,
      `**Users:** ${client.users.cache.size}`,
      `**Channels:** ${client.channels.cache.size}`,
      '',
      '**Features:**',
      '• AI-powered conversations (Gemini 2.5)',
      '• Advanced moderation with context analysis',
      '• OCR and document analysis',
      '• Ticket system',
      '• Command scheduling',
      '• Multi-tenant support',
    ].join('\n');

    return {
      success: true,
      response,
      executionTime: Date.now() - startTime,
    };
  },
};
