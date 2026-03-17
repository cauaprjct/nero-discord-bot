/**
 * Command Implementations Index
 *
 * This file exports all command implementations organized by category.
 * Commands are registered with the CommandHandler through the CommandModule.
 */

// Utility Commands (static exports)
export { HelpCommand } from './utility/HelpCommand';
export { PingCommand } from './utility/PingCommand';
export { InfoCommand } from './utility/InfoCommand';
export { ConfigCommand } from './utility/ConfigCommand';

// Moderation Commands (static exports)
export { WarnCommand } from './moderation/WarnCommand';
export { MuteCommand } from './moderation/MuteCommand';
export { KickCommand } from './moderation/KickCommand';
export { BanCommand } from './moderation/BanCommand';
export { ClearCommand } from './moderation/ClearCommand';

// AI Commands (class exports - require service injection)
export { AskCommand } from './ai/AskCommand';
export { AnalyzeCommand } from './ai/AnalyzeCommand';
export { OCRCommand } from './ai/OCRCommand';
export { DocumentCommand } from './ai/DocumentCommand';

// Ticket Commands (class exports - require service injection)
export { TicketCommand } from './tickets/TicketCommand';
export { CloseCommand } from './tickets/CloseCommand';
export { AddCommand } from './tickets/AddCommand';
export { RemoveCommand } from './tickets/RemoveCommand';

// Scheduling Commands (class exports - require service injection)
export { ScheduleCommand } from './scheduling/ScheduleCommand';
export { SchedulesCommand } from './scheduling/SchedulesCommand';
export { CancelCommand } from './scheduling/CancelCommand';
