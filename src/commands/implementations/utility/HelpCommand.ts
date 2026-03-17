import { Command, CommandContext, CommandResult } from '../../interfaces/ICommandHandler';

/**
 * Help Command
 * Lists all available commands or shows detailed help for a specific command
 *
 * Requirements: 2.1, 2.2
 */
export const HelpCommand: Command = {
  name: 'help',
  description: 'Show list of available commands or detailed help for a specific command',
  aliases: ['h', 'commands'],
  parameters: [
    {
      name: 'command',
      description: 'Specific command to get help for',
      type: 'string',
      required: false,
    },
  ],
  permissions: [],
  execute: async (context: CommandContext): Promise<CommandResult> => {
    const commandName = context.args[0];

    // This will be handled by CommandHandler.getCommandHelp()
    // The actual help text generation is delegated to the handler
    return {
      success: true,
      response: commandName
        ? `Use the command handler to get help for: ${commandName}`
        : 'Use the command handler to get the full command list',
      executionTime: 0,
    };
  },
};
