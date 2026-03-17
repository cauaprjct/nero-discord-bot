import { Command, CommandContext, CommandResult } from '../../interfaces/ICommandHandler';

const NUMBER_EMOJIS = ['1️⃣', '2️⃣', '3️⃣', '4️⃣', '5️⃣', '6️⃣', '7️⃣', '8️⃣', '9️⃣', '🔟'];

export const PollCommand: Command = {
  name: 'poll',
  description: 'Create a poll with reactions (use | to separate options)',
  aliases: ['vote', 'enquete'],
  parameters: [
    { name: 'question', description: 'Question and options separated by |', type: 'string', required: true },
  ],
  permissions: [],
  timeout: 5000,
  execute: async (context: CommandContext): Promise<CommandResult> => {
    const input = context.args.join(' ');
    const parts = input.split('|').map((p) => p.trim()).filter(Boolean);

    if (parts.length < 2) {
      return {
        success: false,
        error: 'Usage: `poll Question | Option 1 | Option 2 | ...`',
        executionTime: 0,
      };
    }

    if (parts.length > 11) {
      return { success: false, error: 'Maximum 10 options allowed', executionTime: 0 };
    }

    const question = parts[0];
    const options = parts.slice(1);

    const lines = [
      `📊 **${question}**`,
      '',
      ...options.map((opt, i) => `${NUMBER_EMOJIS[i]} ${opt}`),
      '',
      `_Poll by ${context.message.author.username}_`,
    ];

    // Send poll message and add reactions
    try {
      const channel = context.message.channel;
      if (!('send' in channel)) return { success: false, error: 'Cannot send in this channel', executionTime: 0 };
      const msg = await channel.send(lines.join('\n'));
      for (let i = 0; i < options.length; i++) {
        await msg.react(NUMBER_EMOJIS[i]);
      }
    } catch {
      return { success: false, error: 'Failed to create poll', executionTime: 0 };
    }

    return { success: true, executionTime: 0 };
  },
};
