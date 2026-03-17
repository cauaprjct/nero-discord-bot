# Guia de Início Rápido - Nero Discord Bot

Este guia ajudará você a configurar e executar o Nero Discord Bot localmente.

## Pré-requisitos

- Node.js 20 ou superior
- Docker e Docker Compose
- Git

## Passo 1: Clonar e Instalar

```bash
# Clone o repositório
git clone <repository-url>
cd nero-discord-bot

# Instale as dependências
npm install
```

## Passo 2: Configurar Ambiente

```bash
# Copie o arquivo de exemplo
cp .env.example .env

# Edite o arquivo .env com suas configurações
# Mínimo necessário para desenvolvimento:
# - DATABASE_* (já configurado para Docker)
# - REDIS_* (já configurado para Docker)
# - GEMINI_API_KEY (obtenha em https://makersuite.google.com/app/apikey)
```

## Passo 3: Iniciar Infraestrutura

```bash
# Inicie PostgreSQL e Redis com Docker
docker-compose up -d

# Verifique se os containers estão rodando
docker-compose ps

# Veja os logs se necessário
docker-compose logs -f
```

## Passo 4: Executar Migrations

```bash
# Execute as migrations do banco de dados
npm run db:migrate
```

## Passo 5: Executar Testes

```bash
# Execute os testes para verificar a instalação
npm test
```

## Passo 6: Iniciar em Modo Desenvolvimento

```bash
# Inicie o bot em modo desenvolvimento
npm run dev
```

## Comandos Úteis

### Desenvolvimento

```bash
npm run dev          # Modo desenvolvimento com hot-reload
npm run build        # Build para produção
npm start            # Executar versão de produção
```

### Testes

```bash
npm test             # Executar todos os testes
npm run test:watch   # Executar testes em modo watch
npm test -- --coverage  # Executar com cobertura
```

### Qualidade de Código

```bash
npm run lint         # Verificar problemas de lint
npm run format       # Formatar código com Prettier
```

### Docker

```bash
docker-compose up -d      # Iniciar serviços
docker-compose down       # Parar serviços
docker-compose logs -f    # Ver logs
docker-compose ps         # Status dos containers
```

### Usando Makefile

Se você tem `make` instalado, pode usar comandos mais simples:

```bash
make setup          # Instalação completa (install + docker + migrate)
make dev            # Modo desenvolvimento
make test           # Executar testes
make docker-up      # Iniciar Docker
make docker-down    # Parar Docker
make help           # Ver todos os comandos disponíveis
```

## Estrutura do Projeto

```
nero-discord-bot/
├── src/              # Código fonte
├── tests/            # Testes
├── database/         # Scripts SQL
├── logs/             # Logs da aplicação
├── .env              # Configurações (não commitado)
└── docker-compose.yml # Infraestrutura local
```

## Próximos Passos

1. **Configurar um Tenant**: Adicione um tenant no banco de dados
2. **Configurar Discord Bot**: Crie um bot no Discord Developer Portal
3. **Adicionar Token**: Configure o token do Discord para o tenant
4. **Testar Comandos**: Teste os comandos básicos do bot

## Solução de Problemas

### Erro de Conexão com PostgreSQL

```bash
# Verifique se o container está rodando
docker-compose ps

# Reinicie o container se necessário
docker-compose restart postgres

# Verifique os logs
docker-compose logs postgres
```

### Erro de Conexão com Redis

```bash
# Verifique se o container está rodando
docker-compose ps

# Reinicie o container se necessário
docker-compose restart redis

# Verifique os logs
docker-compose logs redis
```

### Erro nas Migrations

```bash
# Verifique a conexão com o banco
docker-compose exec postgres psql -U postgres -d nero_bot -c "SELECT 1"

# Se necessário, recrie o banco
docker-compose down -v
docker-compose up -d
npm run db:migrate
```

### Problemas com Dependências

```bash
# Limpe e reinstale
rm -rf node_modules package-lock.json
npm install
```

## Suporte

Para mais informações, consulte:
- [README.md](README.md) - Documentação geral
- [ARCHITECTURE.md](ARCHITECTURE.md) - Arquitetura do sistema
- [Design Técnico](.kiro/specs/nero-discord/design.md) - Design completo
