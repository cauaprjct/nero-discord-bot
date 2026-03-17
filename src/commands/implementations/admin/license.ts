import { EmbedBuilder } from 'discord.js';
import { Command, CommandContext, CommandResult } from '../../interfaces/ICommandHandler';

/**
 * Comando para verificar status da licença do bot
 * Apenas administradores podem usar
 */
export const LicenseCommand: Command = {
  name: 'license',
  description: 'Verifica o status da licença do bot',
  aliases: ['licenca', 'lic'],
  parameters: [],
  permissions: [{ resource: 'guild', action: 'manage' }],
  execute: async (context: CommandContext): Promise<CommandResult> => {
    // Importar dinamicamente para evitar circular dependency
    const { getLicenseManager } = await import('../../../index');
    const licenseManager = getLicenseManager();

    // Verificar se validação de licença está habilitada
    if (!licenseManager) {
      return {
        success: true,
        response:
          '⚠️ **Validação de licença desabilitada**\n\n' +
          'O bot está rodando sem validação de licença.\n' +
          'Isso só deve ser usado em ambiente de desenvolvimento.',
        executionTime: 0,
      };
    }

    const { LicenseStatus } = await import('../../../license');
    const status = licenseManager.getStatusInfo();

    // Emoji baseado no status
    const statusEmoji = {
      [LicenseStatus.VALID]: '✅',
      [LicenseStatus.OFFLINE_MODE]: '⚠️',
      [LicenseStatus.INVALID]: '❌',
      [LicenseStatus.EXPIRED]: '⏰',
      [LicenseStatus.VALIDATING]: '🔄',
      [LicenseStatus.UNINITIALIZED]: '❓',
    };

    // Cor baseada no status
    const statusColor = {
      [LicenseStatus.VALID]: 0x00ff00, // Verde
      [LicenseStatus.OFFLINE_MODE]: 0xffaa00, // Laranja
      [LicenseStatus.INVALID]: 0xff0000, // Vermelho
      [LicenseStatus.EXPIRED]: 0xff0000, // Vermelho
      [LicenseStatus.VALIDATING]: 0x0099ff, // Azul
      [LicenseStatus.UNINITIALIZED]: 0x999999, // Cinza
    };

    // Texto do status
    const statusText = {
      [LicenseStatus.VALID]: 'Válida e Ativa',
      [LicenseStatus.OFFLINE_MODE]: 'Modo Offline (Cache)',
      [LicenseStatus.INVALID]: 'Inválida',
      [LicenseStatus.EXPIRED]: 'Expirada',
      [LicenseStatus.VALIDATING]: 'Validando...',
      [LicenseStatus.UNINITIALIZED]: 'Não Inicializada',
    };

    const embed = new EmbedBuilder()
      .setTitle(`${statusEmoji[status.status]} Status da Licença`)
      .setColor(statusColor[status.status])
      .addFields(
        {
          name: '📋 Status',
          value: statusText[status.status],
          inline: true,
        },
        {
          name: '🔑 Chave',
          value: `\`${status.licenseKey}\``,
          inline: true,
        },
        {
          name: '🏠 Servidor Vinculado',
          value: status.guildId ? `\`${status.guildId}\`` : 'Não vinculado',
          inline: false,
        },
        {
          name: '⏰ Expira em',
          value: status.expiresAt
            ? `<t:${Math.floor(new Date(status.expiresAt).getTime() / 1000)}:R>`
            : 'Vitalícia',
          inline: true,
        },
        {
          name: '🔄 Última Validação',
          value: status.lastValidated
            ? `<t:${Math.floor(status.lastValidated.getTime() / 1000)}:R>`
            : 'Nunca',
          inline: true,
        },
        {
          name: '✨ Recursos',
          value: status.features.length > 0 ? status.features.map((f) => `\`${f}\``).join(', ') : 'Nenhum',
          inline: false,
        }
      )
      .setFooter({
        text: status.offlineMode
          ? '⚠️ Modo Offline: O bot está usando cache local. Validação online será tentada na próxima inicialização.'
          : '✓ Conectado à API de licenças',
      })
      .setTimestamp();

    // Adicionar aviso se estiver em modo offline
    if (status.offlineMode) {
      embed.setDescription(
        '⚠️ **Atenção:** O bot está operando em modo offline.\n' +
          'A licença foi validada a partir do cache local.\n' +
          'O cache expira em 7 dias após a última validação online.'
      );
    }

    // Adicionar aviso se licença estiver inválida
    if (status.status === LicenseStatus.INVALID || status.status === LicenseStatus.EXPIRED) {
      embed.setDescription(
        '❌ **Licença Inválida ou Expirada**\n\n' +
          'O bot pode parar de funcionar a qualquer momento.\n' +
          'Entre em contato com o suporte para renovar sua licença.'
      );
    }

    await context.message.reply({ embeds: [embed] });

    return { success: true, executionTime: 0 };
  },
};
