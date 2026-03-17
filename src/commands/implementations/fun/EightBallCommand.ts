import { Command, CommandContext, CommandResult } from '../../interfaces/ICommandHandler';

const RESPONSES = [
  '🎱 Sim, com certeza!',
  '🎱 Sem dúvida.',
  '🎱 Definitivamente sim.',
  '🎱 Pode contar com isso.',
  '🎱 Provavelmente sim.',
  '🎱 As perspectivas são boas.',
  '🎱 Sim.',
  '🎱 Os sinais apontam que sim.',
  '🎱 Resposta nebulosa, tente novamente.',
  '🎱 Pergunte mais tarde.',
  '🎱 Melhor não te dizer agora.',
  '🎱 Não consigo prever agora.',
  '🎱 Concentre-se e pergunte de novo.',
  '🎱 Não conte com isso.',
  '🎱 Minha resposta é não.',
  '🎱 Minhas fontes dizem que não.',
  '🎱 As perspectivas não são boas.',
  '🎱 Muito duvidoso.',
];

export const EightBallCommand: Command = {
  name: '8ball',
  description: 'Ask the magic 8-ball a question',
  aliases: ['eightball', 'magicball'],
  parameters: [
    { name: 'question', description: 'Your question', type: 'string', required: true },
  ],
  permissions: [],
  execute: async (context: CommandContext): Promise<CommandResult> => {
    const question = context.args.join(' ');
    if (!question) {
      return { success: false, error: 'You need to ask a question!', executionTime: 0 };
    }
    const answer = RESPONSES[Math.floor(Math.random() * RESPONSES.length)];
    return {
      success: true,
      response: `❓ **${question}**\n\n${answer}`,
      executionTime: 0,
    };
  },
};
