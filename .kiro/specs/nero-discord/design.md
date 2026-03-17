# Design Técnico - Nero Discord Bot

## Visão Geral

O Nero Discord Bot é uma plataforma SaaS multi-tenant que fornece serviços de bot Discord com capacidades avançadas de IA. O sistema é projetado para suportar múltiplos clientes simultaneamente, cada um com sua própria instância isolada e configurável do bot. A arquitetura modular permite que clientes ativem apenas os recursos necessários, otimizando custos e complexidade.

### Objetivos de Design

- **Isolamento Multi-Tenant**: Cada cliente opera em ambiente completamente isolado com dados e configurações separados
- **Modularidade**: Arquitetura baseada em plugins permite ativação/desativação de funcionalidades por cliente
- **Escalabilidade**: Suporte para crescimento horizontal através de múltiplas instâncias de worker
- **Resiliência**: Falhas em módulos individuais não afetam o sistema como um todo
- **Extensibilidade**: API de plugins permite desenvolvimento de funcionalidades customizadas sem modificar código core
- **Observabilidade**: Logging, métricas e auditoria completos para troubleshooting e análise

### Tecnologias Principais

- **Runtime**: Node.js 20+ com TypeScript
- **Discord API**: discord.js v14
- **IA**: Google Gemini 2.5 API (text e vision)
- **Banco de Dados**: PostgreSQL (dados relacionais) + Redis (cache e sessões)
- **Message Queue**: Redis Streams para processamento assíncrono
- **Dashboard**: React + Next.js com autenticação OAuth2
- **OCR/Document Processing**: Gemini Vision API + pdf-parse
- **Monitoring**: Prometheus + Grafana
- **Logging**: Winston + Elasticsearch


## Arquitetura

### Arquitetura de Alto Nível

```mermaid
graph TB
    subgraph "Client Layer"
        DC[Discord Clients]
        WEB[Web Dashboard]
        EXT[External Systems]
    end
    
    subgraph "API Gateway Layer"
        GW[API Gateway]
        AUTH[Auth Service]
    end
    
    subgraph "Application Layer"
        BOT[Bot Core Service]
        CMD[Command Handler]
        AI[AI Service]
        MOD[Moderation Engine]
        PLUGIN[Plugin Manager]
    end
    
    subgraph "Processing Layer"
        OCR[OCR Processor]
        DOC[Document Analyzer]
        CTX[Context Analyzer]
        SCHED[Scheduler]
    end
    
    subgraph "Data Layer"
        PG[(PostgreSQL)]
        REDIS[(Redis)]
        ES[(Elasticsearch)]
    end
    
    subgraph "External Services"
        GEMINI[Gemini 2.5 API]
        DISCORD[Discord API]
    end
    
    DC --> GW
    WEB --> GW
    EXT --> GW
    GW --> AUTH
    GW --> BOT
    BOT --> CMD
    BOT --> AI
    BOT --> MOD
    BOT --> PLUGIN
    CMD --> OCR
    CMD --> DOC
    MOD --> CTX
    BOT --> SCHED
    AI --> GEMINI
    BOT --> DISCORD
    BOT --> PG
    BOT --> REDIS
    BOT --> ES
```

### Arquitetura Multi-Tenant

O sistema implementa isolamento multi-tenant através de:

1. **Tenant ID**: Cada cliente recebe um UUID único que identifica sua instância
2. **Database Isolation**: Schemas PostgreSQL separados por tenant (schema-per-tenant pattern)
3. **Redis Namespacing**: Prefixo de chaves Redis com tenant ID
4. **Process Isolation**: Cada tenant pode ter worker dedicado ou compartilhar workers com isolamento de contexto
5. **Configuration Isolation**: Configurações armazenadas por tenant com validação de acesso

```mermaid
graph LR
    subgraph "Tenant A"
        BOTA[Bot Instance A]
        CONFA[Config A]
        DBA[(Schema A)]
    end
    
    subgraph "Tenant B"
        BOTB[Bot Instance B]
        CONFB[Config B]
        DBB[(Schema B)]
    end
    
    subgraph "Shared Infrastructure"
        CORE[Core Services]
        REDIS[(Redis Cache)]
        QUEUE[Message Queue]
    end
    
    BOTA --> CORE
    BOTB --> CORE
    BOTA --> DBA
    BOTB --> DBB
    BOTA --> REDIS
    BOTB --> REDIS
    CORE --> QUEUE
```


## Componentes e Interfaces

### 1. Bot Core Service

Componente central que gerencia ciclo de vida do bot e coordena todos os módulos.

**Responsabilidades:**
- Gerenciar conexões Discord por tenant
- Rotear eventos Discord para handlers apropriados
- Coordenar inicialização e shutdown de módulos
- Implementar circuit breakers para serviços externos
- Gerenciar reconexão automática

**Interface:**
```typescript
interface IBotCore {
  // Lifecycle
  initialize(tenantId: string, config: TenantConfig): Promise<void>;
  shutdown(tenantId: string): Promise<void>;
  
  // Event routing
  registerEventHandler(event: DiscordEvent, handler: EventHandler): void;
  emitEvent(tenantId: string, event: DiscordEvent, data: any): Promise<void>;
  
  // Module management
  loadModule(tenantId: string, moduleId: string): Promise<void>;
  unloadModule(tenantId: string, moduleId: string): Promise<void>;
  
  // Health check
  getHealth(tenantId: string): HealthStatus;
}
```

### 2. Command Handler

Processa comandos com prefixo e gerencia registro de comandos.

**Responsabilidades:**
- Parsear mensagens para identificar comandos
- Validar sintaxe e parâmetros
- Executar comandos com timeout
- Gerenciar rate limiting por usuário/canal
- Fornecer help e autocomplete

**Interface:**
```typescript
interface ICommandHandler {
  // Command registration
  registerCommand(tenantId: string, command: Command): void;
  unregisterCommand(tenantId: string, commandName: string): void;
  
  // Command execution
  executeCommand(
    tenantId: string,
    message: Message,
    commandName: string,
    args: string[]
  ): Promise<CommandResult>;
  
  // Rate limiting
  checkRateLimit(tenantId: string, userId: string, commandName: string): boolean;
  
  // Help system
  getCommandHelp(tenantId: string, commandName?: string): string;
}

interface Command {
  name: string;
  description: string;
  aliases?: string[];
  parameters: Parameter[];
  permissions: Permission[];
  rateLimit?: RateLimit;
  execute: (context: CommandContext) => Promise<CommandResult>;
}
```

### 3. AI Service

Integração com Gemini 2.5 API para processamento de linguagem natural e visão.

**Responsabilidades:**
- Gerenciar chamadas à API Gemini
- Manter contexto conversacional
- Implementar retry logic e circuit breaker
- Gerenciar rate limits da API
- Aplicar personalidade customizada por tenant

**Interface:**
```typescript
interface IAIService {
  // Text processing
  processText(
    tenantId: string,
    prompt: string,
    context?: ConversationContext
  ): Promise<AIResponse>;
  
  // Vision processing
  analyzeImage(
    tenantId: string,
    imageUrl: string,
    prompt?: string
  ): Promise<VisionAnalysis>;
  
  // Context management
  getContext(tenantId: string, channelId: string, userId: string): ConversationContext;
  updateContext(tenantId: string, context: ConversationContext): void;
  clearContext(tenantId: string, channelId: string): void;
  
  // Configuration
  setPersonality(tenantId: string, personality: PersonalityConfig): void;
}

interface ConversationContext {
  channelId: string;
  userId: string;
  messages: ContextMessage[];
  maxMessages: number;
  createdAt: Date;
  updatedAt: Date;
}
```


### 4. Moderation Engine

Motor de moderação automática com análise contextual.

**Responsabilidades:**
- Analisar mensagens em tempo real
- Detectar spam, toxicidade e conteúdo impróprio
- Executar ações de moderação (warn, mute, kick, ban)
- Gerenciar whitelist e blacklist
- Integrar com Context Analyzer

**Interface:**
```typescript
interface IModerationEngine {
  // Content analysis
  analyzeMessage(
    tenantId: string,
    message: Message
  ): Promise<ModerationResult>;
  
  analyzeImage(
    tenantId: string,
    imageUrl: string
  ): Promise<ModerationResult>;
  
  // Action execution
  executeAction(
    tenantId: string,
    action: ModerationAction,
    target: User,
    reason: string
  ): Promise<void>;
  
  // Configuration
  updateRules(tenantId: string, rules: ModerationRules): void;
  addToWhitelist(tenantId: string, term: string): void;
  addToBlacklist(tenantId: string, term: string): void;
}

interface ModerationResult {
  isViolation: boolean;
  confidence: number;
  categories: ViolationCategory[];
  suggestedAction: ModerationAction;
  context: ContextAnalysis;
}
```

### 5. Context Analyzer

Analisa contexto conversacional para decisões de moderação mais precisas.

**Responsabilidades:**
- Avaliar histórico de mensagens do canal
- Considerar reputação do usuário
- Diferenciar uso educacional de uso ofensivo
- Fornecer score de confiança
- Aprender com correções manuais

**Interface:**
```typescript
interface IContextAnalyzer {
  // Context analysis
  analyzeContext(
    tenantId: string,
    message: Message,
    channelHistory: Message[]
  ): Promise<ContextAnalysis>;
  
  // User reputation
  getUserReputation(tenantId: string, userId: string): Promise<UserReputation>;
  updateReputation(tenantId: string, userId: string, delta: number): Promise<void>;
  
  // Learning
  recordCorrection(
    tenantId: string,
    messageId: string,
    wasCorrect: boolean,
    moderatorNote?: string
  ): Promise<void>;
}

interface ContextAnalysis {
  conversationTopic: string;
  sentiment: number; // -1 to 1
  isEducational: boolean;
  isQuote: boolean;
  confidenceScore: number;
  relevantHistory: Message[];
}
```

### 6. OCR Processor

Extrai texto de imagens usando Gemini Vision API.

**Responsabilidades:**
- Processar imagens em formatos suportados
- Extrair texto com OCR
- Retornar confiança da extração
- Validar tamanho e formato de imagem

**Interface:**
```typescript
interface IOCRProcessor {
  // OCR processing
  extractText(
    tenantId: string,
    imageUrl: string
  ): Promise<OCRResult>;
  
  // Validation
  validateImage(imageUrl: string): Promise<ImageValidation>;
}

interface OCRResult {
  text: string;
  confidence: number;
  language?: string;
  boundingBoxes?: BoundingBox[];
}
```

### 7. Document Analyzer

Analisa documentos (PDF, DOCX, XLSX, CSV) e extrai conteúdo.

**Responsabilidades:**
- Processar múltiplos formatos de documento
- Extrair texto e metadados
- Integrar com AI Service para interpretação
- Validar tamanho e formato

**Interface:**
```typescript
interface IDocumentAnalyzer {
  // Document processing
  analyzeDocument(
    tenantId: string,
    fileUrl: string,
    fileType: DocumentType
  ): Promise<DocumentAnalysis>;
  
  // Query document content
  queryDocument(
    tenantId: string,
    documentId: string,
    question: string
  ): Promise<string>;
}

interface DocumentAnalysis {
  documentId: string;
  text: string;
  metadata: DocumentMetadata;
  pageCount?: number;
  summary?: string;
}
```


### 8. Permission System

Sistema de controle de acesso granular baseado em roles.

**Responsabilidades:**
- Verificar permissões antes de executar comandos
- Gerenciar hierarquia de roles
- Suportar permissões por comando, módulo e canal
- Fornecer mensagens de erro descritivas

**Interface:**
```typescript
interface IPermissionSystem {
  // Permission checks
  hasPermission(
    tenantId: string,
    userId: string,
    permission: Permission,
    context?: PermissionContext
  ): Promise<boolean>;
  
  // Role management
  assignRole(tenantId: string, userId: string, roleId: string): Promise<void>;
  removeRole(tenantId: string, userId: string, roleId: string): Promise<void>;
  
  // Configuration
  definePermission(tenantId: string, permission: PermissionDefinition): void;
  setRoleHierarchy(tenantId: string, hierarchy: RoleHierarchy): void;
}

interface Permission {
  resource: string; // command, module, channel
  action: string; // execute, view, manage
  scope?: string; // specific resource ID
}
```

### 9. Plugin Manager

Gerencia carregamento e execução de plugins customizados.

**Responsabilidades:**
- Carregar plugins de diretório configurado
- Validar estrutura e dependências
- Registrar comandos e event handlers de plugins
- Isolar execução de plugins
- Suportar hot-reload

**Interface:**
```typescript
interface IPluginManager {
  // Plugin lifecycle
  loadPlugin(tenantId: string, pluginPath: string): Promise<PluginInfo>;
  unloadPlugin(tenantId: string, pluginId: string): Promise<void>;
  reloadPlugin(tenantId: string, pluginId: string): Promise<void>;
  
  // Plugin discovery
  discoverPlugins(directory: string): Promise<PluginInfo[]>;
  
  // Plugin execution
  executePluginCommand(
    tenantId: string,
    pluginId: string,
    command: string,
    context: CommandContext
  ): Promise<any>;
}

interface Plugin {
  id: string;
  name: string;
  version: string;
  author: string;
  dependencies?: string[];
  
  // Lifecycle hooks
  onLoad?(context: PluginContext): Promise<void>;
  onUnload?(context: PluginContext): Promise<void>;
  
  // Command registration
  commands?: Command[];
  
  // Event handlers
  eventHandlers?: EventHandler[];
}
```

### 10. Audit Logger

Sistema de logging e auditoria completo.

**Responsabilidades:**
- Registrar todas as ações relevantes
- Fornecer consulta de logs
- Exportar logs em múltiplos formatos
- Gerenciar retenção de logs

**Interface:**
```typescript
interface IAuditLogger {
  // Logging
  logAction(tenantId: string, action: AuditAction): Promise<void>;
  logError(tenantId: string, error: Error, context?: any): Promise<void>;
  logCommand(tenantId: string, command: CommandExecution): Promise<void>;
  
  // Querying
  queryLogs(tenantId: string, query: LogQuery): Promise<AuditLog[]>;
  
  // Export
  exportLogs(
    tenantId: string,
    query: LogQuery,
    format: 'json' | 'csv'
  ): Promise<string>;
}

interface AuditAction {
  type: ActionType;
  actor: string; // user ID or system
  target?: string; // affected resource
  details: any;
  timestamp: Date;
  result: 'success' | 'failure';
}
```

### 11. Webhook Handler

Gerencia webhooks para integrações externas.

**Responsabilidades:**
- Enviar eventos para URLs configuradas
- Implementar retry com backoff exponencial
- Suportar autenticação customizada
- Registrar tentativas de envio

**Interface:**
```typescript
interface IWebhookHandler {
  // Webhook management
  registerWebhook(tenantId: string, webhook: WebhookConfig): Promise<string>;
  unregisterWebhook(tenantId: string, webhookId: string): Promise<void>;
  
  // Event sending
  sendEvent(
    tenantId: string,
    webhookId: string,
    event: WebhookEvent
  ): Promise<WebhookResult>;
  
  // Retry management
  retryFailedWebhook(tenantId: string, attemptId: string): Promise<void>;
}

interface WebhookConfig {
  url: string;
  events: string[];
  headers?: Record<string, string>;
  retryPolicy: RetryPolicy;
}
```


### 12. Scheduler

Sistema de agendamento de comandos e tarefas.

**Responsabilidades:**
- Agendar comandos para execução futura
- Suportar agendamentos recorrentes
- Executar comandos no horário agendado
- Gerenciar cancelamento de agendamentos

**Interface:**
```typescript
interface IScheduler {
  // Schedule management
  scheduleCommand(
    tenantId: string,
    schedule: ScheduleConfig
  ): Promise<string>;
  
  cancelSchedule(tenantId: string, scheduleId: string): Promise<void>;
  
  // Query schedules
  getSchedules(tenantId: string, filter?: ScheduleFilter): Promise<Schedule[]>;
  
  // Execution
  executeScheduledCommand(scheduleId: string): Promise<void>;
}

interface ScheduleConfig {
  command: string;
  args: string[];
  schedule: CronExpression | Date;
  recurring: boolean;
  timezone?: string;
}
```

### 13. Ticket System

Sistema de tickets de suporte.

**Responsabilidades:**
- Criar canais privados para tickets
- Gerenciar participantes do ticket
- Arquivar histórico ao fechar
- Categorizar e numerar tickets

**Interface:**
```typescript
interface ITicketSystem {
  // Ticket lifecycle
  createTicket(
    tenantId: string,
    userId: string,
    category: string,
    initialMessage: string
  ): Promise<Ticket>;
  
  closeTicket(
    tenantId: string,
    ticketId: string,
    closedBy: string,
    reason?: string
  ): Promise<void>;
  
  // Ticket management
  addParticipant(tenantId: string, ticketId: string, userId: string): Promise<void>;
  removeParticipant(tenantId: string, ticketId: string, userId: string): Promise<void>;
  
  // Query
  getTicket(tenantId: string, ticketId: string): Promise<Ticket>;
  listTickets(tenantId: string, filter?: TicketFilter): Promise<Ticket[]>;
}

interface Ticket {
  id: string;
  number: number;
  category: string;
  creator: string;
  channelId: string;
  status: 'open' | 'closed';
  createdAt: Date;
  closedAt?: Date;
}
```

### 14. Analytics Engine

Motor de análise e geração de relatórios.

**Responsabilidades:**
- Coletar métricas de uso
- Gerar relatórios periódicos
- Calcular estatísticas agregadas
- Exportar relatórios

**Interface:**
```typescript
interface IAnalyticsEngine {
  // Metrics collection
  recordMetric(tenantId: string, metric: Metric): Promise<void>;
  
  // Report generation
  generateReport(
    tenantId: string,
    period: ReportPeriod,
    type: ReportType
  ): Promise<Report>;
  
  // Statistics
  getStatistics(
    tenantId: string,
    query: StatisticsQuery
  ): Promise<Statistics>;
  
  // Export
  exportReport(
    tenantId: string,
    reportId: string,
    format: 'pdf' | 'csv'
  ): Promise<Buffer>;
}

interface Metric {
  type: MetricType;
  value: number;
  dimensions: Record<string, string>;
  timestamp: Date;
}
```

### 15. Welcome Module

Módulo de boas-vindas personalizadas com IA.

**Responsabilidades:**
- Gerar mensagens personalizadas para novos membros
- Incluir informações do servidor
- Analisar perfil do usuário
- Enviar em canal ou DM

**Interface:**
```typescript
interface IWelcomeModule {
  // Welcome message generation
  generateWelcomeMessage(
    tenantId: string,
    member: GuildMember
  ): Promise<string>;
  
  // Configuration
  setTemplate(tenantId: string, template: WelcomeTemplate): void;
  setChannel(tenantId: string, channelId: string): void;
  
  // Delivery
  sendWelcome(
    tenantId: string,
    member: GuildMember,
    message: string
  ): Promise<void>;
}

interface WelcomeTemplate {
  baseTemplate: string;
  includeRules: boolean;
  includeServerInfo: boolean;
  analyzeProfile: boolean;
  deliveryMethod: 'channel' | 'dm' | 'both';
}
```


## Modelos de Dados

### Schema PostgreSQL

```sql
-- Tenant configuration
CREATE TABLE tenants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(255) NOT NULL,
  discord_token TEXT NOT NULL,
  status VARCHAR(50) DEFAULT 'active',
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

-- Tenant configuration
CREATE TABLE tenant_configs (
  tenant_id UUID REFERENCES tenants(id) ON DELETE CASCADE,
  key VARCHAR(255) NOT NULL,
  value JSONB NOT NULL,
  updated_at TIMESTAMP DEFAULT NOW(),
  PRIMARY KEY (tenant_id, key)
);

-- Module activation per tenant
CREATE TABLE tenant_modules (
  tenant_id UUID REFERENCES tenants(id) ON DELETE CASCADE,
  module_id VARCHAR(100) NOT NULL,
  enabled BOOLEAN DEFAULT true,
  config JSONB,
  PRIMARY KEY (tenant_id, module_id)
);

-- Commands registry
CREATE TABLE commands (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID REFERENCES tenants(id) ON DELETE CASCADE,
  name VARCHAR(100) NOT NULL,
  description TEXT,
  module_id VARCHAR(100),
  enabled BOOLEAN DEFAULT true,
  rate_limit JSONB,
  UNIQUE (tenant_id, name)
);

-- Permissions
CREATE TABLE permissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID REFERENCES tenants(id) ON DELETE CASCADE,
  resource_type VARCHAR(50) NOT NULL,
  resource_id VARCHAR(255),
  action VARCHAR(50) NOT NULL,
  role_id VARCHAR(100) NOT NULL
);

-- Audit logs
CREATE TABLE audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID REFERENCES tenants(id) ON DELETE CASCADE,
  action_type VARCHAR(100) NOT NULL,
  actor_id VARCHAR(100) NOT NULL,
  target_id VARCHAR(100),
  details JSONB,
  result VARCHAR(50),
  timestamp TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_audit_logs_tenant_timestamp ON audit_logs(tenant_id, timestamp DESC);
CREATE INDEX idx_audit_logs_actor ON audit_logs(tenant_id, actor_id);

-- Moderation actions
CREATE TABLE moderation_actions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID REFERENCES tenants(id) ON DELETE CASCADE,
  user_id VARCHAR(100) NOT NULL,
  moderator_id VARCHAR(100),
  action_type VARCHAR(50) NOT NULL,
  reason TEXT,
  confidence DECIMAL(3,2),
  context JSONB,
  timestamp TIMESTAMP DEFAULT NOW()
);

-- User reputation
CREATE TABLE user_reputation (
  tenant_id UUID REFERENCES tenants(id) ON DELETE CASCADE,
  user_id VARCHAR(100) NOT NULL,
  score INTEGER DEFAULT 0,
  violations INTEGER DEFAULT 0,
  corrections INTEGER DEFAULT 0,
  last_updated TIMESTAMP DEFAULT NOW(),
  PRIMARY KEY (tenant_id, user_id)
);

-- Webhooks
CREATE TABLE webhooks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID REFERENCES tenants(id) ON DELETE CASCADE,
  url TEXT NOT NULL,
  events TEXT[] NOT NULL,
  headers JSONB,
  retry_policy JSONB,
  enabled BOOLEAN DEFAULT true,
  created_at TIMESTAMP DEFAULT NOW()
);

-- Webhook attempts
CREATE TABLE webhook_attempts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  webhook_id UUID REFERENCES webhooks(id) ON DELETE CASCADE,
  event_type VARCHAR(100) NOT NULL,
  payload JSONB NOT NULL,
  status_code INTEGER,
  response TEXT,
  attempt_number INTEGER DEFAULT 1,
  timestamp TIMESTAMP DEFAULT NOW()
);

-- Scheduled commands
CREATE TABLE scheduled_commands (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID REFERENCES tenants(id) ON DELETE CASCADE,
  command VARCHAR(255) NOT NULL,
  args JSONB,
  schedule VARCHAR(255) NOT NULL,
  recurring BOOLEAN DEFAULT false,
  timezone VARCHAR(50) DEFAULT 'UTC',
  next_execution TIMESTAMP,
  last_execution TIMESTAMP,
  enabled BOOLEAN DEFAULT true,
  created_at TIMESTAMP DEFAULT NOW()
);

-- Tickets
CREATE TABLE tickets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID REFERENCES tenants(id) ON DELETE CASCADE,
  ticket_number SERIAL,
  category VARCHAR(100) NOT NULL,
  creator_id VARCHAR(100) NOT NULL,
  channel_id VARCHAR(100) NOT NULL,
  status VARCHAR(50) DEFAULT 'open',
  created_at TIMESTAMP DEFAULT NOW(),
  closed_at TIMESTAMP,
  closed_by VARCHAR(100),
  close_reason TEXT
);

-- Ticket messages archive
CREATE TABLE ticket_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_id UUID REFERENCES tickets(id) ON DELETE CASCADE,
  user_id VARCHAR(100) NOT NULL,
  content TEXT NOT NULL,
  attachments JSONB,
  timestamp TIMESTAMP DEFAULT NOW()
);

-- Analytics metrics
CREATE TABLE metrics (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID REFERENCES tenants(id) ON DELETE CASCADE,
  metric_type VARCHAR(100) NOT NULL,
  value DECIMAL(10,2) NOT NULL,
  dimensions JSONB,
  timestamp TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_metrics_tenant_type_timestamp ON metrics(tenant_id, metric_type, timestamp DESC);

-- Documents processed
CREATE TABLE documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID REFERENCES tenants(id) ON DELETE CASCADE,
  file_url TEXT NOT NULL,
  file_type VARCHAR(50) NOT NULL,
  extracted_text TEXT,
  metadata JSONB,
  processed_at TIMESTAMP DEFAULT NOW()
);

-- Conversation context (for AI)
CREATE TABLE conversation_contexts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID REFERENCES tenants(id) ON DELETE CASCADE,
  channel_id VARCHAR(100) NOT NULL,
  user_id VARCHAR(100) NOT NULL,
  messages JSONB NOT NULL,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW(),
  UNIQUE (tenant_id, channel_id, user_id)
);
```


### Estruturas Redis

```typescript
// Rate limiting
// Key: rate_limit:{tenantId}:{userId}:{commandName}
// Value: counter
// TTL: configured rate limit window

// Session cache
// Key: session:{tenantId}:{userId}
// Value: JSON session data
// TTL: 24 hours

// Command queue
// Stream: commands:{tenantId}
// Messages: command execution requests

// Event queue
// Stream: events:{tenantId}
// Messages: Discord events for processing

// Circuit breaker state
// Key: circuit:{tenantId}:{service}
// Value: { state: 'open'|'closed'|'half-open', failures: number, lastFailure: timestamp }

// Cache for AI responses (optional)
// Key: ai_cache:{tenantId}:{hash(prompt)}
// Value: cached response
// TTL: 1 hour
```

### Modelos de Domínio TypeScript

```typescript
// Core types
type TenantId = string;
type UserId = string;
type ChannelId = string;
type MessageId = string;

// Tenant
interface Tenant {
  id: TenantId;
  name: string;
  discordToken: string;
  status: 'active' | 'suspended' | 'inactive';
  createdAt: Date;
  updatedAt: Date;
}

// Configuration
interface TenantConfig {
  commandPrefix: string;
  modules: ModuleConfig[];
  moderation: ModerationConfig;
  ai: AIConfig;
  permissions: PermissionConfig;
  webhooks: WebhookConfig[];
  analytics: AnalyticsConfig;
}

interface ModuleConfig {
  moduleId: string;
  enabled: boolean;
  config: Record<string, any>;
}

interface ModerationConfig {
  enabled: boolean;
  sensitivity: 'low' | 'medium' | 'high';
  autoActions: {
    spam: ModerationAction;
    toxicity: ModerationAction;
    nsfw: ModerationAction;
  };
  whitelist: string[];
  blacklist: string[];
  monitoredChannels: ChannelId[];
}

interface AIConfig {
  model: string;
  personality: string;
  maxContextMessages: number;
  temperature: number;
  maxTokens: number;
}

// Command execution
interface CommandContext {
  tenantId: TenantId;
  message: Message;
  command: string;
  args: string[];
  user: User;
  channel: Channel;
  guild: Guild;
}

interface CommandResult {
  success: boolean;
  response?: string;
  embed?: MessageEmbed;
  error?: string;
  executionTime: number;
}

// Moderation
interface ModerationResult {
  isViolation: boolean;
  confidence: number;
  categories: ViolationCategory[];
  suggestedAction: ModerationAction;
  context: ContextAnalysis;
  explanation: string;
}

type ViolationCategory = 
  | 'spam'
  | 'toxicity'
  | 'harassment'
  | 'nsfw'
  | 'hate_speech'
  | 'self_harm'
  | 'violence';

type ModerationAction =
  | 'none'
  | 'warn'
  | 'delete'
  | 'mute'
  | 'kick'
  | 'ban';

// Analytics
interface Metric {
  type: MetricType;
  value: number;
  dimensions: Record<string, string>;
  timestamp: Date;
}

type MetricType =
  | 'command_executed'
  | 'message_processed'
  | 'moderation_action'
  | 'ai_request'
  | 'error_occurred'
  | 'user_joined'
  | 'ticket_created';

interface Report {
  id: string;
  tenantId: TenantId;
  period: ReportPeriod;
  type: ReportType;
  data: ReportData;
  generatedAt: Date;
}

type ReportPeriod = 'daily' | 'weekly' | 'monthly';
type ReportType = 'usage' | 'moderation' | 'performance' | 'users';

// Health status
interface HealthStatus {
  status: 'healthy' | 'degraded' | 'unhealthy';
  components: ComponentHealth[];
  timestamp: Date;
}

interface ComponentHealth {
  name: string;
  status: 'up' | 'down' | 'degraded';
  latency?: number;
  error?: string;
}
```


## Fluxos de Integração

### Fluxo 1: Processamento de Comando

```mermaid
sequenceDiagram
    participant U as User
    participant D as Discord
    participant BC as Bot Core
    participant CH as Command Handler
    participant PS as Permission System
    participant RL as Rate Limiter
    participant CMD as Command Module
    participant AL as Audit Logger
    
    U->>D: Envia mensagem com comando
    D->>BC: MESSAGE_CREATE event
    BC->>CH: Parse message
    CH->>CH: Identifica comando e args
    CH->>PS: Verifica permissões
    PS-->>CH: Permissão OK
    CH->>RL: Verifica rate limit
    RL-->>CH: Limite OK
    CH->>CMD: Executa comando
    CMD-->>CH: Resultado
    CH->>AL: Registra execução
    CH->>BC: Retorna resposta
    BC->>D: Envia resposta
    D->>U: Exibe resposta
```

### Fluxo 2: Moderação Automática com Contexto

```mermaid
sequenceDiagram
    participant U as User
    participant D as Discord
    participant BC as Bot Core
    participant ME as Moderation Engine
    participant CA as Context Analyzer
    participant AI as AI Service
    participant AL as Audit Logger
    
    U->>D: Envia mensagem
    D->>BC: MESSAGE_CREATE event
    BC->>ME: Analisa mensagem
    ME->>ME: Detecção inicial
    alt Potencial violação detectada
        ME->>CA: Solicita análise de contexto
        CA->>D: Busca histórico do canal
        CA->>CA: Analisa contexto
        CA->>AI: Avalia intenção
        AI-->>CA: Análise de intenção
        CA-->>ME: Resultado contextual
        ME->>ME: Decisão final
        alt É violação
            ME->>D: Executa ação (delete/warn/ban)
            ME->>AL: Registra ação
            ME->>U: Notifica usuário
        else Falso positivo
            ME->>AL: Registra falso positivo
        end
    end
```

### Fluxo 3: Processamento de Imagem com OCR

```mermaid
sequenceDiagram
    participant U as User
    participant D as Discord
    participant BC as Bot Core
    participant OCR as OCR Processor
    participant AI as AI Service (Gemini)
    participant ME as Moderation Engine
    
    U->>D: Envia imagem
    D->>BC: MESSAGE_CREATE event (com attachment)
    BC->>OCR: Processa imagem
    OCR->>AI: Envia para Gemini Vision
    AI-->>OCR: Texto extraído
    OCR-->>BC: OCRResult
    BC->>ME: Analisa texto extraído
    ME-->>BC: Resultado moderação
    alt Conteúdo impróprio
        BC->>D: Remove imagem
        BC->>U: Notifica usuário
    else Conteúdo OK
        BC->>D: Adiciona reação de confirmação
    end
```

### Fluxo 4: Análise de Documento

```mermaid
sequenceDiagram
    participant U as User
    participant D as Discord
    participant BC as Bot Core
    participant DA as Document Analyzer
    participant AI as AI Service
    participant DB as Database
    
    U->>D: Anexa documento + comando
    D->>BC: MESSAGE_CREATE event
    BC->>DA: Analisa documento
    DA->>DA: Valida formato e tamanho
    DA->>DA: Extrai texto
    DA->>DB: Armazena documento
    DA-->>BC: DocumentAnalysis
    BC->>AI: Interpreta conteúdo
    AI-->>BC: Resumo/Resposta
    BC->>D: Envia resposta ao usuário
    D->>U: Exibe análise
```

### Fluxo 5: Webhook para Sistema Externo

```mermaid
sequenceDiagram
    participant BC as Bot Core
    participant WH as Webhook Handler
    participant Q as Redis Queue
    participant EXT as External System
    participant AL as Audit Logger
    
    BC->>WH: Evento ocorreu
    WH->>WH: Verifica webhooks configurados
    WH->>Q: Enfileira envio
    Q->>WH: Processa fila
    WH->>EXT: POST webhook payload
    alt Sucesso
        EXT-->>WH: 200 OK
        WH->>AL: Registra sucesso
    else Falha
        EXT-->>WH: Erro (4xx/5xx)
        WH->>WH: Agenda retry com backoff
        WH->>AL: Registra falha
        WH->>Q: Re-enfileira (até 3 tentativas)
    end
```

### Fluxo 6: Conversação com IA

```mermaid
sequenceDiagram
    participant U as User
    participant D as Discord
    participant BC as Bot Core
    participant AI as AI Service
    participant CACHE as Redis Cache
    participant GEMINI as Gemini API
    
    U->>D: Menciona bot ou DM
    D->>BC: MESSAGE_CREATE event
    BC->>AI: Processa mensagem
    AI->>CACHE: Busca contexto conversacional
    CACHE-->>AI: Histórico de mensagens
    AI->>AI: Monta prompt com contexto
    AI->>GEMINI: Envia prompt
    GEMINI-->>AI: Resposta gerada
    AI->>CACHE: Atualiza contexto
    AI-->>BC: Resposta
    BC->>D: Envia resposta
    D->>U: Exibe resposta
```

### Fluxo 7: Sistema de Tickets

```mermaid
sequenceDiagram
    participant U as User
    participant D as Discord
    participant BC as Bot Core
    participant TS as Ticket System
    participant DB as Database
    participant MOD as Moderators
    
    U->>D: Comando !ticket
    D->>BC: MESSAGE_CREATE event
    BC->>TS: Cria ticket
    TS->>D: Cria canal privado
    TS->>DB: Registra ticket
    TS->>D: Adiciona user e moderators
    TS->>MOD: Notifica moderadores
    D->>U: Redireciona para canal do ticket
    
    Note over U,MOD: Conversação no canal do ticket
    
    MOD->>D: Comando !close
    D->>BC: MESSAGE_CREATE event
    BC->>TS: Fecha ticket
    TS->>D: Busca histórico do canal
    TS->>DB: Arquiva mensagens
    TS->>D: Deleta canal
    TS->>U: Envia resumo via DM
```


## Decisões Técnicas

### 1. Arquitetura Multi-Tenant

**Decisão**: Implementar schema-per-tenant no PostgreSQL com namespacing Redis.

**Rationale**:
- Isolamento forte de dados entre clientes
- Facilita backup e restauração por cliente
- Permite migração individual de clientes
- Melhor performance que row-level tenant filtering
- Simplifica queries (não precisa sempre filtrar por tenant_id)

**Trade-offs**:
- Maior complexidade na gestão de schemas
- Migrações de schema precisam ser aplicadas a todos os tenants
- Limite prático de ~1000 schemas por database

**Alternativas consideradas**:
- Database-per-tenant: Muito overhead operacional
- Row-level filtering: Risco de data leakage, queries mais complexas

### 2. Processamento Assíncrono com Redis Streams

**Decisão**: Usar Redis Streams para filas de processamento assíncrono.

**Rationale**:
- Baixa latência para enfileiramento
- Suporte nativo a consumer groups
- Persistência de mensagens
- Reprocessamento de mensagens em caso de falha
- Já usamos Redis para cache

**Trade-offs**:
- Redis Streams não é tão robusto quanto RabbitMQ/Kafka para casos extremos
- Limitado a um único Redis cluster

**Alternativas consideradas**:
- RabbitMQ: Mais robusto mas adiciona complexidade operacional
- AWS SQS: Vendor lock-in e latência maior

### 3. Gemini 2.5 para IA e Visão

**Decisão**: Usar Gemini 2.5 API para todas as funcionalidades de IA.

**Rationale**:
- API unificada para texto e visão
- Excelente performance em análise contextual
- Suporte nativo a multimodal (texto + imagem)
- Custo competitivo
- Rate limits generosos

**Trade-offs**:
- Dependência de um único provider
- Necessário implementar fallback para indisponibilidade

**Alternativas consideradas**:
- OpenAI GPT-4: Mais caro, APIs separadas para visão
- Claude: Sem API de visão robusta
- Modelos open-source: Requer infraestrutura própria

### 4. Discord.js v14

**Decisão**: Usar discord.js v14 como biblioteca principal.

**Rationale**:
- Biblioteca mais madura e mantida para Node.js
- Excelente documentação e comunidade
- Suporte completo a todas as features do Discord
- TypeScript first-class support

**Trade-offs**:
- Específico para Node.js (não podemos usar outras linguagens facilmente)

### 5. Plugin System com Isolamento

**Decisão**: Plugins executam no mesmo processo mas com error boundaries.

**Rationale**:
- Simplicidade de desenvolvimento
- Baixa latência de comunicação
- Acesso direto a APIs do bot
- Hot-reload possível

**Trade-offs**:
- Plugin mal escrito pode afetar performance geral
- Não há isolamento de memória real
- Plugins podem acessar dados de outros tenants se mal implementados

**Mitigações**:
- Validação rigorosa de plugins antes de carregar
- Wrapper de contexto que limita acesso por tenant
- Monitoring de recursos por plugin
- Timeout em execução de plugins

### 6. Context Analyzer com Machine Learning

**Decisão**: Usar Gemini para análise contextual em vez de modelo próprio.

**Rationale**:
- Gemini já tem excelente compreensão de contexto
- Evita necessidade de treinar e manter modelo próprio
- Pode aprender com feedback através de prompt engineering
- Reduz complexidade operacional

**Trade-offs**:
- Custo por análise
- Latência de chamada externa
- Menos controle sobre o modelo

**Mitigações**:
- Cache de análises similares
- Rate limiting inteligente
- Fallback para regras simples se API indisponível

### 7. Dashboard Web Separado

**Decisão**: Dashboard como aplicação Next.js separada do bot core.

**Rationale**:
- Separação de concerns
- Pode escalar independentemente
- Facilita desenvolvimento frontend
- Permite deploy em CDN

**Trade-offs**:
- Necessário API REST entre dashboard e bot
- Mais complexidade de deploy

### 8. Circuit Breaker para APIs Externas

**Decisão**: Implementar circuit breaker pattern para Gemini e Discord APIs.

**Rationale**:
- Previne cascata de falhas
- Reduz carga em serviços com problemas
- Melhora experiência do usuário com fallbacks
- Facilita recuperação automática

**Configuração**:
- Threshold: 5 falhas consecutivas
- Timeout: 30 segundos
- Half-open: Tenta 1 request após 60 segundos

### 9. Audit Logging em PostgreSQL + Elasticsearch

**Decisão**: Logs estruturados em PostgreSQL, logs de texto em Elasticsearch.

**Rationale**:
- PostgreSQL para queries estruturadas e retenção garantida
- Elasticsearch para full-text search e análise
- Melhor dos dois mundos

**Trade-offs**:
- Duplicação de alguns dados
- Mais complexidade operacional

**Mitigações**:
- Pipeline assíncrono para Elasticsearch
- Falha no ES não impede logging no PostgreSQL

### 10. Rate Limiting Multi-Nível

**Decisão**: Rate limiting em três níveis: usuário, canal e tenant.

**Rationale**:
- Previne abuso individual
- Previne spam em canais específicos
- Protege custos de API por tenant
- Flexibilidade de configuração

**Implementação**:
- Redis com sliding window
- Configurável por comando
- Diferentes limites por role


## Propriedades de Correção

*Uma propriedade é uma característica ou comportamento que deve ser verdadeiro em todas as execuções válidas de um sistema - essencialmente, uma declaração formal sobre o que o sistema deve fazer. As propriedades servem como ponte entre especificações legíveis por humanos e garantias de correção verificáveis por máquina.*

### Reflexão sobre Propriedades

Após análise dos critérios de aceitação, identifiquei as seguintes redundâncias e oportunidades de consolidação:

**Redundâncias Identificadas:**
- Propriedades 1.4 e 1.3 são relacionadas: desativar módulo implica que funcionalidades não estão acessíveis
- Propriedades 7.2 e 8.3 são similares: ambas testam execução de ação configurada após detecção
- Propriedades 14.1 e 14.3 são redundantes: ambas testam execução no horário agendado
- Propriedades 12.4 e 12.5 testam o mesmo conceito: isolamento de falhas de plugins
- Propriedades 9.1, 9.2 e 9.3 podem ser consolidadas em uma propriedade geral de logging completo

**Consolidações Realizadas:**
- Combinei propriedades de isolamento de módulos em uma única propriedade abrangente
- Consolidei propriedades de execução de ações de moderação
- Unifiquei propriedades de logging em uma propriedade geral com múltiplos casos
- Combinei propriedades de isolamento de plugins


### Property 1: Isolamento Multi-Tenant

*Para qualquer* par de Client_Instance distintas, modificações em configurações, dados ou estado de uma instância não devem afetar a outra instância.

**Validates: Requirements 1.1, 1.2**

### Property 2: Ativação/Desativação de Módulos

*Para qualquer* Client_Instance e módulo, quando o módulo é desativado, todas as funcionalidades daquele módulo devem estar inacessíveis para aquela instância, e quando reativado, devem voltar a funcionar.

**Validates: Requirements 1.3, 1.4**

### Property 3: Persistência de Configuração

*Para qualquer* Client_Instance, após configurar e reiniciar o bot, todas as configurações devem ser mantidas idênticas ao estado anterior ao reinício.

**Validates: Requirements 1.5**

### Property 4: Reconhecimento de Prefixo Customizado

*Para qualquer* Client_Instance com prefixo customizado configurado, comandos com aquele prefixo devem ser reconhecidos e comandos com outros prefixos devem ser ignorados.

**Validates: Requirements 2.1, 2.3**

### Property 5: Tratamento de Comandos Inválidos

*Para qualquer* string que não corresponda a um comando válido, o Command_Handler deve retornar mensagem de erro descritiva sem executar ação.

**Validates: Requirements 2.4**

### Property 6: Suporte a Subcomandos e Parâmetros

*Para qualquer* comando com subcomandos e parâmetros opcionais, todas as combinações válidas de subcomandos e parâmetros devem ser processadas corretamente.

**Validates: Requirements 2.5**

### Property 7: Manutenção de Contexto Conversacional

*Para qualquer* sequência de mensagens do mesmo usuário no mesmo canal, o contexto conversacional deve ser mantido e refletido nas respostas da IA.

**Validates: Requirements 3.2, 3.3**

### Property 8: Respeito a Rate Limits da API

*Para qualquer* Client_Instance, o número de requisições à API Gemini em qualquer janela de tempo não deve exceder os limites configurados.

**Validates: Requirements 3.5**

### Property 9: Personalidade Customizada por Tenant

*Para qualquer* par de Client_Instance com personalidades diferentes configuradas, as respostas da IA devem refletir as personalidades respectivas de cada instância.

**Validates: Requirements 3.6**

### Property 10: Extração de Texto de Imagens

*Para qualquer* imagem válida enviada em canal monitorado, o OCR_Processor deve extrair texto com confiança mínima de 70% ou indicar que não foi possível extrair texto com confiança suficiente.

**Validates: Requirements 4.1, 4.3**

### Property 11: Resiliência a Falhas de OCR

*Para qualquer* falha no processamento de OCR, outras funcionalidades do bot devem continuar operando normalmente.

**Validates: Requirements 4.5**

### Property 12: Extração de Conteúdo de Documentos

*Para qualquer* documento válido anexado, o Document_Analyzer deve extrair texto e metadados, e o AI_Module deve ser capaz de responder perguntas sobre o conteúdo extraído.

**Validates: Requirements 5.2, 5.4**

### Property 13: Tratamento de Formatos Não Suportados

*Para qualquer* arquivo em formato não suportado, o Document_Analyzer deve retornar erro descritivo sem falhar.

**Validates: Requirements 5.5**

### Property 14: Verificação de Permissões

*Para qualquer* comando executado, o Permission_System deve verificar permissões do usuário antes da execução, e bloquear execução com mensagem explicativa se permissão for negada.

**Validates: Requirements 6.2, 6.4**

### Property 15: Configuração Granular de Permissões

*Para qualquer* permissão configurada em nível de comando, módulo ou canal, o sistema deve respeitar aquela configuração específica ao verificar acesso.

**Validates: Requirements 6.3**

### Property 16: Hierarquia de Permissões

*Para qualquer* hierarquia de roles configurada, permissões devem ser herdadas corretamente de roles superiores para roles inferiores.

**Validates: Requirements 6.5**

### Property 17: Detecção de Conteúdo Impróprio

*Para qualquer* mensagem ou imagem contendo conteúdo impróprio (spam, toxicidade, NSFW), o Moderation_Engine deve detectar e executar a ação configurada.

**Validates: Requirements 7.1, 7.2, 8.1, 8.3**

### Property 18: Moderação Baseada em Contexto

*Para qualquer* mensagem potencialmente problemática, o Context_Analyzer deve avaliar o contexto conversacional, e se o contexto indicar uso legítimo (educacional, citação), nenhuma ação punitiva deve ser aplicada.

**Validates: Requirements 7.3, 17.3, 17.4**

### Property 19: Whitelist de Moderação

*Para qualquer* termo adicionado à whitelist, mensagens contendo aquele termo não devem ser moderadas mesmo que normalmente seriam consideradas problemáticas.

**Validates: Requirements 7.6**

### Property 20: Logging Completo de Ações

*Para qualquer* ação relevante (moderação, comando, erro), o Audit_Logger deve registrar evento completo com timestamp, ator, alvo, detalhes e resultado.

**Validates: Requirements 7.5, 9.1, 9.2, 9.3**

### Property 21: Consulta de Logs

*Para qualquer* query de logs com filtros (período, usuário, tipo, canal), o sistema deve retornar apenas logs que correspondem a todos os filtros especificados.

**Validates: Requirements 9.4**

### Property 22: Exportação de Logs

*Para qualquer* conjunto de logs exportado em formato JSON ou CSV, o arquivo resultante deve ser válido e conter todos os dados dos logs selecionados.

**Validates: Requirements 9.6**

### Property 23: Envio de Webhooks

*Para qualquer* evento configurado para webhook, o Webhook_Handler deve enviar payload JSON para a URL configurada com headers de autenticação corretos.

**Validates: Requirements 10.1, 10.3, 10.5**

### Property 24: Retry de Webhooks com Backoff

*Para qualquer* webhook que falha, o sistema deve tentar reenvio até 3 vezes com backoff exponencial, e registrar todas as tentativas no Audit_Logger.

**Validates: Requirements 10.4, 10.6**

### Property 25: Configuração via Dashboard

*Para qualquer* configuração alterada via Dashboard (módulos, permissões, moderação, webhooks), a mudança deve ser aplicada no bot sem necessidade de reinício.

**Validates: Requirements 11.3, 11.4, 11.5**

### Property 26: Validação de Plugins

*Para qualquer* plugin com estrutura inválida ou dependências faltantes, o Plugin_Manager deve rejeitar o carregamento e registrar erro descritivo.

**Validates: Requirements 12.2**

### Property 27: Registro de Comandos de Plugins

*Para qualquer* plugin carregado com comandos definidos, todos os comandos do plugin devem ficar disponíveis para execução na Client_Instance correspondente.

**Validates: Requirements 12.3**

### Property 28: Isolamento de Falhas de Plugins

*Para qualquer* plugin que falha durante execução, o erro deve ser isolado, o plugin deve ser desativado, e outros módulos e plugins devem continuar operando normalmente.

**Validates: Requirements 12.4, 12.5**

### Property 29: Hot-Reload de Plugins

*Para qualquer* plugin recarregado, o bot deve continuar operando sem interrupção, e a nova versão do plugin deve substituir a anterior.

**Validates: Requirements 12.6**

### Property 30: Coleta de Métricas

*Para qualquer* ação rastreável (comando executado, mensagem processada, ação de moderação), uma métrica correspondente deve ser registrada no Analytics_Engine.

**Validates: Requirements 13.1**

### Property 31: Cálculo de Estatísticas

*Para qualquer* período de tempo com atividade registrada, as estatísticas calculadas (usuários ativos, canais ativos, comandos mais usados) devem refletir corretamente os dados coletados.

**Validates: Requirements 13.3**

### Property 32: Exportação de Relatórios

*Para qualquer* relatório exportado em formato PDF ou CSV, o arquivo deve ser válido e conter todos os dados do relatório.

**Validates: Requirements 13.5**

### Property 33: Execução de Comandos Agendados

*Para qualquer* comando agendado, quando o horário configurado é atingido, o comando deve ser executado e a execução deve ser registrada no Audit_Logger.

**Validates: Requirements 14.1, 14.3, 14.5**

### Property 34: Agendamentos Recorrentes

*Para qualquer* comando agendado como recorrente, o comando deve ser executado em todas as ocorrências da recorrência configurada (diária, semanal, mensal).

**Validates: Requirements 14.2**

### Property 35: Cancelamento de Agendamentos

*Para qualquer* agendamento cancelado, o comando não deve ser executado no horário originalmente agendado.

**Validates: Requirements 14.4**

### Property 36: Retry de Comandos Agendados

*Para qualquer* execução agendada que falha, o erro deve ser registrado e o sistema deve tentar novamente conforme política de retry configurada.

**Validates: Requirements 14.6**

### Property 37: Criação de Tickets

*Para qualquer* solicitação de abertura de ticket, o Ticket_System deve criar canal privado, adicionar usuário solicitante e roles de suporte, e atribuir número único e timestamp.

**Validates: Requirements 15.1, 15.2, 15.3**

### Property 38: Arquivamento de Tickets

*Para qualquer* ticket fechado, o histórico completo de mensagens deve ser arquivado antes de deletar o canal.

**Validates: Requirements 15.4**

### Property 39: Notificação de Novos Tickets

*Para qualquer* ticket criado, roles de suporte configuradas devem receber notificação.

**Validates: Requirements 15.6**

### Property 40: Mensagens de Boas-Vindas Personalizadas

*Para qualquer* novo membro que entra no servidor, o Welcome_Module deve gerar mensagem personalizada usando IA que inclui informações do servidor e regras, e enviar no canal ou DM configurado.

**Validates: Requirements 16.1, 16.2, 16.4**

### Property 41: Templates Customizados de Boas-Vindas

*Para qualquer* Client_Instance com template customizado configurado, mensagens de boas-vindas devem seguir aquele template.

**Validates: Requirements 16.5**

### Property 42: Análise Contextual com Histórico

*Para qualquer* mensagem potencialmente problemática, o Context_Analyzer deve avaliar as últimas 20 mensagens do canal e considerar reputação do usuário na análise.

**Validates: Requirements 17.1, 17.2**

### Property 43: Score de Confiança em Moderação

*Para qualquer* decisão de moderação, o sistema deve fornecer score de confiança indicando certeza da decisão.

**Validates: Requirements 17.6**

### Property 44: Rate Limiting Multi-Nível

*Para qualquer* configuração de rate limit (por usuário, canal, comando, role), quando o limite é atingido, execução deve ser bloqueada e usuário deve ser informado sobre tempo de espera.

**Validates: Requirements 18.1, 18.2, 18.3, 18.5**

### Property 45: Rastreamento de Uso de API

*Para qualquer* chamada a API externa, o uso deve ser rastreado, e quando próximo dos limites configurados, administradores devem ser alertados.

**Validates: Requirements 18.4**

### Property 46: Restauração de Backup

*Para qualquer* backup criado, deve ser possível restaurar a configuração de uma Client_Instance ao estado capturado no backup.

**Validates: Requirements 19.4**

### Property 47: Validação de Integridade de Backup

*Para qualquer* backup criado, o sistema deve validar integridade do backup e registrar resultado da validação.

**Validates: Requirements 19.6**

### Property 48: Isolamento de Falhas de Módulos

*Para qualquer* módulo que falha, a falha deve ser isolada e outros módulos devem continuar operando normalmente.

**Validates: Requirements 20.1**

### Property 49: Fallback para APIs Indisponíveis

*Para qualquer* API externa indisponível, o sistema deve usar fallback ou modo degradado sem falhar completamente.

**Validates: Requirements 20.2**

### Property 50: Reconexão Automática

*Para qualquer* perda de conexão com Discord, o bot deve reconectar automaticamente sem intervenção manual.

**Validates: Requirements 20.3**

### Property 51: Notificação de Erros Críticos

*Para qualquer* erro crítico, administradores devem ser notificados e detalhes completos devem ser registrados no Audit_Logger.

**Validates: Requirements 20.4**

### Property 52: Circuit Breaker para APIs Externas

*Para qualquer* API externa com falhas recorrentes, o circuit breaker deve abrir após threshold configurado, e tentar recuperação após timeout.

**Validates: Requirements 20.5**

### Property 53: Mensagens de Erro Amigáveis

*Para qualquer* erro apresentado ao usuário, a mensagem deve ser amigável e não deve expor detalhes técnicos internos ou stack traces.

**Validates: Requirements 20.6**


## Tratamento de Erros

### Estratégia Geral

O sistema implementa tratamento de erros em múltiplas camadas para garantir resiliência:

1. **Error Boundaries**: Cada módulo executa em contexto isolado com try-catch
2. **Circuit Breakers**: APIs externas protegidas contra falhas em cascata
3. **Graceful Degradation**: Funcionalidades não-críticas podem falhar sem afetar core
4. **Retry Logic**: Operações transientes são retentadas com backoff exponencial
5. **Logging Completo**: Todos os erros são registrados com contexto completo

### Categorias de Erros

#### 1. Erros de Validação

**Exemplos**: Comando inválido, parâmetros incorretos, formato de arquivo não suportado

**Tratamento**:
- Validar entrada antes de processar
- Retornar mensagem descritiva ao usuário
- Não registrar como erro crítico (apenas info)
- Não afetar outras operações

#### 2. Erros de Permissão

**Exemplos**: Usuário sem permissão, módulo desativado, rate limit atingido

**Tratamento**:
- Verificar permissões antes de executar
- Retornar mensagem explicativa
- Registrar tentativa no audit log
- Não expor detalhes de segurança

#### 3. Erros de API Externa

**Exemplos**: Gemini API timeout, Discord API rate limit, webhook falha

**Tratamento**:
- Implementar circuit breaker
- Retry com backoff exponencial (3 tentativas)
- Fallback para modo degradado quando possível
- Alertar administradores se persistir
- Registrar todas as tentativas

**Circuit Breaker Configuration**:
```typescript
{
  failureThreshold: 5,        // Abre após 5 falhas consecutivas
  successThreshold: 2,        // Fecha após 2 sucessos em half-open
  timeout: 60000,             // Tenta half-open após 60s
  halfOpenRequests: 1         // Permite 1 request em half-open
}
```

#### 4. Erros de Banco de Dados

**Exemplos**: Conexão perdida, query timeout, constraint violation

**Tratamento**:
- Connection pooling com retry automático
- Transações com rollback em caso de erro
- Fallback para cache Redis quando possível
- Alertar se pool esgotado ou muitas falhas
- Registrar query e parâmetros (sem dados sensíveis)

#### 5. Erros de Plugin

**Exemplos**: Plugin crash, dependência faltante, timeout

**Tratamento**:
- Executar plugins em contexto isolado
- Timeout de 30s por operação de plugin
- Desativar plugin após falha
- Não afetar outros plugins ou módulos core
- Notificar administrador do tenant

#### 6. Erros Críticos

**Exemplos**: Out of memory, Discord token inválido, database inacessível

**Tratamento**:
- Registrar stack trace completo
- Notificar administradores imediatamente
- Tentar graceful shutdown se necessário
- Preservar estado quando possível
- Facilitar restart automático

### Mensagens de Erro para Usuários

Todas as mensagens de erro para usuários devem seguir o padrão:

```typescript
interface UserErrorMessage {
  title: string;              // Título amigável
  description: string;        // Explicação clara do problema
  suggestion?: string;        // Sugestão de como resolver
  errorCode?: string;         // Código para suporte (opcional)
}
```

**Exemplos**:
```typescript
// Comando inválido
{
  title: "Comando não encontrado",
  description: "O comando que você tentou usar não existe.",
  suggestion: "Use !help para ver a lista de comandos disponíveis."
}

// Rate limit
{
  title: "Muitas requisições",
  description: "Você está usando comandos muito rapidamente.",
  suggestion: "Aguarde 30 segundos antes de tentar novamente."
}

// API indisponível
{
  title: "Serviço temporariamente indisponível",
  description: "Estamos com dificuldades para processar sua solicitação.",
  suggestion: "Tente novamente em alguns minutos.",
  errorCode: "AI_SERVICE_UNAVAILABLE"
}
```

### Logging de Erros

Todos os erros devem ser registrados com estrutura consistente:

```typescript
interface ErrorLog {
  timestamp: Date;
  tenantId: string;
  errorType: ErrorType;
  severity: 'low' | 'medium' | 'high' | 'critical';
  message: string;
  stack?: string;
  context: {
    userId?: string;
    channelId?: string;
    commandName?: string;
    [key: string]: any;
  };
  resolution?: string;
}
```

### Monitoramento e Alertas

**Métricas de Erro**:
- Taxa de erro por módulo
- Taxa de erro por tenant
- Latência de APIs externas
- Status de circuit breakers
- Taxa de retry bem-sucedidos

**Alertas Automáticos**:
- Taxa de erro > 5% em 5 minutos
- Circuit breaker aberto por > 5 minutos
- Database connection pool > 80% utilizado
- Memory usage > 85%
- API externa com latência > 5s


## Estratégia de Testes

### Abordagem Dual de Testes

O projeto implementa uma estratégia de testes complementar que combina:

1. **Testes Unitários**: Verificam exemplos específicos, casos extremos e condições de erro
2. **Testes Baseados em Propriedades**: Verificam propriedades universais através de múltiplos inputs gerados

Ambos os tipos de teste são necessários para cobertura abrangente. Testes unitários capturam bugs concretos e casos específicos, enquanto testes de propriedade verificam correção geral através de randomização.

### Biblioteca de Property-Based Testing

**Biblioteca Escolhida**: [fast-check](https://github.com/dubzzz/fast-check) para TypeScript/Node.js

**Justificativa**:
- Integração nativa com TypeScript
- Excelente suporte a tipos complexos
- Shrinking automático para encontrar casos mínimos de falha
- Boa documentação e comunidade ativa
- Performance adequada para CI/CD

**Configuração**:
```typescript
import * as fc from 'fast-check';

// Configuração padrão para todos os testes de propriedade
const propertyTestConfig = {
  numRuns: 100,              // Mínimo 100 iterações por teste
  verbose: true,             // Logging detalhado em caso de falha
  seed: Date.now(),          // Seed aleatório (pode ser fixado para reprodução)
  endOnFailure: false        // Continua após primeira falha para encontrar mais casos
};
```

### Estrutura de Testes

```
tests/
├── unit/                    # Testes unitários tradicionais
│   ├── commands/
│   ├── moderation/
│   ├── ai/
│   └── ...
├── property/                # Testes baseados em propriedades
│   ├── isolation.test.ts
│   ├── permissions.test.ts
│   ├── moderation.test.ts
│   └── ...
├── integration/             # Testes de integração
│   ├── discord-api.test.ts
│   ├── gemini-api.test.ts
│   └── ...
├── e2e/                     # Testes end-to-end
│   ├── command-flow.test.ts
│   ├── moderation-flow.test.ts
│   └── ...
└── fixtures/                # Dados de teste
    ├── messages.ts
    ├── images.ts
    └── documents.ts
```

### Testes de Propriedade

Cada propriedade de correção do design deve ser implementada como teste de propriedade com tag referenciando o documento:

**Formato de Tag**:
```typescript
/**
 * Feature: nero-discord, Property 1: Isolamento Multi-Tenant
 * 
 * Para qualquer par de Client_Instance distintas, modificações em configurações,
 * dados ou estado de uma instância não devem afetar a outra instância.
 */
```

**Exemplo de Implementação**:
```typescript
import * as fc from 'fast-check';
import { describe, it } from '@jest/globals';

describe('Property 1: Isolamento Multi-Tenant', () => {
  /**
   * Feature: nero-discord, Property 1: Isolamento Multi-Tenant
   */
  it('modificações em uma instância não afetam outras', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.record({
          tenant1: tenantArbitrary(),
          tenant2: tenantArbitrary(),
          configChange: configChangeArbitrary()
        }),
        async ({ tenant1, tenant2, configChange }) => {
          // Setup: Criar duas instâncias
          const instance1 = await createTenantInstance(tenant1);
          const instance2 = await createTenantInstance(tenant2);
          
          // Capturar estado inicial da instância 2
          const initialState2 = await instance2.getConfig();
          
          // Action: Modificar configuração da instância 1
          await instance1.updateConfig(configChange);
          
          // Assert: Instância 2 não foi afetada
          const finalState2 = await instance2.getConfig();
          expect(finalState2).toEqual(initialState2);
          
          // Cleanup
          await instance1.destroy();
          await instance2.destroy();
        }
      ),
      propertyTestConfig
    );
  });
});
```

**Geradores (Arbitraries) Customizados**:
```typescript
// Gerador de tenant ID
const tenantIdArbitrary = () => fc.uuid();

// Gerador de configuração de tenant
const tenantConfigArbitrary = () => fc.record({
  commandPrefix: fc.string({ minLength: 1, maxLength: 3 }),
  modules: fc.array(moduleConfigArbitrary(), { maxLength: 10 }),
  moderation: moderationConfigArbitrary()
});

// Gerador de mensagem Discord
const discordMessageArbitrary = () => fc.record({
  content: fc.string({ maxLength: 2000 }),
  authorId: fc.uuid(),
  channelId: fc.uuid(),
  guildId: fc.uuid()
});

// Gerador de comando
const commandArbitrary = () => fc.record({
  name: fc.stringOf(fc.constantFrom(...'abcdefghijklmnopqrstuvwxyz'), { minLength: 3, maxLength: 20 }),
  args: fc.array(fc.string(), { maxLength: 5 })
});
```

### Testes Unitários

Testes unitários focam em:
- Exemplos específicos de uso correto
- Casos extremos (edge cases)
- Condições de erro
- Integração entre componentes

**Exemplo**:
```typescript
describe('Command Handler', () => {
  describe('parseCommand', () => {
    it('deve parsear comando simples corretamente', () => {
      const result = parseCommand('!help');
      expect(result).toEqual({
        command: 'help',
        args: []
      });
    });
    
    it('deve parsear comando com argumentos', () => {
      const result = parseCommand('!ban @user spam');
      expect(result).toEqual({
        command: 'ban',
        args: ['@user', 'spam']
      });
    });
    
    it('deve retornar null para mensagem sem prefixo', () => {
      const result = parseCommand('hello world');
      expect(result).toBeNull();
    });
    
    it('deve lidar com múltiplos espaços entre argumentos', () => {
      const result = parseCommand('!kick  @user   reason');
      expect(result).toEqual({
        command: 'kick',
        args: ['@user', 'reason']
      });
    });
  });
});
```

### Testes de Integração

Testam integração com serviços externos usando mocks ou ambientes de teste:

```typescript
describe('Gemini API Integration', () => {
  let aiService: AIService;
  
  beforeEach(() => {
    aiService = new AIService({
      apiKey: process.env.GEMINI_TEST_API_KEY,
      model: 'gemini-2.5-flash'
    });
  });
  
  it('deve processar prompt simples', async () => {
    const response = await aiService.processText(
      'test-tenant',
      'Olá, como você está?'
    );
    
    expect(response.text).toBeDefined();
    expect(response.text.length).toBeGreaterThan(0);
  });
  
  it('deve manter contexto entre mensagens', async () => {
    const context = aiService.getContext('test-tenant', 'channel-1', 'user-1');
    
    await aiService.processText('test-tenant', 'Meu nome é João', context);
    const response = await aiService.processText('test-tenant', 'Qual é meu nome?', context);
    
    expect(response.text.toLowerCase()).toContain('joão');
  });
  
  it('deve lidar com rate limit gracefully', async () => {
    // Enviar muitas requisições rapidamente
    const promises = Array(100).fill(null).map(() =>
      aiService.processText('test-tenant', 'test')
    );
    
    // Não deve lançar erro, deve enfileirar
    await expect(Promise.all(promises)).resolves.toBeDefined();
  });
});
```

### Testes End-to-End

Testam fluxos completos do usuário:

```typescript
describe('Moderation Flow E2E', () => {
  let bot: BotCore;
  let testGuild: Guild;
  let testChannel: TextChannel;
  
  beforeAll(async () => {
    bot = await setupTestBot();
    testGuild = await createTestGuild();
    testChannel = await testGuild.createChannel('test');
  });
  
  it('deve moderar mensagem tóxica automaticamente', async () => {
    // Enviar mensagem tóxica
    const message = await testChannel.send('mensagem com conteúdo ofensivo');
    
    // Aguardar processamento
    await wait(1000);
    
    // Verificar que mensagem foi deletada
    const messages = await testChannel.messages.fetch();
    expect(messages.has(message.id)).toBe(false);
    
    // Verificar que ação foi registrada
    const logs = await bot.auditLogger.queryLogs('test-tenant', {
      type: 'moderation_action',
      targetId: message.author.id
    });
    expect(logs.length).toBeGreaterThan(0);
    expect(logs[0].details.action).toBe('delete');
  });
});
```

### Cobertura de Testes

**Metas de Cobertura**:
- Cobertura de linhas: > 80%
- Cobertura de branches: > 75%
- Cobertura de funções: > 85%
- Propriedades de correção: 100% (todas as 53 propriedades implementadas)

**Ferramentas**:
- Jest para runner de testes
- Istanbul/nyc para cobertura
- fast-check para property-based testing
- Supertest para testes de API REST
- Discord.js mocks para testes sem conexão real

### CI/CD Pipeline

```yaml
# .github/workflows/test.yml
name: Tests

on: [push, pull_request]

jobs:
  test:
    runs-on: ubuntu-latest
    
    steps:
      - uses: actions/checkout@v3
      
      - name: Setup Node.js
        uses: actions/setup-node@v3
        with:
          node-version: '20'
      
      - name: Install dependencies
        run: npm ci
      
      - name: Run unit tests
        run: npm run test:unit
      
      - name: Run property tests
        run: npm run test:property
      
      - name: Run integration tests
        run: npm run test:integration
        env:
          GEMINI_TEST_API_KEY: ${{ secrets.GEMINI_TEST_API_KEY }}
      
      - name: Check coverage
        run: npm run test:coverage
      
      - name: Upload coverage
        uses: codecov/codecov-action@v3
```

### Testes de Performance

Além dos testes funcionais, implementar testes de performance para:

- Latência de processamento de comandos (< 500ms)
- Throughput de mensagens (> 100 msg/s por tenant)
- Tempo de resposta da IA (< 3s p95)
- Tempo de processamento de OCR (< 2s para imagens < 5MB)
- Memory leaks em execução prolongada

**Ferramenta**: Artillery ou k6 para load testing

