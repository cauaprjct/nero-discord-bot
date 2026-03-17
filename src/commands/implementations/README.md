# Bot Commands Implementation

This directory contains all bot command implementations organized by category.

## Command Categories

### 1. Utility Commands (`utility/`)

Basic bot utility commands for information and help.

- **!help** - Show list of available commands or detailed help for a specific command
  - Aliases: `h`, `commands`
  - Usage: `!help [command]`

- **!ping** - Check bot latency and responsiveness
  - Aliases: `latency`
  - Shows message latency and WebSocket ping

- **!info** - Show information about the bot
  - Aliases: `about`, `botinfo`
  - Displays version, uptime, memory usage, and server statistics

- **!config** - View current bot configuration
  - Aliases: `configuration`, `settings`
  - Requires: `config:view` permission
  - Shows enabled modules and configuration summary

### 2. Moderation Commands (`moderation/`)

Commands for server moderation and user management.

- **!warn** - Issue a warning to a user
  - Aliases: `warning`
  - Usage: `!warn <user> <reason>`
  - Requires: `moderation:warn` permission
  - Sends DM to user and logs the warning

- **!mute** - Mute a user for a specified duration
  - Aliases: `timeout`, `silence`
  - Usage: `!mute <user> [duration] [reason]`
  - Duration: 1-40320 minutes (default: 10 minutes)
  - Requires: `moderation:mute` permission

- **!kick** - Kick a user from the server
  - Aliases: `remove`
  - Usage: `!kick <user> [reason]`
  - Requires: `moderation:kick` permission
  - User can rejoin with an invite link

- **!ban** - Ban a user from the server
  - Aliases: `banish`
  - Usage: `!ban <user> [reason]`
  - Requires: `moderation:ban` permission
  - Deletes messages from the last 24 hours

- **!clear** - Delete multiple messages from the channel
  - Aliases: `purge`, `clean`
  - Usage: `!clear <amount>`
  - Amount: 1-100 messages
  - Requires: `moderation:clear` permission
  - Only works on messages less than 14 days old

### 3. AI Commands (`ai/`)

Commands that use AI for text processing, image analysis, OCR, and document analysis.

- **!ask** - Ask a question to the AI
  - Aliases: `ai`, `question`
  - Usage: `!ask <question>`
  - Maintains conversation context per user/channel
  - Powered by Gemini 2.5

- **!analyze** - Analyze an image using AI vision
  - Aliases: `vision`, `see`
  - Usage: `!analyze [prompt]` (attach image)
  - Supports: PNG, JPEG, GIF, WEBP (max 10MB)
  - Detects objects, text, and provides description

- **!ocr** - Extract text from an image
  - Aliases: `extracttext`, `readimage`
  - Usage: `!ocr` (attach image)
  - Supports: PNG, JPEG, GIF, WEBP (max 10MB)
  - Returns extracted text with confidence score

- **!document** - Analyze a document
  - Aliases: `doc`, `analyze-doc`
  - Usage: `!document [question]` (attach document)
  - Supports: PDF, DOCX, XLSX, CSV (max 25MB)
  - Provides summary or answers specific questions

### 4. Ticket Commands (`tickets/`)

Commands for managing support tickets.

- **!ticket** - Open a new support ticket
  - Aliases: `support`, `help-ticket`
  - Usage: `!ticket <category> <message>`
  - Creates a private channel for the ticket
  - Notifies support team

- **!close** - Close the current support ticket
  - Aliases: `close-ticket`, `resolve`
  - Usage: `!close [reason]`
  - Only works in ticket channels
  - Archives messages before closing

- **!add** - Add a user to the current ticket
  - Aliases: `add-user`, `invite`
  - Usage: `!add <user>`
  - Only ticket creator or support staff can add users

- **!remove** - Remove a user from the current ticket
  - Aliases: `remove-user`, `kick-user`
  - Usage: `!remove <user>`
  - Cannot remove the ticket creator

### 5. Scheduling Commands (`scheduling/`)

Commands for scheduling future command execution.

- **!schedule** - Schedule a command for future execution
  - Aliases: `sched`, `plan`
  - Usage: `!schedule <time> <command> [args]`
  - Time formats:
    - Relative: `10m`, `2h`, `1d`
    - Cron: `0 9 * * *` (daily at 9am)
  - Requires: `scheduler:create` permission

- **!schedules** - List all scheduled commands
  - Aliases: `list-schedules`, `scheduled`
  - Shows schedule ID, command, next/last execution
  - Requires: `scheduler:view` permission

- **!cancel** - Cancel a scheduled command
  - Aliases: `cancel-schedule`, `unschedule`
  - Usage: `!cancel <schedule-id>`
  - Requires: `scheduler:delete` permission

## Architecture

### Command Structure

Commands are implemented in two ways:

1. **Static Commands**: Simple commands that don't require service dependencies
   - Exported as `Command` objects
   - Examples: help, ping, info, config, moderation commands

2. **Service-Dependent Commands**: Commands that require service injection
   - Exported as classes with a `getCommand()` method
   - Examples: AI commands, ticket commands, scheduling commands

### Registration

Commands are registered through the `CommandRegistry` class, which:
- Handles dependency injection for service-dependent commands
- Registers all commands with the `CommandHandler`
- Organizes commands by category
- Manages command lifecycle (register/unregister)

### Integration

Commands integrate with:
- **CommandHandler**: Parses and executes commands
- **RateLimiter**: Enforces rate limits per user/command
- **PermissionSystem**: Checks user permissions before execution
- **AuditLogger**: Logs command executions and results
- **AIService**: Processes AI requests (Gemini 2.5)
- **OCRProcessor**: Extracts text from images
- **DocumentAnalyzer**: Analyzes documents
- **TicketSystem**: Manages support tickets
- **Scheduler**: Schedules future command execution

## Requirements Mapping

- **Requirements 2.1, 2.2**: Utility commands (help, ping, info, config)
- **Requirement 7.2**: Moderation commands (warn, mute, kick, ban, clear)
- **Requirement 3.1**: AI text processing (ask)
- **Requirement 4.1**: OCR processing (ocr)
- **Requirement 5.1**: Document analysis (document)
- **Requirement 8.1**: Image analysis (analyze)
- **Requirements 15.1, 15.2**: Ticket system (ticket, close, add, remove)
- **Requirements 14.1, 14.4**: Command scheduling (schedule, schedules, cancel)

## Error Handling

All commands implement consistent error handling:
- Validate input parameters
- Check permissions before execution
- Provide user-friendly error messages
- Log errors for debugging
- Return execution time for monitoring

## Testing

Commands should be tested for:
- Correct parameter validation
- Permission checks
- Service integration
- Error handling
- Rate limiting
- Execution timeout
