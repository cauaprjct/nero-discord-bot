# User Commands Guide

## Overview

This guide covers all available commands for the Nero Discord Bot. Commands are organized by category and include usage examples.

## Command Syntax

All commands follow this format:
```
<prefix><command> [subcommand] [arguments]
```

- `<prefix>`: Configured command prefix (default: `!`)
- `<command>`: Main command name
- `[subcommand]`: Optional subcommand
- `[arguments]`: Command arguments (required or optional)

**Example:**
```
!ban @user spam
```

## General Commands

### !help

Display list of available commands or get help for a specific command.

**Usage:**
```
!help
!help <command>
```

**Examples:**
```
!help                    # List all commands
!help ban                # Get help for ban command
!help moderation         # Get help for moderation category
```

### !ping

Check bot latency and response time.

**Usage:**
```
!ping
```

**Response:**
```
🏓 Pong! Latency: 45ms
```

### !info

Display bot information and statistics.

**Usage:**
```
!info
```

**Response:**
```
📊 Nero Bot Information
Version: 1.0.0
Uptime: 2 days, 5 hours
Servers: 150
Users: 45,230
Commands executed: 125,430
```

### !config

View current bot configuration (requires admin permission).

**Usage:**
```
!config
!config <key>
```

**Examples:**
```
!config                  # View all configuration
!config prefix           # View command prefix
!config moderation       # View moderation settings
```


## AI Commands

### !ask

Ask the AI a question or have a conversation.

**Usage:**
```
!ask <question>
```

**Examples:**
```
!ask What is the capital of France?
!ask Explain quantum computing in simple terms
!ask Tell me a joke
```

**Features:**
- Maintains conversation context
- Understands follow-up questions
- Provides detailed, contextual responses

### !analyze

Analyze an image using AI vision capabilities.

**Usage:**
```
!analyze [description]
```

**Note:** Attach an image to your message.

**Examples:**
```
!analyze                           # Describe the image
!analyze What objects are in this image?
!analyze Is there any text in this image?
```

### !ocr

Extract text from an image using OCR.

**Usage:**
```
!ocr
```

**Note:** Attach an image to your message.

**Example:**
```
!ocr                              # Extract all text from image
```

**Response:**
```
📝 Extracted Text:
Hello World
This is a test image
Confidence: 95%
```

### !document

Analyze a document (PDF, DOCX, XLSX, CSV).

**Usage:**
```
!document [question]
```

**Note:** Attach a document to your message.

**Examples:**
```
!document                         # Summarize document
!document What is the main topic?
!document Extract all dates mentioned
```

**Supported Formats:**
- PDF (.pdf)
- Word (.docx)
- Excel (.xlsx)
- CSV (.csv)

## Moderation Commands

### !warn

Warn a user for rule violations.

**Usage:**
```
!warn <user> [reason]
```

**Permission:** Moderator

**Examples:**
```
!warn @user Spam
!warn @user Please follow server rules
```

### !mute

Temporarily mute a user.

**Usage:**
```
!mute <user> [duration] [reason]
```

**Permission:** Moderator

**Examples:**
```
!mute @user 1h Spam
!mute @user 30m Inappropriate language
!mute @user 1d Repeated violations
```

**Duration Format:**
- `m` = minutes
- `h` = hours
- `d` = days
- `w` = weeks

### !unmute

Remove mute from a user.

**Usage:**
```
!unmute <user> [reason]
```

**Permission:** Moderator

**Example:**
```
!unmute @user Appeal accepted
```

### !kick

Kick a user from the server.

**Usage:**
```
!kick <user> [reason]
```

**Permission:** Moderator

**Example:**
```
!kick @user Repeated rule violations
```

### !ban

Ban a user from the server.

**Usage:**
```
!ban <user> [duration] [reason]
```

**Permission:** Administrator

**Examples:**
```
!ban @user Severe rule violation
!ban @user 7d Temporary ban for spam
!ban @user permanent Harassment
```

### !unban

Remove ban from a user.

**Usage:**
```
!unban <user_id> [reason]
```

**Permission:** Administrator

**Example:**
```
!unban 123456789012345678 Ban appeal approved
```

### !clear

Delete multiple messages from a channel.

**Usage:**
```
!clear <amount> [user]
```

**Permission:** Moderator

**Examples:**
```
!clear 10                         # Delete last 10 messages
!clear 50 @user                   # Delete last 50 messages from user
```

**Limits:**
- Maximum: 100 messages
- Messages older than 14 days cannot be bulk deleted

## Ticket Commands

### !ticket

Create a support ticket.

**Usage:**
```
!ticket <category> [description]
```

**Examples:**
```
!ticket support I need help with bot setup
!ticket report User @someone is spamming
!ticket feedback Great bot, but could use more features
```

**Categories:**
- `support` - Technical support
- `report` - Report users or issues
- `feedback` - Suggestions and feedback
- `other` - Other inquiries

**What Happens:**
1. Private channel is created
2. You and support staff are added
3. Ticket number is assigned
4. Conversation happens in the ticket channel

### !close

Close the current ticket.

**Usage:**
```
!close [reason]
```

**Permission:** Ticket creator or support staff

**Example:**
```
!close Issue resolved
```

**What Happens:**
1. Ticket is marked as closed
2. Conversation is archived
3. Channel is deleted after 5 minutes
4. Summary is sent to ticket creator via DM

### !add

Add a user to the current ticket.

**Usage:**
```
!add <user>
```

**Permission:** Support staff

**Example:**
```
!add @user
```

### !remove

Remove a user from the current ticket.

**Usage:**
```
!remove <user>
```

**Permission:** Support staff

**Example:**
```
!remove @user
```

## Scheduling Commands

### !schedule

Schedule a command to run at a specific time.

**Usage:**
```
!schedule <time> <command> [args]
```

**Permission:** Administrator

**Examples:**
```
!schedule 2024-01-20 14:00 announce Server maintenance in 1 hour
!schedule tomorrow 9am remind Check daily tasks
!schedule "every day at 10am" announce Good morning!
```

**Time Formats:**
- Absolute: `2024-01-20 14:00`, `tomorrow 9am`
- Relative: `in 2 hours`, `in 30 minutes`
- Recurring: `every day at 10am`, `every Monday at 9am`

### !schedules

List all scheduled commands.

**Usage:**
```
!schedules
```

**Permission:** Administrator

**Response:**
```
📅 Scheduled Commands:
1. announce - Every day at 10:00 AM
2. backup - Every Sunday at 2:00 AM
3. remind - 2024-01-20 at 2:00 PM
```

### !cancel

Cancel a scheduled command.

**Usage:**
```
!cancel <schedule_id>
```

**Permission:** Administrator

**Example:**
```
!cancel 3                         # Cancel schedule #3
```

## Utility Commands

### !userinfo

Display information about a user.

**Usage:**
```
!userinfo [user]
```

**Examples:**
```
!userinfo                         # Your own info
!userinfo @user                   # Another user's info
```

**Response:**
```
👤 User Information
Username: JohnDoe#1234
ID: 123456789012345678
Joined: 2023-06-15
Roles: Member, Verified
Account Created: 2020-01-01
```

### !serverinfo

Display server information.

**Usage:**
```
!serverinfo
```

**Response:**
```
🏠 Server Information
Name: My Awesome Server
Owner: @ServerOwner
Members: 1,234 (1,100 online)
Channels: 45 (25 text, 20 voice)
Roles: 15
Created: 2020-01-01
```

### !avatar

Display a user's avatar.

**Usage:**
```
!avatar [user]
```

**Examples:**
```
!avatar                           # Your avatar
!avatar @user                     # Another user's avatar
```

## Permission Requirements

Commands require specific permissions:

| Command | Permission Level |
|---------|-----------------|
| !help, !ping, !info | Everyone |
| !ask, !analyze, !ocr, !document | Everyone |
| !ticket | Everyone |
| !warn, !mute, !unmute, !kick, !clear | Moderator |
| !ban, !unban | Administrator |
| !schedule, !cancel, !config | Administrator |
| !close, !add, !remove | Ticket creator or Support staff |

## Rate Limits

To prevent abuse, commands have rate limits:

- **General commands**: 10 per minute
- **AI commands**: 5 per minute
- **Moderation commands**: 20 per minute
- **Ticket commands**: 3 per 5 minutes

When rate limited, you'll see:
```
⏱️ Slow down! Please wait 30 seconds before using this command again.
```

## Tips and Best Practices

### Using AI Commands

1. **Be specific**: Clear questions get better answers
2. **Provide context**: AI remembers recent conversation
3. **Use follow-ups**: Ask clarifying questions
4. **Attach images**: For analyze and OCR commands

### Using Moderation Commands

1. **Always provide reasons**: Helps with transparency
2. **Start with warnings**: Escalate gradually
3. **Document actions**: Use clear, professional language
4. **Review context**: Check conversation history first

### Using Tickets

1. **Choose correct category**: Helps route to right team
2. **Be descriptive**: Provide details in initial message
3. **Be patient**: Support staff will respond soon
4. **Close when resolved**: Helps keep system organized

## Troubleshooting

### Command Not Working

1. Check command prefix (default: `!`)
2. Verify you have required permissions
3. Check if you're rate limited
4. Ensure bot has channel permissions
5. Try `!help <command>` for correct syntax

### AI Not Responding

1. Check if AI module is enabled
2. Verify API key is configured
3. Check rate limits
4. Try again in a few moments

### Moderation Action Failed

1. Verify bot role is above target user's role
2. Check bot has required permissions
3. Ensure target user is in the server
4. Check audit logs for details

## Getting Help

If you need assistance:

1. Use `!help <command>` for command-specific help
2. Create a ticket: `!ticket support`
3. Contact server administrators
4. Check documentation: https://docs.nero-bot.com

## Command Aliases

Many commands have shorter aliases:

| Command | Aliases |
|---------|---------|
| !help | !h, !? |
| !userinfo | !ui, !whois |
| !serverinfo | !si, !server |
| !schedule | !sched, !timer |
| !schedules | !scheduled, !timers |

## Custom Commands

Administrators can create custom commands using the dashboard or:

```
!command create <name> <response>
```

Example:
```
!command create rules Please read #rules channel
```

Then users can use:
```
!rules
```

## Feedback

We're always improving! Share feedback:
```
!ticket feedback Your suggestions here
```
