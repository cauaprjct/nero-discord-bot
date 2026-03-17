import { EmbedBuilder } from 'discord.js';
import { Command, CommandContext, CommandResult } from '../../commands/interfaces/ICommandHandler';
import { OrgService } from '../org.service';
import { RANK_LABELS, OrgRank } from '../types';

// !org <subcommand> — Unified organization command
// Subcommands: create, join, leave, invite, kick, promote, demote, info, list, delete, members, logs
export function createOrgCommand(orgService: OrgService): Command {
  return {
    name: 'org',
    description: 'Gerenciar organizações/clãs',
    aliases: ['clan', 'cla', 'fac', 'faccao'],
    parameters: [
      { name: 'subcomando', description: 'create, join, leave, kick, promote, demote, info, list, delete, members, logs', type: 'string', required: true },
    ],
    permissions: [],
    rateLimit: { maxRequests: 5, windowMs: 15000, perUser: true },
    execute: async (context: CommandContext): Promise<CommandResult> => {
      const startTime = Date.now();
      const sub = context.args[0]?.toLowerCase();

      if (!sub) {
        return { success: false, error: orgHelpText(), executionTime: Date.now() - startTime };
      }

      if (!context.guildId) {
        return { success: false, error: 'Este comando só funciona em servidores.', executionTime: Date.now() - startTime };
      }

      try {
        switch (sub) {
          case 'create':
          case 'criar':
            return await handleCreate(context, orgService, startTime);
          case 'join':
          case 'entrar':
            return await handleJoin(context, orgService, startTime);
          case 'leave':
          case 'sair':
            return await handleLeave(context, orgService, startTime);
          case 'kick':
          case 'expulsar':
            return await handleKick(context, orgService, startTime);
          case 'promote':
          case 'promover':
            return await handlePromote(context, orgService, startTime);
          case 'demote':
          case 'rebaixar':
            return await handleDemote(context, orgService, startTime);
          case 'info':
            return await handleInfo(context, orgService, startTime);
          case 'list':
          case 'listar':
            return await handleList(context, orgService, startTime);
          case 'delete':
          case 'deletar':
          case 'disband':
            return await handleDelete(context, orgService, startTime);
          case 'members':
          case 'membros':
            return await handleMembers(context, orgService, startTime);
          case 'logs':
          case 'historico':
            return await handleLogs(context, orgService, startTime);
          default:
            return { success: false, error: orgHelpText(), executionTime: Date.now() - startTime };
        }
      } catch (error) {
        return {
          success: false,
          error: error instanceof Error ? error.message : 'Erro ao executar comando.',
          executionTime: Date.now() - startTime,
        };
      }
    },
  };
}

function orgHelpText(): string {
  return [
    '🏴 **Organizações — Comandos:**',
    '',
    '`!org create <nome> <tag>` — Criar organização',
    '`!org join <nome>` — Entrar em uma org',
    '`!org leave` — Sair da org atual',
    '`!org kick @user` — Expulsar membro',
    '`!org promote @user` — Promover membro',
    '`!org demote @user` — Rebaixar membro',
    '`!org info [nome]` — Ver info da org',
    '`!org members [nome]` — Ver membros',
    '`!org list` — Listar todas as orgs',
    '`!org logs` — Histórico de ações',
    '`!org delete` — Deletar sua org (líder)',
  ].join('\n');
}

// ─── Subcommand Handlers ─────────────────────────────────────────────────────

async function handleCreate(ctx: CommandContext, svc: OrgService, st: number): Promise<CommandResult> {
  if (ctx.args.length < 3) {
    return { success: false, error: 'Use: `!org create <nome> <tag>`\nExemplo: `!org create "Elite Squad" ES`', executionTime: Date.now() - st };
  }

  let name: string;
  let tag: string;
  const fullArgs = ctx.args.slice(1).join(' ');

  if (fullArgs.startsWith('"')) {
    const closeQuote = fullArgs.indexOf('"', 1);
    if (closeQuote === -1) return { success: false, error: 'Feche as aspas do nome.', executionTime: Date.now() - st };
    name = fullArgs.substring(1, closeQuote);
    tag = fullArgs.substring(closeQuote + 1).trim().split(' ')[0];
  } else {
    const parts = ctx.args.slice(1);
    tag = parts[parts.length - 1];
    name = parts.slice(0, -1).join(' ');
  }

  if (!name || !tag) {
    return { success: false, error: 'Informe nome e tag. Exemplo: `!org create Warriors WR`', executionTime: Date.now() - st };
  }

  const org = await svc.createOrg(ctx.tenantId, ctx.guildId!, {
    name, tag, leaderId: ctx.userId,
  });

  const embed = new EmbedBuilder()
    .setTitle(`🏴 Organização Criada!`)
    .setDescription(`**${org.name}** [${org.tag}]`)
    .addFields(
      { name: '👑 Líder', value: `<@${org.leaderId}>`, inline: true },
      { name: '🏷️ Tag', value: org.tag, inline: true },
      { name: '👥 Membros', value: '1', inline: true },
    )
    .setColor(org.color)
    .setTimestamp()
    .setFooter({ text: 'Use !org join ' + org.name + ' para entrar' });

  if (org.textChannelId) embed.addFields({ name: '💬 Canal', value: `<#${org.textChannelId}>` });

  await ctx.message.reply({ embeds: [embed] });
  return { success: true, executionTime: Date.now() - st };
}

async function handleJoin(ctx: CommandContext, svc: OrgService, st: number): Promise<CommandResult> {
  if (ctx.args.length < 2) {
    return { success: false, error: 'Use: `!org join <nome ou tag>`', executionTime: Date.now() - st };
  }

  const orgName = ctx.args.slice(1).join(' ');
  const org = await svc.getOrgByName(ctx.tenantId, orgName);
  if (!org) return { success: false, error: `Organização "${orgName}" não encontrada. Use \`!org list\`.`, executionTime: Date.now() - st };

  await svc.joinOrg(ctx.tenantId, org.id, ctx.userId, ctx.message.author.tag);
  await ctx.message.reply(`✅ Você entrou na **${org.name}** [${org.tag}] como 🆕 Recruta!`);
  return { success: true, executionTime: Date.now() - st };
}

async function handleLeave(ctx: CommandContext, svc: OrgService, st: number): Promise<CommandResult> {
  const result = await svc.leaveOrg(ctx.tenantId, ctx.userId);
  await ctx.message.reply(`👋 Você saiu da **${result.orgName}**.`);
  return { success: true, executionTime: Date.now() - st };
}

async function handleKick(ctx: CommandContext, svc: OrgService, st: number): Promise<CommandResult> {
  const target = ctx.message.mentions.members?.first();
  if (!target) return { success: false, error: 'Mencione o usuário. Exemplo: `!org kick @user`', executionTime: Date.now() - st };

  const userOrg = await svc.getUserOrg(ctx.tenantId, ctx.userId);
  if (!userOrg) return { success: false, error: 'Você não está em nenhuma organização.', executionTime: Date.now() - st };

  await svc.kickMember(ctx.tenantId, userOrg.orgId, ctx.userId, target.id);
  await ctx.message.reply(`🚫 <@${target.id}> foi expulso(a) da **${userOrg.orgName}**.`);
  return { success: true, executionTime: Date.now() - st };
}

async function handlePromote(ctx: CommandContext, svc: OrgService, st: number): Promise<CommandResult> {
  const target = ctx.message.mentions.members?.first();
  if (!target) return { success: false, error: 'Mencione o usuário. Exemplo: `!org promote @user`', executionTime: Date.now() - st };

  const userOrg = await svc.getUserOrg(ctx.tenantId, ctx.userId);
  if (!userOrg) return { success: false, error: 'Você não está em nenhuma organização.', executionTime: Date.now() - st };

  const newRank = await svc.promoteMember(ctx.tenantId, userOrg.orgId, ctx.userId, target.id);
  await ctx.message.reply(`⬆️ <@${target.id}> promovido(a) para ${RANK_LABELS[newRank]}!`);
  return { success: true, executionTime: Date.now() - st };
}

async function handleDemote(ctx: CommandContext, svc: OrgService, st: number): Promise<CommandResult> {
  const target = ctx.message.mentions.members?.first();
  if (!target) return { success: false, error: 'Mencione o usuário. Exemplo: `!org demote @user`', executionTime: Date.now() - st };

  const userOrg = await svc.getUserOrg(ctx.tenantId, ctx.userId);
  if (!userOrg) return { success: false, error: 'Você não está em nenhuma organização.', executionTime: Date.now() - st };

  const newRank = await svc.demoteMember(ctx.tenantId, userOrg.orgId, ctx.userId, target.id);
  await ctx.message.reply(`⬇️ <@${target.id}> rebaixado(a) para ${RANK_LABELS[newRank]}.`);
  return { success: true, executionTime: Date.now() - st };
}

async function handleInfo(ctx: CommandContext, svc: OrgService, st: number): Promise<CommandResult> {
  let org;
  if (ctx.args.length >= 2) {
    org = await svc.getOrgByName(ctx.tenantId, ctx.args.slice(1).join(' '));
  } else {
    const userOrg = await svc.getUserOrg(ctx.tenantId, ctx.userId);
    if (userOrg) org = await svc.getOrg(ctx.tenantId, userOrg.orgId);
  }

  if (!org) return { success: false, error: 'Organização não encontrada. Use `!org info <nome>` ou entre em uma org.', executionTime: Date.now() - st };

  const memberCount = await svc.countMembers(org.id);

  const embed = new EmbedBuilder()
    .setTitle(`🏴 ${org.name} [${org.tag}]`)
    .setDescription(org.description || 'Sem descrição.')
    .addFields(
      { name: '👑 Líder', value: `<@${org.leaderId}>`, inline: true },
      { name: '👥 Membros', value: `${memberCount}/${org.maxMembers}`, inline: true },
      { name: '⭐ Nível', value: `${org.level} (${org.points} pts)`, inline: true },
      { name: '🏷️ Tag', value: org.tag, inline: true },
      { name: '📅 Criada em', value: new Date(org.createdAt).toLocaleDateString('pt-BR'), inline: true },
    )
    .setColor(org.color)
    .setTimestamp()
    .setFooter({ text: 'Nero Bot • Organizações' });

  if (org.textChannelId) embed.addFields({ name: '💬 Canal', value: `<#${org.textChannelId}>`, inline: true });
  if (org.roleId) embed.addFields({ name: '🎨 Cargo', value: `<@&${org.roleId}>`, inline: true });

  await ctx.message.reply({ embeds: [embed] });
  return { success: true, executionTime: Date.now() - st };
}

async function handleList(ctx: CommandContext, svc: OrgService, st: number): Promise<CommandResult> {
  const orgs = await svc.listOrgs(ctx.tenantId);

  if (orgs.length === 0) {
    await ctx.message.reply('🏴 Nenhuma organização ativa. Use `!org create <nome> <tag>` para criar.');
    return { success: true, executionTime: Date.now() - st };
  }

  const lines = await Promise.all(orgs.map(async (o, i) => {
    const count = await svc.countMembers(o.id);
    return `**${i + 1}.** 🏴 **${o.name}** [${o.tag}] — 👥 ${count}/${o.maxMembers} | ⭐ Lvl ${o.level} | 👑 <@${o.leaderId}>`;
  }));

  const embed = new EmbedBuilder()
    .setTitle('🏴 Organizações do Servidor')
    .setDescription(lines.join('\n\n'))
    .addFields({ name: 'Total', value: orgs.length.toString(), inline: true })
    .setColor(0x00bfff)
    .setTimestamp()
    .setFooter({ text: '!org join <nome> para entrar • !org info <nome> para detalhes' });

  await ctx.message.reply({ embeds: [embed] });
  return { success: true, executionTime: Date.now() - st };
}

async function handleMembers(ctx: CommandContext, svc: OrgService, st: number): Promise<CommandResult> {
  let org;
  if (ctx.args.length >= 2) {
    org = await svc.getOrgByName(ctx.tenantId, ctx.args.slice(1).join(' '));
  } else {
    const userOrg = await svc.getUserOrg(ctx.tenantId, ctx.userId);
    if (userOrg) org = await svc.getOrg(ctx.tenantId, userOrg.orgId);
  }

  if (!org) return { success: false, error: 'Use `!org members <nome>` ou entre em uma org.', executionTime: Date.now() - st };

  const members = await svc.getMembers(org.id);
  const lines = members.map((m) => {
    return `${RANK_LABELS[m.rank]} <@${m.userId}> — ${m.points} pts`;
  });

  const embed = new EmbedBuilder()
    .setTitle(`👥 Membros — ${org.name} [${org.tag}]`)
    .setDescription(lines.join('\n') || 'Nenhum membro.')
    .addFields({ name: 'Total', value: `${members.length}/${org.maxMembers}`, inline: true })
    .setColor(org.color)
    .setTimestamp()
    .setFooter({ text: 'Nero Bot • Organizações' });

  await ctx.message.reply({ embeds: [embed] });
  return { success: true, executionTime: Date.now() - st };
}

async function handleLogs(ctx: CommandContext, svc: OrgService, st: number): Promise<CommandResult> {
  const userOrg = await svc.getUserOrg(ctx.tenantId, ctx.userId);
  if (!userOrg) return { success: false, error: 'Você não está em nenhuma organização.', executionTime: Date.now() - st };

  // Only co-leader+ can view logs
  if (userOrg.rank !== OrgRank.LEADER && userOrg.rank !== OrgRank.CO_LEADER) {
    return { success: false, error: 'Apenas líderes e co-líderes podem ver os logs.', executionTime: Date.now() - st };
  }

  const logs = await svc.getLogs(userOrg.orgId, 15);
  if (logs.length === 0) {
    await ctx.message.reply('📋 Nenhum log registrado.');
    return { success: true, executionTime: Date.now() - st };
  }

  const lines = logs.map((l) => {
    const time = new Date(l.createdAt).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' });
    const target = l.targetId ? ` → <@${l.targetId}>` : '';
    return `\`${time}\` **${l.action}** por <@${l.actorId}>${target}${l.details ? ` | ${l.details}` : ''}`;
  });

  const embed = new EmbedBuilder()
    .setTitle(`📋 Logs — ${userOrg.orgName}`)
    .setDescription(lines.join('\n'))
    .setColor(0x9966ff)
    .setTimestamp()
    .setFooter({ text: 'Últimas 15 ações' });

  await ctx.message.reply({ embeds: [embed] });
  return { success: true, executionTime: Date.now() - st };
}

async function handleDelete(ctx: CommandContext, svc: OrgService, st: number): Promise<CommandResult> {
  const userOrg = await svc.getUserOrg(ctx.tenantId, ctx.userId);
  if (!userOrg) return { success: false, error: 'Você não está em nenhuma organização.', executionTime: Date.now() - st };

  await svc.deleteOrg(ctx.tenantId, userOrg.orgId, ctx.userId, ctx.guildId!);
  await ctx.message.reply(`🗑️ Organização **${userOrg.orgName}** foi dissolvida. Canais e cargos foram removidos.`);
  return { success: true, executionTime: Date.now() - st };
}
