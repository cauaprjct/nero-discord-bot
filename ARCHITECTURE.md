# Arquitetura do Nero Discord Bot

## Visão Geral

O Nero Discord Bot é uma plataforma SaaS multi-tenant que fornece serviços de bot Discord com capacidades avançadas de IA. Este documento descreve a arquitetura implementada.

## Estrutura de Diretórios

```
nero-discord-bot/
├── src/
│   ├── ai/               # Serviço de IA (Gemini 2.0)
│   ├── analytics/         # Engine de analytics e relatórios
│   ├── audit/             # Sistema de auditoria
│   ├── backup/            # Backup automatizado
│   ├── broadcast/         # Divulgações automáticas + templates
│   │   └── commands/      # divulgar, divulgacoes, pausar, retomar, template
│   ├── commands/          # Handler de comandos + implementações
│   │   ├── implementations/
│   │   │   ├── admin/     # slowmode, lock, unlock, announce, nick
│   │   │   ├── ai/        # ask, analyze, ocr, document
│   │   │   ├── fun/       # 8ball, coinflip, dice, meme, poll
│   │   │   ├── info/      # serverinfo, userinfo, avatar, banner, roleinfo
│   │   │   ├── moderation/# ban, kick, mute, warn, clear
│   │   │   ├── scheduling/# schedule, schedules, cancel
│   │   │   ├── tickets/   # ticket, close, add, remove
│   │   │   └── utility/   # help, ping, info, config
│   │   └── interfaces/    # Interfaces de comandos
│   ├── config/            # Configurações tipadas
│   ├── context/           # Análise contextual de mensagens
│   ├── core/              # BotCore, ModuleManager, BaseModule
│   ├── database/          # PostgreSQL + Redis clients + migrations
│   ├── documents/         # Processamento de documentos (PDF)
│   ├── health/            # Health checks
│   ├── moderation/        # Engine de moderação + content filter
│   ├── monitoring/        # Prometheus + Elasticsearch exporters
│   ├── ocr/               # OCR para imagens
│   ├── orgs/              # Sistema de organizações/clãs
│   │   └── commands/      # org (create, join, leave, kick, promote, etc.)
│   ├── permissions/       # Sistema de permissões granular
│   ├── plugins/           # Sistema de plugins
│   ├── resilience/        # Circuit breaker, retry, bulkhead
│   ├── roblox/            # Whitelist Roblox + anti-alt
│   │   └── commands/      # connect, wl, unwl, listwl
│   ├── scheduler/         # Agendamento de tarefas (cron)
│   ├── scripts/           # Scripts utilitários (verify-setup)
│   ├── store/             # Loja automatizada (Mercado Pago)
│   │   └── commands/      # loja, comprar, vendas, addproduto, removeproduto, estoque
│   ├── tickets/           # Sistema de tickets de suporte
│   ├── types/             # Tipos TypeScript compartilhados
│   ├── usage/             # Rastreamento de uso de API
│   ├── utils/             # Logger (Winston)
│   ├── webhooks/          # Webhooks para integrações externas
│   └── welcome/           # Sistema de boas-vindas
├── dashboard/             # Painel web Next.js
├── monitoring/            # Configs Prometheus/Grafana
├── database/              # Scripts SQL de inicialização
├── tests/                 # Testes unitários e integração (347 testes)
├── docs/                  # Documentação técnica
└── docker-compose.yml     # Infra completa
```

## Componentes Principais

### 1. Configuração (src/config)

Gerencia todas as configurações da aplicação através de variáveis de ambiente. Utiliza dotenv para carregar configurações de arquivos .env.

**Responsabilidades:**
- Carregar variáveis de ambiente
- Validar configurações obrigatórias
- Fornecer interface tipada para configurações

### 2. Camada de Dados (src/database)

#### PostgreSQL Client
- Pool de conexões configurável
- Suporte a transações
- Query logging
- Health checks

#### Redis Client
- Conexão com retry automático
- Operações básicas (get, set, del, incr)
- Health checks
- Suporte a TTL

#### Migrations
- Sistema de versionamento de schema
- Execução idempotente
- Rastreamento de migrations executadas

### 3. Sistema de Logging (src/utils/logger)

Utiliza Winston para logging estruturado:
- Logs em arquivo (error.log, combined.log)
- Console colorido em desenvolvimento
- Formato JSON para produção
- Níveis configuráveis

### 4. Health Checks (src/health)

Monitora saúde dos componentes:
- Database connectivity
- Redis connectivity
- Latency measurements
- Status agregado (healthy/degraded/unhealthy)

## Isolamento Multi-Tenant

### Database Isolation

O sistema implementa schema-per-tenant no PostgreSQL:

```sql
-- Cada tenant tem seu próprio schema
CREATE SCHEMA tenant_123;
CREATE SCHEMA tenant_456;

-- Tabelas são criadas em cada schema
CREATE TABLE tenant_123.users (...);
CREATE TABLE tenant_456.users (...);
```

**Vantagens:**
- Isolamento forte de dados
- Backup/restore por tenant
- Queries mais simples (sem filtro por tenant_id)

### Redis Namespacing

Chaves Redis são prefixadas com tenant ID:

```
tenant:123:session:user456
tenant:123:rate_limit:cmd_help
tenant:456:session:user789
```

## Fluxo de Inicialização

1. Carrega configurações do ambiente (dotenv)
2. Inicializa logger (Winston)
3. Conecta ao cache (Redis ou in-memory fallback)
4. Verifica conexão com PostgreSQL
5. Inicializa CommandHandler e registra todos os comandos
6. Inicializa módulo Store (se habilitado e DB conectado)
7. Inicializa módulo Roblox (se habilitado e DB conectado)
8. Inicializa módulo Broadcast (se DB conectado)
9. Inicializa módulo Orgs (se DB conectado)
10. Cria cliente Discord e conecta ao gateway
11. Registra serviços com o cliente Discord (on ClientReady)
12. Inicia broadcasts ativos

## Tratamento de Erros

### Estratégia em Camadas

1. **Application Level**: Try-catch em operações críticas
2. **Database Level**: Retry automático em falhas transientes
3. **Redis Level**: Reconexão automática
4. **Process Level**: Graceful shutdown em SIGTERM/SIGINT

### Logging de Erros

Todos os erros são registrados com:
- Stack trace completo
- Contexto da operação
- Timestamp
- Severity level

## Testes

### Estrutura de Testes

- **Unit Tests**: 21 suítes, 347 testes cobrindo AI, Commands, Core, Resilience, Moderation, Permissions, OCR, Documents, Context, Audit, Backup, Health, Config, Types e Multi-tenant
- **Integration Tests**: Testam interação entre componentes (TODO)
- **Property-Based Tests**: Verificam propriedades universais (TODO)

### Ferramentas

- Jest: Framework de testes
- ts-jest: Suporte a TypeScript
- fast-check: Property-based testing

## Referências

- [Design Técnico Completo](.kiro/specs/nero-discord/design.md)
- [Requisitos](.kiro/specs/nero-discord/requirements.md)
- [Tasks](.kiro/specs/nero-discord/tasks.md)
