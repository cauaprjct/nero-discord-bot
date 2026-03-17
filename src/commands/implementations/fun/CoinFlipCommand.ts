import { Command, CommandContext, CommandResult } from '../../interfaces/ICommandHandler';

export const CoinFlipCommand: Command = {
  name: 'coinflip',
  description: 'Flip a coin — heads or tails',
  aliases: ['coin', 'flip'],
  parameters: [],
  permissions: [],
  execute: async (_context: CommandContext): Promise<CommandResult> => {
    const result = Math.random() < 0.5 ? '🪙 **Cara!** (Heads)' : '🪙 **Coroa!** (Tails)';
    return { success: true, response: result, executionTime: 0 };
  },
};
