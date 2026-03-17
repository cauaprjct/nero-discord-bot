import { Command, CommandContext, CommandResult } from '../../interfaces/ICommandHandler';

const MEME_TEMPLATES = [
  { name: 'drake', top: 'Nah', bottom: 'Yeah' },
  { name: 'distracted', top: 'Current task', bottom: 'New shiny thing' },
  { name: 'expanding-brain', levels: ['Small brain', 'Normal brain', 'Galaxy brain', 'Universe brain'] },
];

export const MemeCommand: Command = {
  name: 'meme',
  description: 'Generate a text-based meme',
  aliases: ['memes'],
  parameters: [
    { name: 'template', description: 'Template: drake, distracted, expanding-brain, or custom text', type: 'string', required: false },
    { name: 'text', description: 'Custom text (use | to separate lines)', type: 'string', required: false },
  ],
  permissions: [],
  execute: async (context: CommandContext): Promise<CommandResult> => {
    const input = context.args.join(' ');

    if (!input) {
      const list = MEME_TEMPLATES.map((t) => `\`${t.name}\``).join(', ');
      return {
        success: true,
        response: `🖼️ **Meme Templates:** ${list}\n\nUsage: \`meme <template>\` or \`meme custom Top text | Bottom text\``,
        executionTime: 0,
      };
    }

    // Custom meme with | separator
    if (input.includes('|')) {
      const parts = input.split('|').map((p) => p.trim());
      const lines = parts.map((p, i) => {
        const emojis = ['😐', '🤔', '😎', '🤯', '💀'];
        return `${emojis[i % emojis.length]} ${p}`;
      });
      return {
        success: true,
        response: `┌─────────────────┐\n${lines.join('\n├─────────────────┤\n')}\n└─────────────────┘`,
        executionTime: 0,
      };
    }

    // Template memes
    const template = input.toLowerCase();
    switch (template) {
      case 'drake':
        return {
          success: true,
          response: '🙅‍♂️ Writing clean code\n\n🫡 Adding TODO comments and shipping',
          executionTime: 0,
        };
      case 'distracted':
        return {
          success: true,
          response: '👫 Me and my current project\n👩 New framework just dropped\n👀 *looks away*',
          executionTime: 0,
        };
      case 'expanding-brain':
        return {
          success: true,
          response: '🧠 Using var\n🧠✨ Using let/const\n🧠🌟 Using TypeScript\n🧠💫🌌 Writing Rust',
          executionTime: 0,
        };
      default:
        return {
          success: false,
          error: `Unknown template: ${template}. Use \`meme\` to see available templates.`,
          executionTime: 0,
        };
    }
  },
};
