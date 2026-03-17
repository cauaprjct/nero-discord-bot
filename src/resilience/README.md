# Resilience Module

Sistema de tratamento de erros e resiliência para o Nero Discord Bot.

## Visão Geral

O módulo de resiliência fornece mecanismos para garantir que o bot continue operando mesmo quando componentes individuais falham. Implementa os seguintes padrões:

- **Circuit Breakers**: Protege contra falhas em cascata de APIs externas
- **Error Boundaries**: Isola falhas de módulos para prevenir propagação
- **Error Notification**: Notifica administradores sobre erros críticos
- **User-Friendly Errors**: Formata erros técnicos em mensagens amigáveis

## Componentes

### CircuitBreaker

Implementa o padrão Circuit Breaker para proteger chamadas a serviços externos.

**Estados:**
- `CLOSED`: Operação normal, requisições passam
- `OPEN`: Muitas falhas, requisições são bloqueadas
- `HALF_OPEN`: Testando recuperação, requisições limitadas

**Exemplo de uso:**
```typescript
import { CircuitBreaker } from './CircuitBreaker';

const circuitBreaker = new CircuitBreaker({
  failureThreshold: 5,
  successThreshold: 2,
  timeout: 60000,
  halfOpenRequests: 1,
  name: 'External API',
});

try {
  const result = await circuitBreaker.execute(async () => {
    return await externalApiCall();
  });
} catch (error) {
  // Circuit breaker aberto ou chamada falhou
}
```

### ErrorBoundary

Isola falhas de módulos e fornece fallbacks.

**Exemplo de uso:**
```typescript
import { ErrorBoundary } from './ErrorBoundary';

const result = await ErrorBoundary.execute(
  async () => {
    return await riskyOperation();
  },
  {
    moduleName: 'MyModule',
    fallback: async () => {
      return defaultValue;
    },
    onError: (error) => {
      logger.error('Module failed', { error });
    },
  }
);

if (result.success) {
  console.log('Data:', result.data);
  console.log('Fallback used:', result.fallbackUsed);
} else {
  console.error('Operation failed:', result.error);
}
```

### ErrorNotifier

Detecta erros críticos e notifica administradores.

**Exemplo de uso:**
```typescript
import errorNotifier from './ErrorNotifier';
import { ErrorSeverity } from './interfaces/IErrorNotifier';

// Configurar notificações
errorNotifier.configure('tenant-id', {
  adminChannelId: 'channel-id',
  adminUserIds: ['user-id-1', 'user-id-2'],
  notifyOnSeverity: [ErrorSeverity.HIGH, ErrorSeverity.CRITICAL],
});

// Notificar erro crítico
await errorNotifier.notifyCriticalError('tenant-id', {
  severity: ErrorSeverity.CRITICAL,
  module: 'AIService',
  message: 'Gemini API is down',
  error: new Error('Connection timeout'),
  context: { attempts: 5 },
  timestamp: new Date(),
});
```

### UserErrorFormatter

Formata erros técnicos em mensagens amigáveis para usuários.

**Exemplo de uso:**
```typescript
import userErrorFormatter from './UserErrorFormatter';
import { ErrorCategory } from './interfaces/IUserErrorFormatter';

try {
  await someOperation();
} catch (error) {
  const userError = userErrorFormatter.formatError(
    error as Error,
    ErrorCategory.SERVICE_UNAVAILABLE
  );

  // Enviar para usuário
  await message.reply(userErrorFormatter.formatAsDiscordMessage(userError));
}
```

### ResilienceManager

Gerenciador central que integra todos os componentes de resiliência.

**Exemplo de uso:**
```typescript
import resilienceManager from './ResilienceManager';

// Inicializar circuit breakers padrão
resilienceManager.initializeDefaultCircuitBreakers();

// Executar com circuit breaker
try {
  const result = await resilienceManager.executeWithCircuitBreaker(
    'gemini-api',
    async () => {
      return await geminiApiCall();
    }
  );
} catch (error) {
  // Formatar erro para usuário
  const message = resilienceManager.formatErrorAsDiscordMessage(
    error as Error,
    ErrorCategory.SERVICE_UNAVAILABLE
  );
  await channel.send(message);

  // Notificar se crítico
  await resilienceManager.notifyCriticalError(
    tenantId,
    resilienceManager.createCriticalError(
      'GeminiAPI',
      error as Error,
      ErrorSeverity.HIGH
    )
  );
}

// Verificar saúde dos circuit breakers
const health = resilienceManager.getCircuitBreakerHealth();
console.log('Healthy:', health.healthy);
console.log('Unhealthy services:', health.unhealthy);
```

## Requisitos Validados

- **20.1**: Isolamento de falhas de módulos (ErrorBoundary)
- **20.2**: Fallback para APIs indisponíveis (ErrorBoundary + CircuitBreaker)
- **20.4**: Notificação de erros críticos (ErrorNotifier)
- **20.5**: Circuit breaker para APIs externas (CircuitBreaker)
- **20.6**: Mensagens de erro amigáveis (UserErrorFormatter)

## Integração com Outros Módulos

### AIService

```typescript
import resilienceManager from '../resilience/ResilienceManager';

const result = await resilienceManager.executeWithCircuitBreaker(
  'gemini-api',
  async () => {
    return await this.geminiClient.generateContent(prompt);
  }
);
```

### Command Handler

```typescript
import resilienceManager from '../resilience/ResilienceManager';
import { ErrorCategory } from '../resilience/interfaces/IUserErrorFormatter';

try {
  await command.execute(context);
} catch (error) {
  const userMessage = resilienceManager.formatErrorAsDiscordMessage(
    error as Error,
    ErrorCategory.INTERNAL
  );
  await context.message.reply(userMessage);
}
```

## Monitoramento

O módulo fornece monitoramento centralizado de circuit breakers:

```typescript
import circuitBreakerMonitor from './CircuitBreakerMonitor';

// Verificar status de um circuit breaker específico
const status = circuitBreakerMonitor.getCircuitBreakerStatus('gemini-api');
console.log('State:', status?.state);
console.log('Failures:', status?.failureCount);

// Verificar todos os circuit breakers
const allStatuses = circuitBreakerMonitor.getAllCircuitBreakerStatuses();

// Resetar um circuit breaker manualmente
circuitBreakerMonitor.resetCircuitBreaker('gemini-api');
```

## Testes

Execute os testes do módulo:

```bash
npm test -- src/resilience
```

## Configuração

Circuit breakers podem ser configurados por ambiente:

```typescript
const config = {
  failureThreshold: 5,      // Abre após 5 falhas consecutivas
  successThreshold: 2,      // Fecha após 2 sucessos em half-open
  timeout: 60000,           // Tenta half-open após 60s
  halfOpenRequests: 1,      // Permite 1 request em half-open
};
```

Notificações de erro podem ser configuradas por tenant:

```typescript
const notificationConfig = {
  adminChannelId: 'channel-id',
  adminUserIds: ['user-1', 'user-2'],
  notifyOnSeverity: [ErrorSeverity.HIGH, ErrorSeverity.CRITICAL],
};
```
