import { CommandHandler } from './CommandHandler';
import { TenantId } from '../types';
import logger from '../utils/logger';

// Utility commands
import { PingCommand } from './implementations/utility/PingCommand';
import { HelpCommand } from './implementations/utility/HelpCommand';
import { InfoCommand } from './implementations/utility/InfoCommand';
import { ConfigCommand } from './implementations/utility/ConfigCommand';

// Moderation commands
import { BanCommand } from './implementations/moderation/BanCommand';
import { KickCommand } from './implementations/moderation/KickCommand';
import { MuteCommand } from './implementations/moderation/MuteCommand';
import { WarnCommand } from './implementations/moderation/WarnCommand';
import { ClearCommand } from './implementations/moderation/ClearCommand';

// Fun commands
import { EightBallCommand } from './implementations/fun/EightBallCommand';
import { CoinFlipCommand } from './implementations/fun/CoinFlipCommand';
import { DiceCommand } from './implementations/fun/DiceCommand';
import { MemeCommand } from './implementations/fun/MemeCommand';
import { PollCommand } from './implementations/fun/PollCommand';

// Info commands
import { ServerInfoCommand } from './implementations/info/ServerInfoCommand';
import { UserInfoCommand } from './implementations/info/UserInfoCommand';
import { AvatarCommand } from './implementations/info/AvatarCommand';
import { BannerCommand } from './implementations/info/BannerCommand';
import { RoleInfoCommand } from './implementations/info/RoleInfoCommand';

// Admin commands
import { SlowmodeCommand } from './implementations/admin/SlowmodeCommand';
import { LockCommand } from './implementations/admin/LockCommand';
import { UnlockCommand } from './implementations/admin/UnlockCommand';
import { AnnounceCommand } from './implementations/admin/AnnounceCommand';
import { NickCommand } from './implementations/admin/NickCommand';
import { LicenseCommand } from './implementations/admin/license';

/**
 * Register all commands for a tenant.
 * This is the central place where all commands are loaded.
 */
export function registerAllCommands(handler: CommandHandler, tenantId: TenantId): void {
  const commands = [
    // ── Utility ──
    PingCommand,
    HelpCommand,
    InfoCommand,
    ConfigCommand,

    // ── Moderation ──
    BanCommand,
    KickCommand,
    MuteCommand,
    WarnCommand,
    ClearCommand,

    // ── Fun ──
    EightBallCommand,
    CoinFlipCommand,
    DiceCommand,
    MemeCommand,
    PollCommand,

    // ── Info ──
    ServerInfoCommand,
    UserInfoCommand,
    AvatarCommand,
    BannerCommand,
    RoleInfoCommand,

    // ── Admin ──
    SlowmodeCommand,
    LockCommand,
    UnlockCommand,
    AnnounceCommand,
    NickCommand,
    LicenseCommand,
  ];

  let registered = 0;
  for (const cmd of commands) {
    try {
      handler.registerCommand(tenantId, cmd);
      registered++;
    } catch (error) {
      logger.warn('Failed to register command', { command: cmd.name, error });
    }
  }

  logger.info(`Registered ${registered}/${commands.length} commands`, { tenantId });
}
