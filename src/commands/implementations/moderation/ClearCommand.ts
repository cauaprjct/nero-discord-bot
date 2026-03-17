import { Command, CommandContext, CommandResult } from '../../interfaces/ICommandHandler';
import { TextChannel } from 'discord.js';

/**
 * Clear Command
 * Bulk deletes messages from a channel
 *
 * Requirements: 7.2
 */
export const ClearCommand: Command = {
  name: 'clear',
  description: 'Delete multiple messages from the channel',
  aliases: ['purge', 'clean'],
  parameters: [
    {
      name: 'amount',
      description: 'Number of messages to delete (1-100)',
      type: 'number',
      required: true,
    },
  ],
  permissions: [
    {
      resource: 'moderation',
      action: 'clear',
    },
  ],
  execute: async (context: CommandContext): Promise<CommandResult> => {
    const startTime = Date.now();

    if (!context.guildId) {
      return {
        success: false,
        error: 'This command can only be used in a server',
        executionTime: Date.now() - startTime,
      };
    }

    const amount = parseInt(context.args[0]);

    // Validate amount
    if (isNaN(amount) || amount < 1 || amount > 100) {
      return {
        success: false,
        error: 'Please provide a number between 1 and 100',
        executionTime: Date.now() - startTime,
      };
    }

    try {
      const channel = context.message.channel;

      if (!(channel instanceof TextChannel)) {
        return {
          success: false,
          error: 'This command can only be used in text channels',
          executionTime: Date.now() - startTime,
        };
      }

      // Fetch and delete messages
      // Note: Discord only allows bulk delete for messages less than 14 days old
      const messages = await channel.messages.fetch({ limit: amount + 1 }); // +1 for the command message
      const deletedMessages = await channel.bulkDelete(messages, true); // true = filter out old messages

      const deletedCount = deletedMessages.size;

      // Send confirmation message that auto-deletes
      const confirmMsg = await channel.send(
        `✅ Successfully deleted ${deletedCount} message(s)`
      );

      // Delete confirmation after 5 seconds
      setTimeout(() => {
        confirmMsg.delete().catch(() => {});
      }, 5000);

      return {
        success: true,
        executionTime: Date.now() - startTime,
      };
    } catch (error) {
      return {
        success: false,
        error:
          'Failed to delete messages. Make sure the messages are less than 14 days old and I have the necessary permissions.',
        executionTime: Date.now() - startTime,
      };
    }
  },
};
