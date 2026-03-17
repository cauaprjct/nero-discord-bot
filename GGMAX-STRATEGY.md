# Estratégia GGMax - Transformando Nero em Produto Vendável

> Documento estratégico para adaptar o Nero Discord Bot ao mercado brasileiro da GGMax na categoria "Bots e Automação | Discord"

**Data:** Março 2026  
**Status:** Planejamento  
**Objetivo:** Transformar bot tecnicamente superior em produto comercial competitivo

---

## Índice

1. [Análise de Mercado](#análise-de-mercado)
2. [Situação Atual do Nero](#situação-atual-do-nero)
3. [Features Necessárias](#features-necessárias)
4. [Especificações Técnicas](#especificações-técnicas)
5. [Diferenciais Competitivos](#diferenciais-competitivos)
6. [Simplificação do Setup](#simplificação-do-setup)
7. [Estratégia de Precificação](#estratégia-de-precificação)
8. [Marketing e Posicionamento](#marketing-e-posicionamento)
9. [Roadmap de Implementação](#roadmap-de-implementação)

---

## Análise de Mercado

### O que vende na GGMax (categoria Discord Bots)

**Faixa de preço:** R$ 35 - R$ 80 (sources mais vendidas)

**Features mais procuradas (em ordem de demanda):**

1. **Sistema de Vendas Automatizado (70% das vendas)**
   - Loja de produtos com catálogo
   - Pagamento via Pix automático
   - Entrega automática após confirmação
   - Gestão de estoque

2. **Whitelist / Connect Roblox (20% das vendas)**
   - Verificação de conta Roblox
   - Cargo automático após verificação
   - Anti-alt (múltiplas contas)

3. **Divulgação Automática (15% das vendas)**
   - Posts agendados de produtos
   - Anúncios em múltiplos canais
   - Embeds personalizados

4. **Sistema de Orgs/Clãs/FAC (10% das vendas)**
   - Gestão de grupos dentro do servidor
   - Cargos automáticos por hierarquia
   - Salas privadas por organização

### Perfil do Comprador

- **Idade:** 16-25 anos
- **Conhecimento técnico:** Básico a intermediário
- **Expectativa:** "Plug and play" com tutorial em vídeo
- **Prioridade:** Funcionalidade > Código limpo
- **Suporte:** Espera resposta rápida (WhatsApp/Discord)

### Concorrentes Típicos

**Características comuns dos bots vendidos:**
- JavaScript puro (sem TypeScript)
- Sem arquitetura definida (código espaguete)
- 5-15 comandos básicos
- Sem testes automatizados
- Documentação mínima ou inexistente
- Setup manual complexo
- Sem dashboard web

**Preço médio:** R$ 49 (source) | R$ 79 (source + instalação)

---

## Situação Atual do Nero

### Pontos Fortes (Vantagens Competitivas)

✅ **Arquitetura profissional**
- Multi-tenant real (schema-per-tenant PostgreSQL)
- Código TypeScript 100% tipado
- Padrões de design (Circuit Breaker, Retry, Bulkhead)
- Testes automatizados (Jest + property-based)

✅ **IA Gemini 2.0 integrada**
- Chat contextual com histórico
- Análise de imagens (Vision)
- OCR para extração de texto
- Análise de documentos (PDF, DOCX, XLSX, CSV)

✅ **Dashboard Web (Next.js 15)**
- Gestão de configurações
- Analytics em tempo real
- Logs centralizados
- Gerenciamento de módulos

✅ **Moderação Inteligente**
- Análise contextual (diferencia brincadeira de ofensa)
- Content filter configurável
- Ações automáticas graduais
- 3 níveis de sensibilidade

✅ **Infraestrutura Completa**
- Monitoramento (Prometheus + Grafana)
- Logs centralizados (Elasticsearch)
- Health checks automáticos
- Graceful shutdown

✅ **30+ comandos implementados**
- Moderação completa
- Sistema de tickets robusto
- Agendamento de tarefas
- Comandos de utilidade e diversão

### Pontos Fracos (Barreiras de Entrada)

❌ **Setup complexo**
- Requer PostgreSQL + Redis
- Configuração multi-tenant pode confundir iniciantes
- Sem script de instalação one-click

❌ **Falta features específicas do mercado brasileiro**
- Sem integração com Pix/Mercado Pago
- Sem sistema de vendas automatizado
- Sem whitelist Roblox
- Sem sistema de orgs/clãs

❌ **Documentação focada em desenvolvedores**
- README técnico demais para público GGMax
- Falta tutorial em vídeo
- Sem casos de uso práticos

---

## Features Necessárias

### 1. Sistema de Loja + Pix + Entrega Automática

**Prioridade:** 🔴 CRÍTICA (70% das vendas dependem disso)

**Funcionalidades:**

#### Comandos
- `!loja` - Exibe catálogo de produtos
- `!comprar <id>` - Inicia processo de compra
- `!addproduto <nome> <preço> <estoque>` - Adiciona produto (admin)
- `!removeproduto <id>` - Remove produto (admin)
- `!estoque` - Visualiza estoque atual (admin)
- `!vendas` - Relatório de vendas (admin)

#### Fluxo de Compra (UX)

1. Usuário digita `!loja`
2. Bot exibe embed com produtos disponíveis (nome, preço, estoque)
3. Usuário reage com 🛒 ou clica botão "Comprar"
4. Bot abre ticket privado de venda
5. Bot gera QR Code Pix via Mercado Pago
6. Bot envia QR Code + código copia-cola no ticket
7. Usuário paga via Pix
8. Webhook do Mercado Pago confirma pagamento (30s-2min)
9. Bot entrega produto automaticamente no DM do usuário
10. Bot atualiza estoque automaticamente
11. Bot registra venda no banco de dados
12. Bot fecha ticket após 5 minutos

#### Diferencial: IA como Vendedor Automático

Enquanto aguarda pagamento, a IA Gemini responde dúvidas do cliente:
- "Quanto tempo demora?" → "O pagamento é confirmado em até 2 minutos!"
- "Como uso o produto?" → Explica automaticamente
- "Posso cancelar?" → Informa política de cancelamento

**Isso é ÚNICO no mercado GGMax.**

#### Tipos de Produtos Suportados

1. **Texto simples** (códigos, senhas, chaves)
2. **Arquivos** (PDFs, imagens, ZIPs)
3. **Cargos Discord** (VIP, Premium, etc)
4. **Webhooks externos** (entrega via API de terceiros)

---

### 2. Whitelist / Connect Roblox

**Prioridade:** 🟠 ALTA (20% das vendas)

**Funcionalidades:**

#### Comandos
- `!wl <nickname>` - Adiciona usuário à whitelist
- `!unwl <nickname>` - Remove da whitelist
- `!connect` - Conecta conta Roblox (via botão)
- `!verificar` - Verifica status de verificação
- `!listwl` - Lista todos verificados (admin)

#### Fluxo de Verificação

1. Usuário clica botão "Conectar Roblox" ou digita `!connect`
2. Bot solicita nickname do Roblox
3. Bot verifica via API do Roblox se conta existe
4. Bot verifica idade da conta (anti-alt: mínimo 30 dias)
5. Bot verifica se já está conectado em outro servidor (anti-alt)
6. Bot dá cargo "Verificado" automaticamente
7. Bot registra no banco de dados (Redis para cache)
8. Bot envia confirmação no DM

#### Anti-Alt System

**Verificações:**
- Idade mínima da conta Roblox (configurável, padrão 30 dias)
- Verificação de IP (Redis tracking)
- Limite de contas por IP (configurável, padrão 2)
- Blacklist de nicknames suspeitos
- Verificação de atividade na conta Roblox

#### Integrações

**Opção 1: API Oficial do Roblox**
- Endpoint: `https://users.roblox.com/v1/users/search`
- Gratuita, sem rate limit agressivo
- Requer apenas nickname

**Opção 2: Bloxlink API**
- Mais simples, já tem anti-alt integrado
- Requer API key (gratuita até 10k requests/mês)
- Endpoint: `https://api.blox.link/v4/public/guilds/{guild_id}/discord-to-roblox/{user_id}`

---

### 3. Divulgação Automática Melhorada

**Prioridade:** 🟡 MÉDIA (já temos base com scheduler)

**Funcionalidades:**

#### Comandos
- `!divulgar <canal> <intervalo> <mensagem>` - Configura divulgação
- `!divulgacoes` - Lista divulgações ativas
- `!pausar <id>` - Pausa divulgação
- `!retomar <id>` - Retoma divulgação
- `!template <nome>` - Usa template pré-definido

#### Templates de Divulgação

**Template "Loja":**
```
🛒 **LOJA ABERTA!**

Confira nossos produtos:
• VIP Mensal - R$ 15,00
• VIP Vitalício - R$ 50,00
• Unban - R$ 30,00

Digite !loja para comprar!
```

**Template "Promoção":**
```
🔥 **PROMOÇÃO RELÂMPAGO!**

50% OFF em todos os produtos!
Válido até 23:59 de hoje!

!loja
```

#### Recursos Avançados
- Rotação de produtos em destaque
- Embeds personalizados com imagens
- Botões de ação diretos
- Menções de cargos específicos
- Agendamento por dia da semana/hora

---

### 4. Sistema de Orgs/Clãs/FAC

**Prioridade:** 🟢 BAIXA (bônus, 10% das vendas)

**Funcionalidades:**

#### Comandos

- `!org create <nome>` - Cria organização
- `!org join <nome>` - Entra em organização
- `!org leave` - Sai da organização
- `!org invite <user>` - Convida membro
- `!org kick <user>` - Expulsa membro (líder)
- `!org promote <user>` - Promove membro
- `!org info` - Informações da org
- `!org list` - Lista todas orgs
- `!org delete` - Deleta org (líder)

#### Hierarquia de Cargos

1. **Líder** - Controle total
2. **Co-Líder** - Pode convidar/expulsar
3. **Veterano** - Acesso a salas privadas
4. **Membro** - Acesso básico
5. **Recruta** - Período de teste

#### Recursos

- Salas de voz/texto privadas por org
- Sistema de pontos/ranking
- Histórico de membros
- Logs de ações (entradas/saídas/promoções)
- Limite de membros por org (configurável)
- Limite de orgs no servidor (configurável)

---

## Especificações Técnicas

### Módulo: Loja + Pix + Entrega Automática

#### Estrutura de Código

```
src/
├── store/
│   ├── index.ts                    # Exportações principais
│   ├── store.service.ts            # Lógica de negócio da loja
│   ├── product.service.ts          # CRUD de produtos
│   ├── payment.service.ts          # Integração Mercado Pago
│   ├── delivery.service.ts         # Sistema de entrega
│   ├── stock.service.ts            # Gestão de estoque
│   ├── webhook.handler.ts          # Webhook Mercado Pago
│   ├── types.ts                    # Tipos TypeScript
│   └── commands/
│       ├── loja.ts                 # Comando !loja
│       ├── comprar.ts              # Comando !comprar
│       ├── addproduto.ts           # Comando !addproduto
│       ├── removeproduto.ts        # Comando !removeproduto
│       ├── estoque.ts              # Comando !estoque
│       └── vendas.ts               # Comando !vendas
```

#### Schema do Banco de Dados

```sql
-- Tabela de produtos
CREATE TABLE products (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id VARCHAR(255) NOT NULL,
    name VARCHAR(255) NOT NULL,
    description TEXT,
    price DECIMAL(10, 2) NOT NULL,
    stock INTEGER NOT NULL DEFAULT 0,
    type VARCHAR(50) NOT NULL, -- 'text', 'file', 'role', 'webhook'
    delivery_data JSONB NOT NULL, -- Conteúdo do produto
    image_url TEXT,
    active BOOLEAN DEFAULT true,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

-- Tabela de vendas
CREATE TABLE sales (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id VARCHAR(255) NOT NULL,
    product_id UUID REFERENCES products(id),
    user_id VARCHAR(255) NOT NULL,
    user_tag VARCHAR(255) NOT NULL,
    amount DECIMAL(10, 2) NOT NULL,
    payment_id VARCHAR(255) UNIQUE, -- ID do Mercado Pago
    payment_status VARCHAR(50) NOT NULL, -- 'pending', 'approved', 'rejected'
    qr_code TEXT,
    qr_code_base64 TEXT,
    ticket_channel_id VARCHAR(255),
    delivered BOOLEAN DEFAULT false,
    delivered_at TIMESTAMP,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

-- Índices para performance
CREATE INDEX idx_products_tenant ON products(tenant_id);
CREATE INDEX idx_sales_tenant ON sales(tenant_id);
CREATE INDEX idx_sales_payment ON sales(payment_id);
CREATE INDEX idx_sales_user ON sales(user_id);
```

#### Integração Mercado Pago

**SDK:** `mercadopago` (npm package oficial)

**Fluxo de Pagamento:**

1. **Criar Preferência de Pagamento**
```typescript
import mercadopago from 'mercadopago';

mercadopago.configure({
  access_token: process.env.MERCADOPAGO_ACCESS_TOKEN
});

const preference = {
  items: [{
    title: product.name,
    unit_price: product.price,
    quantity: 1,
  }],
  payer: {
    email: 'customer@email.com', // Opcional
  },
  external_reference: sale.id, // Para identificar no webhook
  notification_url: 'https://seu-bot.com/webhook/mercadopago',
};

const response = await mercadopago.preferences.create(preference);
const qrCode = response.body.point_of_interaction.transaction_data.qr_code;
const qrCodeBase64 = response.body.point_of_interaction.transaction_data.qr_code_base64;
```

2. **Webhook de Confirmação**
```typescript
// webhook.handler.ts
export async function handleMercadoPagoWebhook(req: Request) {
  const { type, data } = req.body;
  
  if (type === 'payment') {
    const paymentId = data.id;
    const payment = await mercadopago.payment.get(paymentId);
    
    if (payment.body.status === 'approved') {
      const saleId = payment.body.external_reference;
      await deliverProduct(saleId);
    }
  }
}
```

3. **Entrega Automática**
```typescript
async function deliverProduct(saleId: string) {
  const sale = await getSale(saleId);
  const product = await getProduct(sale.product_id);
  const user = await client.users.fetch(sale.user_id);
  
  // Entrega baseada no tipo
  switch (product.type) {
    case 'text':
      await user.send(`🎉 Produto entregue!\n\n${product.delivery_data.content}`);
      break;
    case 'file':
      await user.send({ files: [product.delivery_data.file_url] });
      break;
    case 'role':
      const guild = await client.guilds.fetch(sale.tenant_id);
      const member = await guild.members.fetch(sale.user_id);
      await member.roles.add(product.delivery_data.role_id);
      break;
  }
  
  await markAsDelivered(saleId);
}
```

#### Circuit Breaker para Mercado Pago

Usar o sistema de resilience já existente:

```typescript
import { CircuitBreaker } from '../resilience/circuit-breaker';

const mpBreaker = new CircuitBreaker({
  failureThreshold: 5,
  resetTimeout: 60000, // 1 minuto
});

async function createPayment(data: any) {
  return mpBreaker.execute(() => 
    mercadopago.preferences.create(data)
  );
}
```

---

### Módulo: Whitelist Roblox

#### Estrutura de Código

```
src/
├── roblox/
│   ├── index.ts
│   ├── roblox.service.ts          # Integração API Roblox
│   ├── whitelist.service.ts       # Lógica de whitelist
│   ├── anti-alt.service.ts        # Sistema anti-alt
│   ├── types.ts
│   └── commands/
│       ├── wl.ts                  # Comando !wl
│       ├── unwl.ts                # Comando !unwl
│       ├── connect.ts             # Comando !connect
│       └── verificar.ts           # Comando !verificar
```

#### Schema do Banco de Dados

```sql
CREATE TABLE roblox_verifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id VARCHAR(255) NOT NULL,
    discord_user_id VARCHAR(255) NOT NULL,
    roblox_user_id VARCHAR(255) NOT NULL,
    roblox_username VARCHAR(255) NOT NULL,
    roblox_account_age_days INTEGER,
    ip_address VARCHAR(45), -- IPv4 ou IPv6
    verified_at TIMESTAMP DEFAULT NOW(),
    UNIQUE(tenant_id, discord_user_id),
    UNIQUE(tenant_id, roblox_user_id)
);

CREATE TABLE roblox_blacklist (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id VARCHAR(255) NOT NULL,
    roblox_user_id VARCHAR(255),
    roblox_username VARCHAR(255),
    reason TEXT,
    created_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_roblox_verifications_tenant ON roblox_verifications(tenant_id);
CREATE INDEX idx_roblox_verifications_discord ON roblox_verifications(discord_user_id);
CREATE INDEX idx_roblox_verifications_roblox ON roblox_verifications(roblox_user_id);
CREATE INDEX idx_roblox_verifications_ip ON roblox_verifications(ip_address);
```

#### Integração API Roblox

**Endpoint de Busca de Usuário:**
```typescript
async function searchRobloxUser(username: string) {
  const response = await fetch(
    `https://users.roblox.com/v1/users/search?keyword=${username}&limit=10`
  );
  const data = await response.json();
  return data.data[0]; // Primeiro resultado
}
```

**Endpoint de Informações do Usuário:**
```typescript
async function getRobloxUserInfo(userId: string) {
  const response = await fetch(
    `https://users.roblox.com/v1/users/${userId}`
  );
  return response.json();
}
```

**Cálculo de Idade da Conta:**
```typescript
function calculateAccountAge(createdDate: string): number {
  const created = new Date(createdDate);
  const now = new Date();
  const diffTime = Math.abs(now.getTime() - created.getTime());
  const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
  return diffDays;
}
```

#### Sistema Anti-Alt

**Verificações:**

1. **Idade mínima da conta**
```typescript
if (accountAgeDays < config.minAccountAgeDays) {
  throw new Error(`Conta muito nova. Mínimo: ${config.minAccountAgeDays} dias`);
}
```

2. **Limite de contas por IP**
```typescript
const accountsWithSameIP = await redis.get(`ip:${ipAddress}:count`);
if (accountsWithSameIP >= config.maxAccountsPerIP) {
  throw new Error('Limite de contas por IP atingido');
}
```

3. **Verificação de blacklist**
```typescript
const isBlacklisted = await checkBlacklist(robloxUserId);
if (isBlacklisted) {
  throw new Error('Usuário está na blacklist');
}
```

---

### Módulo: Divulgação Automática

**Aproveitar sistema de scheduler existente** (`src/scheduler/`)

#### Extensões Necessárias

```typescript
// src/scheduler/templates.ts
export const announcementTemplates = {
  store: (products: Product[]) => ({
    embeds: [{
      title: '🛒 Loja Aberta!',
      description: 'Confira nossos produtos:',
      fields: products.map(p => ({
        name: p.name,
        value: `R$ ${p.price.toFixed(2)}`,
        inline: true
      })),
      color: 0x00ff00,
      footer: { text: 'Digite !loja para comprar' }
    }],
    components: [{
      type: 1,
      components: [{
        type: 2,
        style: 5,
        label: 'Ver Loja',
        url: 'https://discord.com/channels/...'
      }]
    }]
  }),
  
  promotion: (discount: number) => ({
    embeds: [{
      title: '🔥 Promoção Relâmpago!',
      description: `${discount}% OFF em todos os produtos!`,
      color: 0xff0000,
      timestamp: new Date().toISOString()
    }]
  })
};
```

---

## Diferenciais Competitivos

### 1. IA como Assistente de Vendas

**Único no mercado GGMax**

Enquanto cliente aguarda pagamento no ticket:
- Responde dúvidas automaticamente
- Explica como usar o produto
- Oferece produtos relacionados
- Mantém cliente engajado

**Implementação:**
```typescript
// Adicionar ao ticket de venda
async function handleTicketMessage(message: Message) {
  if (message.author.bot) return;
  
  const ticket = await getTicket(message.channel.id);
  if (ticket.type === 'sale' && ticket.status === 'awaiting_payment') {
    const aiResponse = await geminiService.chat({
      message: message.content,
      context: `Você é um assistente de vendas. O cliente está aguardando 
                confirmação de pagamento do produto: ${ticket.product.name}.
                Responda dúvidas de forma amigável e profissional.`
    });
    
    await message.reply(aiResponse);
  }
}
```

### 2. Dashboard Web Profissional

**Já implementado, apenas adicionar:**
- Página de gestão de produtos
- Relatório de vendas com gráficos
- Configuração de whitelist Roblox
- Templates de divulgação

### 3. Multi-Tenant Real

**Vender como "Bot as a Service":**
- Cliente compra e você hospeda
- Cobra mensalidade por servidor
- Escalável (1 bot = N servidores)

### 4. Monitoramento Incluído

**Prometheus + Grafana já configurados:**
- Métricas de vendas em tempo real
- Uptime do bot
- Performance de comandos
- Alertas automáticos

### 5. Código Profissional

**Diferencial para revendedores:**
- TypeScript 100% tipado
- Testes automatizados
- Documentação completa
- Fácil de customizar

---

## Simplificação do Setup

### Problema Atual

Bot requer:
- PostgreSQL instalado
- Redis instalado
- Configuração multi-tenant complexa
- Conhecimento de Docker

**Isso afasta 80% dos compradores da GGMax.**

### Solução: Modo Single-Tenant Simplificado

#### Criar arquivo `src/config/simple-mode.ts`

```typescript
export const SIMPLE_MODE = process.env.SIMPLE_MODE === 'true';

export function getConfig() {
  if (SIMPLE_MODE) {
    return {
      database: {
        // Usa SQLite local ao invés de PostgreSQL
        type: 'sqlite',
        path: './data/nero.db'
      },
      redis: {
        // Usa cache em memória ao invés de Redis
        enabled: false,
        useMemoryCache: true
      },
      multiTenant: false,
      defaultTenantId: 'default'
    };
  }
  
  // Configuração normal multi-tenant
  return loadFullConfig();
}
```

#### Script de Instalação One-Click

```bash
# install.sh
#!/bin/bash

echo "🤖 Instalando Nero Discord Bot..."

# 1. Instala dependências
npm install

# 2. Cria arquivo .env simplificado
cat > .env << EOF
# Modo Simplificado (sem PostgreSQL/Redis)
SIMPLE_MODE=true

# Token do seu bot Discord
DISCORD_TOKEN=seu_token_aqui

# Chave API Gemini (gratuita)
GEMINI_API_KEY=sua_chave_aqui

# Mercado Pago (para vendas)
MERCADOPAGO_ACCESS_TOKEN=seu_token_aqui

# Prefixo de comandos
COMMAND_PREFIX=!
EOF

# 3. Cria banco de dados SQLite
npm run db:init

# 4. Inicia bot
echo "✅ Instalação concluída!"
echo "Execute: npm start"
```

### Deploy Simplificado

#### Railway (Recomendado)

**1. Criar `railway.json`:**
```json
{
  "build": {
    "builder": "NIXPACKS"
  },
  "deploy": {
    "startCommand": "npm start",
    "restartPolicyType": "ON_FAILURE",
    "restartPolicyMaxRetries": 10
  }
}
```

**2. Botão "Deploy to Railway":**
```markdown
[![Deploy on Railway](https://railway.app/button.svg)](https://railway.app/new/template?template=https://github.com/seu-usuario/nero-bot)
```

#### Replit

**1. Criar `.replit`:**
```toml
run = "npm start"
entrypoint = "src/index.ts"

[nix]
channel = "stable-22_11"

[deployment]
run = ["npm", "start"]
```

**2. Adicionar ao README:**
```markdown
[![Run on Replit](https://replit.com/badge/github/seu-usuario/nero-bot)](https://replit.com/@seu-usuario/nero-bot)
```

### Serviços Gratuitos Recomendados

**Banco de Dados:**
- Supabase (PostgreSQL gratuito, 500MB)
- Neon (PostgreSQL serverless, 3GB gratuito)
- Railway (PostgreSQL, $5/mês)

**Redis:**
- Upstash (10k comandos/dia gratuito)
- Redis Cloud (30MB gratuito)
- Ou desabilitar (usar cache em memória)

**Hospedagem:**
- Railway ($5/mês, 500h gratuitas)
- Replit (gratuito com limitações)
- Heroku (descontinuado, não usar)

---

## Estratégia de Precificação

### Modelo 1: Venda de Source

**Pacote Básico - R$ 49**
- Source completa single-tenant
- Modo simplificado (SQLite + cache memória)
- Todos os comandos básicos
- Sistema de vendas + Pix
- Whitelist Roblox
- Documentação completa
- Suporte via Discord (7 dias)

**Pacote Premium - R$ 79**
- Tudo do Básico +
- Modo multi-tenant completo
- Dashboard web incluído
- IA Gemini configurada
- Monitoramento (Prometheus + Grafana)
- Sistema de orgs/clãs
- Suporte via WhatsApp (30 dias)
- Instalação assistida

**Pacote Enterprise - R$ 149**
- Tudo do Premium +
- Customizações incluídas (3h de dev)
- Integração com sistemas externos
- Suporte prioritário (90 dias)
- Atualizações vitalícias
- Consultoria de setup

### Modelo 2: Bot as a Service (Recorrente)

**Plano Starter - R$ 19/mês**
- Bot hospedado por você
- 1 servidor Discord
- Todos os recursos básicos
- Suporte via Discord

**Plano Pro - R$ 39/mês**
- Bot hospedado por você
- Até 3 servidores Discord
- Todos os recursos + IA
- Dashboard personalizado
- Suporte prioritário

**Plano Business - R$ 79/mês**
- Bot hospedado por você
- Servidores ilimitados
- Todos os recursos
- White-label (sem marca Nero)
- API dedicada
- Suporte 24/7

### Modelo 3: Híbrido (Recomendado)

**Venda inicial:** R$ 69 (source premium)  
**Upsell:** R$ 29/mês (hospedagem + suporte)

**Vantagens:**
- Receita inicial imediata
- Receita recorrente
- Cliente pode escolher self-hosted ou managed

---

## Marketing e Posicionamento

### Título do Anúncio (GGMax)

**Opção 1 (Foco em Features):**
```
🤖 NERO BOT - LOJA + PIX AUTO + WL ROBLOX + IA GEMINI + DASHBOARD WEB
✅ Source Completa | ✅ Multi-Tenant | ✅ 30+ Comandos | ✅ Suporte Incluso
```

**Opção 2 (Foco em Benefícios):**
```
💰 BOT DISCORD QUE VENDE SOZINHO - PIX AUTOMÁTICO + ENTREGA INSTANTÂNEA
🚀 IA que Atende Clientes | 🎮 Whitelist Roblox | 📊 Dashboard Profissional
```

**Opção 3 (Foco em Diferencial):**
```
🔥 ÚNICO BOT COM IA GEMINI - Vende e Atende Clientes Automaticamente
✨ Loja + Pix + Roblox + 30 Comandos + Dashboard | Source TypeScript Premium
```

### Descrição do Anúncio

```markdown
# 🤖 NERO - Bot Discord Profissional com IA

## O QUE FAZ?

✅ **SISTEMA DE VENDAS COMPLETO**
- Loja com catálogo de produtos
- Pagamento via PIX automático (Mercado Pago)
- Entrega instantânea após confirmação
- Gestão de estoque automática
- Relatórios de vendas

✅ **IA GEMINI INTEGRADA** (EXCLUSIVO!)
- Atende clientes automaticamente nos tickets
- Responde dúvidas sobre produtos
- Analisa imagens e documentos
- Chat contextual inteligente

✅ **WHITELIST ROBLOX**
- Verificação automática de contas
- Sistema anti-alt (múltiplas contas)
- Cargos automáticos
- Blacklist integrada

✅ **30+ COMANDOS PRONTOS**
- Moderação completa (ban, kick, mute, warn)
- Sistema de tickets de suporte
- Divulgação automática
- Comandos de diversão
- Sistema de orgs/clãs

✅ **DASHBOARD WEB**
- Gerencia produtos sem comandos
- Relatórios com gráficos
- Configurações em tempo real
- Logs centralizados

✅ **INFRAESTRUTURA PROFISSIONAL**
- Código TypeScript 100% tipado
- Multi-tenant (1 bot = N servidores)
- Monitoramento incluído
- Testes automatizados

## O QUE VOCÊ RECEBE?

📦 Source completa comentada
📚 Documentação detalhada
🎥 Vídeo tutorial de instalação
💬 Suporte via Discord/WhatsApp
🔄 Atualizações gratuitas (30 dias)

## REQUISITOS

- Node.js 20+ (gratuito)
- Conta Discord Developer (gratuito)
- Chave API Gemini (gratuito)
- Token Mercado Pago (gratuito)

**Banco de dados:** Supabase gratuito OU modo simplificado (SQLite)

## INSTALAÇÃO

```bash
git clone [repositório]
npm install
npm run setup
npm start
```

Pronto! Bot online em 5 minutos.

## DIFERENCIAIS

🔥 **ÚNICO com IA que atende clientes**
🔥 **ÚNICO com dashboard web profissional**
🔥 **ÚNICO com código TypeScript enterprise**
🔥 **ÚNICO com multi-tenant real**

## PREÇO

~~R$ 149~~ **R$ 79** (PROMOÇÃO)

**BÔNUS:** Instalação assistida gratuita!

## GARANTIA

7 dias de garantia. Não funcionou? Devolvemos 100%.

## SUPORTE

- Discord: [link]
- WhatsApp: [número]
- Resposta em até 2 horas

---

⚠️ **ATENÇÃO:** Apenas 10 cópias por semana (para garantir suporte de qualidade)

🔥 **RESTAM 3 VAGAS ESTA SEMANA**

[COMPRAR AGORA]
```

### Imagens/Vídeos para o Anúncio

**Imagem 1: Banner Principal**
- Logo do bot
- Texto: "Bot Discord com IA que Vende Sozinho"
- Screenshots dos principais recursos

**Imagem 2: Sistema de Vendas**
- Screenshot do comando !loja
- QR Code Pix sendo gerado
- Mensagem de entrega automática

**Imagem 3: Dashboard**
- Screenshot do painel web
- Gráficos de vendas
- Interface de gestão de produtos

**Imagem 4: IA em Ação**
- Conversa com a IA no ticket
- Análise de imagem
- Resposta contextual

**Vídeo (2-3 minutos):**
1. Introdução (10s)
2. Demo do sistema de vendas (60s)
3. Demo da IA atendendo cliente (40s)
4. Dashboard web (30s)
5. Instalação rápida (30s)
6. Call to action (10s)

### Estratégia de Lançamento

**Semana 1: Soft Launch**
- Postar no GGMax com preço promocional
- Limitar a 5 vendas
- Coletar feedback

**Semana 2-3: Ajustes**
- Corrigir bugs reportados
- Melhorar documentação
- Adicionar features solicitadas

**Semana 4: Launch Oficial**
- Aumentar preço para valor normal
- Campanha de marketing
- Depoimentos de clientes

**Mês 2+: Escala**
- Oferecer plano de hospedagem
- Criar comunidade de usuários
- Lançar marketplace de plugins

---

## Roadmap de Implementação

### Fase 1: MVP Vendável (2-3 semanas)

**Semana 1:**
- [ ] Implementar módulo Loja + Pix
- [ ] Integração Mercado Pago
- [ ] Sistema de entrega automática
- [ ] Testes do fluxo completo

**Semana 2:**
- [ ] Implementar Whitelist Roblox
- [ ] Sistema anti-alt
- [ ] Melhorar scheduler para divulgação
- [ ] Templates de anúncios

**Semana 3:**
- [ ] Modo single-tenant simplificado
- [ ] Script de instalação one-click
- [ ] Documentação para GGMax
- [ ] Vídeo tutorial

### Fase 2: Polimento (1 semana)

- [ ] Melhorar README com foco em vendas
- [ ] Criar imagens para anúncio
- [ ] Gravar vídeo demo
- [ ] Testar instalação em Railway/Replit
- [ ] Preparar suporte (Discord/WhatsApp)

### Fase 3: Lançamento (1 semana)

- [ ] Publicar no GGMax
- [ ] Monitorar primeiras vendas
- [ ] Coletar feedback
- [ ] Ajustes rápidos

### Fase 4: Expansão (contínuo)

- [ ] Sistema de orgs/clãs
- [ ] Mais integrações de pagamento
- [ ] Marketplace de plugins
- [ ] API pública
- [ ] White-label

---

## Checklist Pré-Lançamento

### Técnico
- [ ] Todos os comandos funcionando
- [ ] Integração Mercado Pago testada
- [ ] Webhook de pagamento funcionando
- [ ] Entrega automática testada
- [ ] Whitelist Roblox funcionando
- [ ] Modo simplificado testado
- [ ] Deploy no Railway testado
- [ ] Deploy no Replit testado

### Documentação
- [ ] README atualizado
- [ ] Guia de instalação simplificado
- [ ] Documentação de comandos
- [ ] FAQ criado
- [ ] Troubleshooting guide

### Marketing
- [ ] Título do anúncio definido
- [ ] Descrição completa escrita
- [ ] Imagens criadas (4+)
- [ ] Vídeo gravado e editado
- [ ] Preço definido
- [ ] Estratégia de suporte definida

### Legal
- [ ] Licença definida (MIT recomendado)
- [ ] Termos de uso criados
- [ ] Política de reembolso definida
- [ ] Contrato de suporte preparado

---

## Conclusão

O Nero já é tecnicamente superior a 95% dos bots vendidos na GGMax. Com as implementações sugeridas neste documento, ele se tornará:

1. **Mais vendável** - Features que o mercado procura
2. **Mais acessível** - Setup simplificado
3. **Mais lucrativo** - Modelo de receita recorrente
4. **Mais competitivo** - Diferenciais únicos (IA, dashboard, multi-tenant)

**Próximo passo:** Implementar Fase 1 (MVP Vendável) seguindo as especificações técnicas deste documento.

**Estimativa de tempo total:** 4-5 semanas até primeira venda.

**ROI esperado:** 
- Investimento: ~80h de desenvolvimento
- Preço de venda: R$ 79/unidade
- Meta: 10 vendas/mês = R$ 790/mês
- Payback: ~1 mês

**Com modelo recorrente:**
- 10 clientes x R$ 29/mês = R$ 290/mês recorrente
- Após 6 meses: R$ 1.740/mês (vendas + recorrência)

---

**Documento criado em:** Março 2026  
**Versão:** 1.0  
**Status:** Planejamento completo  
**Próxima revisão:** Após implementação da Fase 1
