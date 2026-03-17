# 📋 Nero Bot — Lista de Comandos

> Prefixo padrão: `!` (configurável no .env)

---

## 🛒 Loja + Pix + Entrega Automática

| Comando | Descrição | Permissão |
|---------|-----------|-----------|
| `!loja [categoria]` | Exibe catálogo de produtos com botões de compra | Todos |
| `!comprar <id ou nome> [qtd]` | Inicia compra — abre ticket + gera QR Code Pix | Todos |
| `!addproduto <nome> <preço> <estoque> <tipo> <conteúdo>` | Adiciona produto à loja | Admin |
| `!removeproduto <id ou nome>` | Remove/desativa produto | Admin |
| `!estoque` | Mostra estoque de todos os produtos | Admin |
| `!estoque <id>` | Mostra estoque de um produto específico | Admin |
| `!estoque set <id> <qtd>` | Define estoque manualmente | Admin |
| `!estoque add <id> <item1> <item2>...` | Adiciona itens únicos ao estoque (tipo text) | Admin |
| `!vendas [período]` | Relatório de vendas (dia/semana/mes/ano/total) | Admin |

**Tipos de produto:** `text` (código/chave), `file` (arquivo), `role` (cargo Discord), `webhook` (notificação externa)

**Exemplo:** `!addproduto "VIP Mensal" 15.00 100 role 1234567890123456`

---

## 🎮 Whitelist Roblox

| Comando | Descrição | Permissão |
|---------|-----------|-----------|
| `!connect <roblox_username>` | Vincular sua conta Roblox (self-service) | Todos |
| `!verificar <roblox_username>` | Alias de !connect | Todos |
| `!wl @user <roblox_username>` | Forçar whitelist (bypass anti-alt) | Admin |
| `!unwl [@user]` | Desvincular conta Roblox (própria ou de outro) | Todos/Admin |
| `!listwl [página]` | Listar todos os usuários verificados | Admin |

**Anti-Alt automático:** Verifica idade da conta Roblox/Discord, contas duplicadas, blacklist, contas banidas.

---

## 📢 Divulgação Automática

| Comando | Descrição | Permissão |
|---------|-----------|-----------|
| `!divulgar <#canal> <cron> <mensagem ou template>` | Criar divulgação automática | Admin |
| `!divulgacoes` | Listar todas as divulgações | Admin |
| `!pausar <id>` | Pausar divulgação ativa | Admin |
| `!retomar <id>` | Retomar divulgação pausada | Admin |
| `!template list` | Listar templates disponíveis | Admin |
| `!template view <nome>` | Ver detalhes do template | Admin |
| `!template preview <nome>` | Pré-visualizar template | Admin |
| `!template delete <nome>` | Deletar template personalizado | Admin |

**Expressões cron comuns:**
- `*/30 * * * *` → a cada 30 minutos
- `0 */2 * * *` → a cada 2 horas
- `0 9,15,21 * * *` → às 9h, 15h e 21h
- `0 12 * * 1-5` → meio-dia, segunda a sexta

**Templates pré-definidos:** `loja`, `promocao`, `novo_produto`, `estoque_baixo`, `boas_vindas`

**Exemplo com template:** `!divulgar #vendas "0 */3 * * *" template:loja`

---

## 🏴 Organizações / Clãs

| Comando | Descrição | Permissão |
|---------|-----------|-----------|
| `!org create <nome> <tag>` | Criar organização | Todos |
| `!org join <nome>` | Entrar em uma organização | Todos |
| `!org leave` | Sair da organização atual | Todos |
| `!org kick @user` | Expulsar membro (precisa outrank) | Co-Líder+ |
| `!org promote @user` | Promover membro | Co-Líder+ |
| `!org demote @user` | Rebaixar membro | Co-Líder+ |
| `!org info [nome]` | Ver informações da organização | Todos |
| `!org members [nome]` | Ver lista de membros | Todos |
| `!org list` | Listar todas as organizações | Todos |
| `!org logs` | Ver histórico de ações | Co-Líder+ |
| `!org delete` | Dissolver organização (deleta canais e cargo) | Líder |

**Hierarquia:** 👑 Líder → ⚔️ Co-Líder → 🛡️ Veterano → 👤 Membro → 🆕 Recruta

**Aliases:** `!clan`, `!cla`, `!fac`, `!faccao`

---

## 🛡️ Moderação

| Comando | Descrição | Permissão |
|---------|-----------|-----------|
| `!ban @user [motivo]` | Banir usuário | Admin |
| `!kick @user [motivo]` | Expulsar usuário | Admin |
| `!mute @user [tempo]` | Silenciar usuário | Admin |
| `!warn @user [motivo]` | Dar advertência | Admin |
| `!clear <quantidade>` | Limpar mensagens | Admin |

---

## ⚙️ Administração

| Comando | Descrição | Permissão |
|---------|-----------|-----------|
| `!slowmode <segundos>` | Definir slowmode no canal | Admin |
| `!lock` | Trancar canal | Admin |
| `!unlock` | Destrancar canal | Admin |
| `!announce <mensagem>` | Enviar anúncio | Admin |
| `!nick @user <novo_nick>` | Alterar apelido | Admin |

---

## ℹ️ Informações

| Comando | Descrição |
|---------|-----------|
| `!serverinfo` | Informações do servidor |
| `!userinfo [@user]` | Informações do usuário |
| `!avatar [@user]` | Avatar do usuário |
| `!banner [@user]` | Banner do usuário |
| `!roleinfo <cargo>` | Informações de um cargo |

---

## 🎲 Diversão

| Comando | Descrição |
|---------|-----------|
| `!8ball <pergunta>` | Bola 8 mágica |
| `!coinflip` | Cara ou coroa |
| `!dice [lados]` | Rolar dados |
| `!meme` | Meme aleatório |
| `!poll <pergunta>` | Criar enquete |

---

## 🔧 Utilidade

| Comando | Descrição |
|---------|-----------|
| `!ping` | Verificar latência do bot |
| `!help [comando]` | Lista de comandos / ajuda |
| `!info` | Informações do bot |
| `!config` | Ver configurações |

---

## 📊 Total de Comandos

| Módulo | Comandos |
|--------|----------|
| Loja + Pix | 6 (+3 subcomandos estoque) |
| Whitelist Roblox | 4 |
| Divulgação | 5 (+3 subcomandos template) |
| Organizações | 1 (+12 subcomandos) |
| Moderação | 5 |
| Administração | 5 |
| Informações | 5 |
| Diversão | 5 |
| Utilidade | 4 |
| **Total** | **~50+ comandos** |
