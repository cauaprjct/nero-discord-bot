# 🤖 Nero Discord Bot - Guia do Cliente

## 📦 O que você recebeu

Você adquiriu o **Nero Discord Bot** com licença vitalícia! Este bot oferece:

- ✅ Sistema de loja integrado
- ✅ Whitelist automática para Roblox
- ✅ Sistema de organizações multi-servidor
- ✅ Comandos de moderação avançados
- ✅ Sistema de broadcast
- ✅ Integração com IA (OpenAI)
- ✅ Dashboard web administrativo

---

## 🚀 Instalação Rápida

### 1. Pré-requisitos

- Node.js 18+ instalado
- PostgreSQL 14+ instalado
- Conta Discord Developer
- Sua chave de licença (enviada por email)

### 2. Configuração Inicial

```bash
# 1. Extrair arquivos
unzip nero-discord-bot.zip
cd nero-discord

# 2. Instalar dependências
npm install

# 3. Configurar variáveis de ambiente
cp .env.example .env
```

### 3. Configurar .env

Abra o arquivo `.env` e preencha:

```env
# ═══════════════════════════════════════════════════════
# 🔑 LICENÇA (OBRIGATÓRIO)
# ═══════════════════════════════════════════════════════
LICENSE_KEY=SUA-CHAVE-AQUI
LICENSE_API_URL=https://licenses.nero-bot.com
LICENSE_VALIDATION_ENABLED=true

# ═══════════════════════════════════════════════════════
# 🤖 DISCORD BOT
# ═══════════════════════════════════════════════════════
DISCORD_TOKEN=seu-token-do-bot
DISCORD_CLIENT_ID=seu-client-id
DISCORD_CLIENT_SECRET=seu-client-secret

# ═══════════════════════════════════════════════════════
# 🗄️ BANCO DE DADOS
# ═══════════════════════════════════════════════════════
DATABASE_URL=postgresql://usuario:senha@localhost:5432/nero_bot

# ═══════════════════════════════════════════════════════
# 🎮 ROBLOX (Opcional)
# ═══════════════════════════════════════════════════════
ROBLOX_API_KEY=sua-chave-roblox
ROBLOX_UNIVERSE_ID=seu-universe-id

# ═══════════════════════════════════════════════════════
# 🤖 OPENAI (Opcional)
# ═══════════════════════════════════════════════════════
OPENAI_API_KEY=sua-chave-openai
```

### 4. Criar Bot no Discord

1. Acesse: https://discord.com/developers/applications
2. Clique em "New Application"
3. Dê um nome ao seu bot
4. Vá em "Bot" → "Add Bot"
5. Copie o Token e cole em `DISCORD_TOKEN`
6. Em "OAuth2" → "General", copie:
   - Client ID → `DISCORD_CLIENT_ID`
   - Client Secret → `DISCORD_CLIENT_SECRET`

### 5. Configurar Banco de Dados

```bash
# Criar banco de dados
createdb nero_bot

# Executar migrations
npm run migrate
```

### 6. Iniciar o Bot

```bash
npm start
```

Se tudo estiver correto, você verá:

```
[INFO] License validated successfully
[INFO] Bot is ready! Logged in as NeroBot#1234
[INFO] Serving 1 guild(s)
```

---

## 🔑 Ativação da Licença

### Primeira Execução

Na primeira vez que você iniciar o bot:

1. O bot validará sua licença com nosso servidor
2. A licença será vinculada ao seu servidor Discord
3. Um cache local será criado para modo offline

### Verificar Status da Licença

No Discord, use o comando:

```
!license
```

Você verá informações como:
- ✅ Status da licença
- 🔑 Chave (mascarada)
- 🏠 Servidor vinculado
- ⏰ Data de expiração (vitalícia)
- 🔄 Última validação

### Modo Offline

Se o servidor de licenças estiver offline:
- O bot continuará funcionando por até 7 dias
- Usará o cache local validado
- Tentará reconectar automaticamente

---

## 📚 Comandos Principais

### Moderação
- `!ban @usuário [motivo]` - Banir usuário
- `!kick @usuário [motivo]` - Expulsar usuário
- `!mute @usuário [tempo]` - Silenciar usuário
- `!warn @usuário [motivo]` - Advertir usuário
- `!clear [quantidade]` - Limpar mensagens

### Administração
- `!slowmode [segundos]` - Configurar modo lento
- `!lock` - Trancar canal
- `!unlock` - Destrancar canal
- `!announce [mensagem]` - Fazer anúncio
- `!license` - Ver status da licença

### Utilidade
- `!ping` - Ver latência do bot
- `!help` - Ver todos os comandos
- `!info` - Informações do bot
- `!serverinfo` - Informações do servidor
- `!userinfo @usuário` - Informações do usuário

### Loja (Store)
- `!store` - Ver produtos disponíveis
- `!buy [produto]` - Comprar produto
- `!inventory` - Ver seu inventário

---

## 🌐 Dashboard Web

O bot inclui um dashboard web para administração:

```bash
cd dashboard
npm install
npm run dev
```

Acesse: http://localhost:3000

Funcionalidades:
- 📊 Analytics em tempo real
- 📝 Logs de ações
- 🛡️ Gerenciamento de moderação
- 🔧 Configuração de módulos
- 🔐 Gerenciamento de permissões
- 🪝 Configuração de webhooks

---

## ❓ Problemas Comuns

### "License validation failed"

**Causa:** Chave de licença inválida ou expirada

**Solução:**
1. Verifique se copiou a chave corretamente
2. Certifique-se de que não há espaços extras
3. Entre em contato com o suporte se persistir

### "Cannot connect to database"

**Causa:** PostgreSQL não está rodando ou credenciais incorretas

**Solução:**
```bash
# Verificar se PostgreSQL está rodando
pg_isready

# Testar conexão
psql -U usuario -d nero_bot
```

### "Bot não responde a comandos"

**Causa:** Permissões insuficientes ou prefixo incorreto

**Solução:**
1. Verifique se o bot tem permissões de "Administrator"
2. Confirme o prefixo no `.env` (padrão: `!`)
3. Teste com `!ping`

### "License already bound to another guild"

**Causa:** Tentando usar a mesma licença em múltiplos servidores

**Solução:**
- Cada licença funciona em apenas 1 servidor Discord
- Para usar em outro servidor, adquira uma nova licença
- Ou entre em contato para transferir a licença

---

## 🆘 Suporte

### Suporte Incluído (30 dias)

Você tem direito a 30 dias de suporte gratuito via:
- 💬 Discord: [Link do servidor de suporte]
- 📧 Email: suporte@nero-bot.com
- 📱 WhatsApp: [Número]

### Após 30 dias

- Suporte via Discord (comunidade)
- Documentação completa em: https://docs.nero-bot.com
- Suporte premium disponível (R$ 147/6 meses)

---

## 🔄 Atualizações

### Atualizações Gratuitas (1 ano)

Você tem direito a 1 ano de atualizações gratuitas!

Para atualizar:

```bash
# Backup do banco de dados
pg_dump nero_bot > backup.sql

# Baixar nova versão
# (link enviado por email)

# Extrair e substituir arquivos
unzip nero-discord-bot-v2.0.0.zip

# Instalar novas dependências
npm install

# Executar migrations
npm run migrate

# Reiniciar bot
npm start
```

### Após 1 ano

- Atualizações de segurança: Gratuitas
- Novas funcionalidades: Disponíveis por R$ 97/ano
- Ou continue usando a versão atual indefinidamente

---

## 📜 Termos de Uso

### ✅ Permitido

- Usar em 1 servidor Discord
- Customizar comandos e configurações
- Modificar aparência (cores, mensagens)
- Usar para fins comerciais (seu servidor)

### ❌ Proibido

- Revender ou redistribuir o bot
- Compartilhar sua chave de licença
- Usar em múltiplos servidores com 1 licença
- Remover sistema de licenciamento
- Fazer engenharia reversa para burlar proteções

### ⚠️ Violações

Violações dos termos resultarão em:
1. Revogação imediata da licença
2. Bloqueio do bot
3. Sem direito a reembolso

---

## 💡 Dicas de Uso

### Performance

- Use PostgreSQL em SSD para melhor performance
- Configure índices no banco para queries rápidas
- Monitore uso de memória com `!info`

### Segurança

- Nunca compartilhe seu `.env`
- Use senhas fortes no banco de dados
- Mantenha o bot sempre atualizado
- Configure backup automático do banco

### Customização

- Edite mensagens em `src/config/messages.ts`
- Customize cores em `src/config/colors.ts`
- Adicione comandos personalizados em `src/commands/custom/`

---

## 🎉 Aproveite seu Bot!

Obrigado por adquirir o Nero Discord Bot!

Se tiver dúvidas, não hesite em entrar em contato com o suporte.

**Bom uso! 🚀**

---

**Versão:** 1.0.0  
**Última atualização:** 16/03/2026  
**Licença:** Vitalícia (1 servidor)
