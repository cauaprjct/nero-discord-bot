// Core exports
export { BotCore } from './BotCore';
export { ModuleManager } from './ModuleManager';
export { BaseModule } from './BaseModule';

// Interfaces
export { IBotCore, DiscordEvent, EventHandler } from './interfaces/IBotCore';
export { IModule, ModuleContext } from './interfaces/IModule';

// Repositories
export { TenantConfigRepository } from './repositories/TenantConfigRepository';

// Default instances
export { default as botCore } from './BotCore';
export { default as moduleManager } from './ModuleManager';
export { default as tenantConfigRepository } from './repositories/TenantConfigRepository';
