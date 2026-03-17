# Guia de Contribuição

Obrigado por considerar contribuir com o Nero Discord Bot! Este documento fornece diretrizes para contribuir com o projeto.

## Código de Conduta

- Seja respeitoso e inclusivo
- Aceite críticas construtivas
- Foque no que é melhor para a comunidade
- Mostre empatia com outros membros da comunidade

## Como Contribuir

### Reportando Bugs

Antes de criar um issue:
1. Verifique se o bug já foi reportado
2. Verifique se está usando a versão mais recente
3. Colete informações sobre o ambiente (Node version, OS, etc)

Ao criar um issue, inclua:
- Descrição clara do problema
- Passos para reproduzir
- Comportamento esperado vs atual
- Screenshots se aplicável
- Informações do ambiente

### Sugerindo Melhorias

Para sugerir melhorias:
1. Verifique se já não existe uma sugestão similar
2. Descreva claramente a melhoria proposta
3. Explique por que seria útil
4. Forneça exemplos de uso se possível

### Pull Requests

1. **Fork o repositório**
2. **Crie uma branch** para sua feature/fix:
   ```bash
   git checkout -b feature/minha-feature
   # ou
   git checkout -b fix/meu-fix
   ```

3. **Faça suas alterações** seguindo os padrões do projeto

4. **Adicione testes** para suas alterações

5. **Execute os testes**:
   ```bash
   npm test
   npm run lint
   ```

6. **Commit suas alterações**:
   ```bash
   git commit -m "feat: adiciona nova funcionalidade X"
   ```

7. **Push para sua branch**:
   ```bash
   git push origin feature/minha-feature
   ```

8. **Abra um Pull Request**

## Padrões de Código

### TypeScript

- Use TypeScript strict mode
- Sempre defina tipos explícitos para parâmetros e retornos de funções
- Evite `any` - use `unknown` se necessário
- Use interfaces para objetos complexos

### Estilo de Código

O projeto usa ESLint e Prettier para manter consistência:

```bash
# Verificar problemas
npm run lint

# Formatar código
npm run format
```

### Convenções de Nomenclatura

- **Arquivos**: kebab-case (`user-service.ts`)
- **Classes**: PascalCase (`UserService`)
- **Interfaces**: PascalCase com prefixo I (`IUserService`)
- **Funções/Variáveis**: camelCase (`getUserById`)
- **Constantes**: UPPER_SNAKE_CASE (`MAX_RETRY_ATTEMPTS`)

### Commits

Use Conventional Commits:

- `feat:` - Nova funcionalidade
- `fix:` - Correção de bug
- `docs:` - Mudanças na documentação
- `style:` - Formatação, ponto e vírgula, etc
- `refactor:` - Refatoração de código
- `test:` - Adição ou correção de testes
- `chore:` - Manutenção, dependências, etc

Exemplos:
```
feat: adiciona suporte a comandos slash
fix: corrige vazamento de memória no cache
docs: atualiza guia de instalação
test: adiciona testes para moderation engine
```

## Estrutura de Testes

### Testes Unitários

Coloque em `tests/unit/`:
```typescript
describe('ComponentName', () => {
  it('should do something', () => {
    // Arrange
    const input = 'test';
    
    // Act
    const result = doSomething(input);
    
    // Assert
    expect(result).toBe('expected');
  });
});
```

### Testes de Propriedade

Use fast-check para testes baseados em propriedades:
```typescript
import * as fc from 'fast-check';

it('should maintain property X for all inputs', () => {
  fc.assert(
    fc.property(fc.string(), (input) => {
      const result = transform(input);
      return result.length >= input.length;
    })
  );
});
```

## Documentação

- Documente funções públicas com JSDoc
- Mantenha README.md atualizado
- Atualize ARCHITECTURE.md para mudanças arquiteturais
- Adicione comentários para lógica complexa

Exemplo de JSDoc:
```typescript
/**
 * Processa uma mensagem do Discord
 * @param message - Mensagem recebida do Discord
 * @param tenantId - ID do tenant que recebeu a mensagem
 * @returns Resultado do processamento
 * @throws {ValidationError} Se a mensagem for inválida
 */
async function processMessage(
  message: Message,
  tenantId: string
): Promise<ProcessResult> {
  // ...
}
```

## Processo de Review

Pull Requests serão revisados considerando:

1. **Funcionalidade**: O código faz o que deveria?
2. **Testes**: Há testes adequados?
3. **Qualidade**: O código é limpo e manutenível?
4. **Documentação**: Está bem documentado?
5. **Performance**: Há preocupações de performance?
6. **Segurança**: Há vulnerabilidades?

## Dúvidas?

Se tiver dúvidas sobre como contribuir:
- Abra uma issue com a tag `question`
- Entre em contato com os mantenedores

## Licença

Ao contribuir, você concorda que suas contribuições serão licenciadas sob a mesma licença do projeto (MIT).
