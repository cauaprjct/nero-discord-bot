// ─── Broadcast / Divulgação Automática Module ────────────────────────────────

// Types
export * from './types';

// Services
export { TemplateEngine } from './template.engine';
export { BroadcastService } from './broadcast.service';

// Commands
export { createDivulgarCommand } from './commands/divulgar';
export { createDivulgacoesCommand } from './commands/divulgacoes';
export { createPausarCommand } from './commands/pausar';
export { createRetomarCommand } from './commands/retomar';
export { createTemplateCommand } from './commands/template';

// Registration
export { registerBroadcastCommands } from './register';
