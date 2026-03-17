import { Command, CommandContext, CommandResult } from '../../interfaces/ICommandHandler';

export const DiceCommand: Command = {
  name: 'dice',
  description: 'Roll dice (e.g. 2d6, 1d20, 3d8)',
  aliases: ['roll', 'd'],
  parameters: [
    { name: 'notation', description: 'Dice notation like 2d6, 1d20 (default: 1d6)', type: 'string', required: false },
  ],
  permissions: [],
  execute: async (context: CommandContext): Promise<CommandResult> => {
    const notation = context.args[0] || '1d6';
    const match = notation.match(/^(\d+)?d(\d+)$/i);

    if (!match) {
      return { success: false, error: 'Invalid format. Use NdS (e.g. 2d6, 1d20)', executionTime: 0 };
    }

    const count = Math.min(parseInt(match[1] || '1', 10), 20);
    const sides = parseInt(match[2], 10);

    if (sides < 2 || sides > 1000) {
      return { success: false, error: 'Sides must be between 2 and 1000', executionTime: 0 };
    }

    const rolls: number[] = [];
    for (let i = 0; i < count; i++) {
      rolls.push(Math.floor(Math.random() * sides) + 1);
    }

    const total = rolls.reduce((a, b) => a + b, 0);
    const rollsStr = rolls.length > 1 ? `\n🎲 Rolls: [${rolls.join(', ')}]` : '';

    return {
      success: true,
      response: `🎲 **${count}d${sides}** → **${total}**${rollsStr}`,
      executionTime: 0,
    };
  },
};
