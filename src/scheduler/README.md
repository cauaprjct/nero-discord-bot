# Scheduler Module

O módulo Scheduler gerencia a execução agendada de comandos no Nero Discord Bot, suportando agendamentos únicos e recorrentes.

## Funcionalidades

- **Agendamento de Comandos**: Agende comandos para execução em data/hora específicas
- **Agendamentos Recorrentes**: Suporte para execuções diárias, semanais e mensais usando expressões cron
- **Execução Automática**: Comandos são executados automaticamente no horário agendado
- **Cancelamento**: Cancele agendamentos a qualquer momento
- **Retry Logic**: Tentativas automáticas de reexecução em caso de falha (até 3 tentativas)
- **Auditoria**: Todas as execuções são registradas no Audit Logger
- **Timezone Support**: Suporte para diferentes fusos horários

## Uso

### Inicialização

```typescript
import { Scheduler } from './scheduler';
import { AuditLogger } from './audit';

const auditLogger = new AuditLogger();
const scheduler = new Scheduler(auditLogger);

// Iniciar o scheduler
await scheduler.start();
```

### Agendar Comando Único

```typescript
// Agendar comando para execução em data/hora específica
const scheduleId = await scheduler.scheduleCommand('tenant-id', {
  command: 'announce',
  args: ['Manutenção programada em 1 hora'],
  schedule: new Date('2024-01-15T10:00:00Z'),
  recurring: false,
  timezone: 'America/Sao_Paulo',
});
```

### Agendar Comando Recorrente

```typescript
// Agendar comando diário às 9h
const scheduleId = await scheduler.scheduleCommand('tenant-id', {
  command: 'daily-report',
  args: [],
  schedule: '0 9 * * *', // Cron expression: todos os dias às 9h
  recurring: true,
  timezone: 'America/Sao_Paulo',
});

// Agendar comando semanal (toda segunda-feira às 10h)
const scheduleId = await scheduler.scheduleCommand('tenant-id', {
  command: 'weekly-summary',
  args: [],
  schedule: '0 10 * * 1', // Cron expression: segundas-feiras às 10h
  recurring: true,
});

// Agendar comando mensal (primeiro dia do mês às 8h)
const scheduleId = await scheduler.scheduleCommand('tenant-id', {
  command: 'monthly-stats',
  args: [],
  schedule: '0 8 1 * *', // Cron expression: dia 1 de cada mês às 8h
  recurring: true,
});
```

### Gerenciar Agendamentos

```typescript
// Listar todos os agendamentos
const schedules = await scheduler.getSchedules('tenant-id');

// Filtrar agendamentos
const activeSchedules = await scheduler.getSchedules('tenant-id', {
  enabled: true,
  recurring: true,
});

// Obter agendamento específico
const schedule = await scheduler.getSchedule('tenant-id', 'schedule-id');

// Atualizar agendamento
await scheduler.updateSchedule('tenant-id', 'schedule-id', {
  schedule: '0 10 * * *', // Mudar horário para 10h
  enabled: true,
});

// Cancelar agendamento
await scheduler.cancelSchedule('tenant-id', 'schedule-id');

// Executar comando agendado imediatamente
await scheduler.executeScheduledCommand('schedule-id');
```

### Parar o Scheduler

```typescript
// Parar todas as tarefas agendadas
await scheduler.stop();
```

## Expressões Cron

O scheduler usa expressões cron padrão com 5 campos:

```
* * * * *
│ │ │ │ │
│ │ │ │ └─── Dia da semana (0-7, 0 e 7 = domingo)
│ │ │ └───── Mês (1-12)
│ │ └─────── Dia do mês (1-31)
│ └───────── Hora (0-23)
└─────────── Minuto (0-59)
```

### Exemplos de Expressões Cron

- `0 9 * * *` - Todos os dias às 9h
- `30 14 * * *` - Todos os dias às 14h30
- `0 0 * * 0` - Todos os domingos à meia-noite
- `0 12 1 * *` - Primeiro dia de cada mês ao meio-dia
- `*/15 * * * *` - A cada 15 minutos
- `0 9-17 * * 1-5` - De hora em hora das 9h às 17h, segunda a sexta

## Retry Logic

Quando um comando agendado falha, o scheduler automaticamente:

1. Registra o erro no Audit Logger
2. Aguarda 5 segundos (configurável)
3. Tenta executar novamente
4. Repete até 3 tentativas no total
5. Se todas as tentativas falharem, registra falha final

## Integração com Banco de Dados

O scheduler armazena todos os agendamentos na tabela `scheduled_commands`:

```sql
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
```

## Auditoria

Todas as ações do scheduler são registradas:

- Criação de agendamento
- Cancelamento de agendamento
- Execução de comando (sucesso ou falha)
- Tentativas de retry

## Considerações de Performance

- O scheduler carrega todos os agendamentos ativos na memória ao iniciar
- Cada agendamento cria uma tarefa cron separada
- Agendamentos desabilitados não consomem recursos
- Recomenda-se limitar a ~1000 agendamentos ativos por instância

## Limitações

- Agendamentos únicos (não recorrentes) devem usar objetos Date
- Agendamentos recorrentes devem usar expressões cron
- Precisão mínima de 1 minuto (limitação do node-cron)
- Timezone support depende da biblioteca node-cron

## TODO

- [ ] Integrar com CommandHandler para execução real de comandos
- [ ] Implementar cron-parser para cálculo preciso de próxima execução
- [ ] Adicionar suporte para agendamentos condicionais
- [ ] Implementar dashboard para gerenciamento visual de agendamentos
- [ ] Adicionar métricas de performance (tempo de execução, taxa de sucesso)
