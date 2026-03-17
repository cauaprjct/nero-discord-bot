# 🤖 NERO BOT — Bot Discord Profissional com IA

> **O bot mais completo da GGMax.** Loja com Pix automático, IA Gemini, Whitelist Roblox, Dashboard Web, 50+ comandos.

---

## ✅ O QUE FAZ?

### 🛒 SISTEMA DE VENDAS COMPLETO
- Loja com catálogo de produtos e botões de compra
- **Pagamento via PIX automático** (Mercado Pago)
- Entrega instantânea após confirmação (código, arquivo, cargo, webhook)
- Gestão de estoque automática com proteção contra overselling
- Relatórios de vendas com gráficos (faturamento, top produtos, conversão)

### 🧠 IA GEMINI INTEGRADA (EXCLUSIVO!)
- **Atende clientes automaticamente** nos tickets de venda enquanto você dorme
- Responde dúvidas sobre produtos, tempo de pagamento, como usar
- Chat contextual inteligente com histórico
- Analisa imagens e documentos
- Moderação inteligente (diferencia brincadeira de ofensa real)

### 🎮 WHITELIST ROBLOX
- Verificação automática de contas Roblox
- **Sistema anti-alt com 7 verificações** (idade Roblox/Discord, duplicatas, blacklist, banidos, cross-server)
- Cargos automáticos após verificação
- Painel de verificação com botões

### 📢 DIVULGAÇÃO AUTOMÁTICA
- Posts agendados com cron (a cada X minutos/horas/dias)
- **5 templates pré-definidos** (loja, promoção, novo produto, etc.)
- Rotação automática de produtos em destaque
- Multi-canal + menção de cargos

### 🏴 SISTEMA DE ORGANIZAÇÕES / CLÃS
- Criar/entrar/sair/convidar/expulsar/promover
- **5 ranks**: Líder → Co-Líder → Veterano → Membro → Recruta
- Canais privados automáticos (texto + voz) por organização
- Cargo Discord por org (cor personalizada)
- Sistema de pontos e nível

### 🛡️ 50+ COMANDOS PRONTOS
- Moderação completa (ban, kick, mute, warn, clear)
- Tickets de suporte com archival
- Administração (slowmode, lock, announce)
- Informações (serverinfo, userinfo, avatar)
- Diversão (8ball, coinflip, dice, meme, poll)

### 📊 DASHBOARD WEB (Next.js)
- Gerencia produtos sem precisar de comandos
- Relatórios com gráficos
- Configurações em tempo real
- Logs centralizados

### 🏗️ INFRAESTRUTURA PROFISSIONAL
- Código **TypeScript 100% tipado**
- Multi-tenant (1 bot = N servidores)
- Circuit Breaker em todas as APIs externas
- Monitoramento (Prometheus + Grafana)
- Testes automatizados

---

## 📦 O QUE VOCÊ RECEBE?

- ✅ Source completa comentada (TypeScript)
- ✅ 50+ comandos prontos
- ✅ Loja + Pix + Entrega Automática
- ✅ Whitelist Roblox + Anti-Alt
- ✅ Divulgação Automática com Templates
- ✅ Sistema de Orgs/Clãs
- ✅ IA Gemini integrada
- ✅ Dashboard Web (Next.js)
- ✅ Documentação completa (COMMANDS.md)
- ✅ Script de instalação one-click
- ✅ Deploy configs (Railway + Replit)
- ✅ Suporte incluso

---

## ⚡ INSTALAÇÃO EM 5 MINUTOS

### Opção 1: Script automático
```bash
# Linux/Mac
chmod +x install.sh && ./install.sh

# Windows
install.bat
```

### Opção 2: Manual
```bash
npm install
cp .env.example .env
# Edite o .env com suas chaves
npx tsc
npm run db:migrate
npm start
```

### Opção 3: Railway (hospedagem cloud)
1. Fork o repositório
2. Crie conta no [Railway](https://railway.app)
3. New Project → Deploy from GitHub
4. Adicione PostgreSQL como addon
5. Configure as variáveis de ambiente
6. Deploy! ✅

---

## 🔑 REQUISITOS (todos gratuitos)

| Serviço | Para quê | Custo |
|---------|----------|-------|
| [Node.js 20+](https://nodejs.org) | Rodar o bot | Grátis |
| [Discord Developer](https://discord.com/developers) | Token do bot | Grátis |
| [Google AI Studio](https://aistudio.google.com) | Chave da IA Gemini | Grátis |
| [Mercado Pago](https://mercadopago.com.br/developers) | Token para Pix | Grátis |
| [Supabase](https://supabase.com) ou [Neon](https://neon.tech) | Banco de dados PostgreSQL | Grátis (500MB) |

**Redis é OPCIONAL** — o bot usa cache em memória por padrão.

---

## 📁 ESTRUTURA DO PROJETO

```
nero-discord/
├── src/
│   ├── store/          ← 🛒 Loja + Pix + Entrega
│   ├── roblox/         ← 🎮 Whitelist Roblox
│   ├── broadcast/      ← 📢 Divulgação Automática
│   ├── orgs/           ← 🏴 Organizações/Clãs
│   ├── ai/             ← 🧠 IA Gemini
│   ├── commands/       ← ⚙️ 25+ comandos base
│   ├── tickets/        ← 🎫 Sistema de Tickets
│   ├── moderation/     ← 🛡️ Moderação Inteligente
│   ├── scheduler/      ← ⏰ Agendador
│   ├── resilience/     ← 🔄 Circuit Breaker
│   ├── monitoring/     ← 📊 Prometheus + Grafana
│   └── ...
├── dashboard/          ← 📊 Dashboard Next.js
├── database/           ← 🗄️ Migrations SQL
├── monitoring/         ← 📈 Docker configs
├── install.sh          ← 🚀 Instalação Linux/Mac
├── install.bat         ← 🚀 Instalação Windows
├── railway.json        ← 🚂 Deploy Railway
├── .replit             ← 💻 Deploy Replit
├── COMMANDS.md         ← 📋 Lista de comandos
└── .env.example        ← ⚙️ Configuração
```

---

## 🔥 DIFERENCIAIS (SÓ O NERO TEM)

| Feature | Nero | Outros bots GGMax |
|---------|------|-------------------|
| IA atendendo clientes | ✅ Gemini 2.0 | ❌ |
| Dashboard Web | ✅ Next.js | ❌ |
| Multi-tenant | ✅ 1 bot = N servers | ❌ |
| TypeScript tipado | ✅ 100% | ❌ JS puro |
| Circuit Breaker | ✅ Em todas APIs | ❌ |
| Anti-alt Roblox | ✅ 7 verificações | ❌ Básico |
| Estoque com lock | ✅ Previne overselling | ❌ |
| Templates de divulgação | ✅ 5 pré-definidos | ❌ |
| Orgs com canais privados | ✅ Text + Voice + Role | ❌ |
| Testes automatizados | ✅ Jest | ❌ |
| Monitoramento | ✅ Prometheus + Grafana | ❌ |
| Instalação one-click | ✅ Script interativo | ❌ |

---

## 💰 COMO CONFIGURAR A LOJA

1. Obtenha seu token do Mercado Pago em [mercadopago.com.br/developers](https://www.mercadopago.com.br/developers)
2. Cole no `.env`: `MERCADOPAGO_ACCESS_TOKEN=seu_token`
3. Configure a URL do webhook: `WEBHOOK_BASE_URL=https://seu-dominio.com`
4. Adicione produtos: `!addproduto "VIP" 15.00 100 role 123456789`
5. Pronto! Clientes usam `!loja` para comprar e pagam via Pix

**Para testes locais:** use [ngrok](https://ngrok.com) para expor o webhook: `ngrok http 3001`

---

## ❓ FAQ

**Precisa de Docker?**
Não! Use Supabase/Neon (PostgreSQL gratuito na nuvem) + Redis desabilitado.

**Funciona no Railway/Replit?**
Sim! Já vem com configs prontas (`railway.json` e `.replit`).

**Precisa pagar algo?**
Não. Todos os serviços necessários têm tier gratuito.

**Posso revender?**
A licença é MIT — você pode usar, modificar e revender livremente.

**Como funciona o Pix automático?**
O bot gera QR Code via Mercado Pago → usuário paga → webhook confirma → bot entrega automaticamente.

**A IA custa?**
Gemini API tem tier gratuito generoso. Para a maioria dos servidores, o uso é 100% gratuito.

---

## 📞 SUPORTE

- Discord: [seu servidor de suporte]
- WhatsApp: [seu número]
- Resposta em até 2 horas

---

> **Nero Bot** — O bot Discord mais completo do mercado brasileiro. 🚀
