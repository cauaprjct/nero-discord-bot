import { EmbedBuilder } from 'discord.js';
import { Command, CommandContext, CommandResult } from '../../commands/interfaces/ICommandHandler';
import { WhitelistService } from '../whitelist.service';

/**
 * !connect Command
 *
 * Self-service Roblox verification for regular users.
 * Runs full anti-alt checks before allowing verification.
 *
 * Usage: !connect <roblox_username>
 */
export function createConnectCommand(whitelistService: WhitelistService): Command {
  return {
    name: 'connect',
    description: 'Conectar sua conta Roblox ao Discord',
    aliases: ['verificar', 'verify', 'vincular', 'link'],
    parameters: [
      { name: 'roblox_username', description: 'Seu nome de usuário no Roblox', type: 'string', required: true },
    ],
    permissions: [],
    rateLimit: { maxRequests: 3, windowMs: 60000, perUser: true },
    execute: async (context: CommandContext): Promise<CommandResult> => {
      const startTime = Date.now();

      if (context.args.length === 0) {
        return {
          success: false,
          error: [
            '🎮 **Verificação Roblox**',
            '',
            'Use: `!connect <seu_nome_no_roblox>`',
            'Exemplo: `!connect SteveBuildsMC`',
            '',
            'Isso vincula sua conta Roblox ao Discord e dá o cargo de verificado.',
          ].join('\n'),
          executionTime: Date.now() - startTime,
        };
      }

      if (!context.message.member) {
        return {
          success: false,
          error: 'Este comando só pode ser usado em um servidor.',
          executionTime: Date.now() - startTime,
        };
      }

      const robloxUsername = context.args[0];

      // Show "searching" feedback
      const searchingMsg = await context.message.reply(
        `🔍 Buscando **${robloxUsername}** no Roblox...`
      );

      try {
        const result = await whitelistService.verifyUser(
          context.tenantId,
          context.message.member,
          robloxUsername
        );

        if (!result.success) {
          try {
            await searchingMsg.edit(`❌ ${result.error}`);
          } catch {
            await context.message.reply(`❌ ${result.error}`);
          }
          return { success: false, executionTime: Date.now() - startTime };
        }

        const v = result.verification!;

        const embed = new EmbedBuilder()
          .setTitle('✅ Verificação Concluída!')
          .setDescription(`Sua conta Roblox **${v.robloxUsername}** foi vinculada com sucesso!`)
          .addFields(
            { name: '🎮 Roblox', value: v.robloxUsername, inline: true },
            { name: '🏷️ Display', value: v.robloxDisplayName || v.robloxUsername, inline: true },
            { name: '📅 Conta', value: `${v.robloxAccountAgeDays} dias`, inline: true },
          )
          .setColor(0x00ff00)
          .setTimestamp()
          .setFooter({ text: 'Nero Bot • Whitelist Roblox' });

        // Show warnings if any
        if (result.antiAltFlags && result.antiAltFlags.length > 0) {
          const warnings = result.antiAltFlags
            .filter((f) => f.severity === 'warning')
            .map((f) => `⚠️ ${f.message}`)
            .join('\n');
          if (warnings) {
            embed.addFields({ name: '⚠️ Avisos', value: warnings });
          }
        }

        try {
          await searchingMsg.edit({ content: null, embeds: [embed] });
        } catch {
          await context.message.reply({ embeds: [embed] });
        }

        return { success: true, executionTime: Date.now() - startTime };
      } catch (error) {
        const errorMsg = error instanceof Error ? error.message : 'Erro na verificação';
        try {
          await searchingMsg.edit(`❌ ${errorMsg}`);
        } catch {
          await context.message.reply(`❌ ${errorMsg}`);
        }
        return { success: false, executionTime: Date.now() - startTime };
      }
    },
  };
}
