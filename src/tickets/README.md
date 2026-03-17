# Ticket System Module

## Overview

The Ticket System provides a comprehensive support ticket management solution for Discord servers. It creates private channels for each ticket, manages participants, archives message history, and provides detailed statistics.

## Features

- **Private Channel Creation**: Each ticket gets its own private Discord channel
- **Participant Management**: Add/remove users and support roles to tickets
- **Unique Numbering**: Sequential ticket numbers per tenant
- **Message Archival**: Complete message history saved to database on close
- **Categorization**: Organize tickets by category
- **Support Notifications**: Automatic notifications to support roles
- **Statistics**: Comprehensive ticket analytics and reporting
- **User Limits**: Configurable maximum open tickets per user

## Usage

### Basic Setup

```typescript
import { TicketSystem } from './tickets';
import { Client } from 'discord.js';

const ticketSystem = new TicketSystem();

// Register a tenant's Discord client
ticketSystem.registerClient(tenantId, discordClient, {
  supportRoles: ['role_id_1', 'role_id_2'],
  categories: ['Technical', 'Billing', 'General'],
  ticketChannelCategory: 'Support Tickets',
  notificationChannel: 'channel_id',
  maxOpenTicketsPerUser: 3,
});
```

### Creating a Ticket

```typescript
const ticket = await ticketSystem.createTicket(
  tenantId,
  userId,
  'Technical',
  'I need help with my account'
);

console.log(`Ticket #${ticket.ticketNumber} created in channel ${ticket.channelId}`);
```

### Closing a Ticket

```typescript
await ticketSystem.closeTicket(
  tenantId,
  ticketId,
  moderatorId,
  'Issue resolved'
);
```

### Managing Participants

```typescript
// Add a participant
await ticketSystem.addParticipant(tenantId, ticketId, userId);

// Remove a participant
await ticketSystem.removeParticipant(tenantId, ticketId, userId);
```

### Querying Tickets

```typescript
// Get a specific ticket
const ticket = await ticketSystem.getTicket(tenantId, ticketId);

// List tickets with filters
const openTickets = await ticketSystem.listTickets(tenantId, {
  status: 'open',
  category: 'Technical',
});

// Get ticket messages
const messages = await ticketSystem.getTicketMessages(tenantId, ticketId);
```

### Statistics

```typescript
const stats = await ticketSystem.getStatistics(tenantId, 'week');

console.log(`Total tickets: ${stats.totalTickets}`);
console.log(`Open tickets: ${stats.openTickets}`);
console.log(`Average resolution time: ${stats.averageResolutionTime}ms`);
console.log(`Tickets by category:`, stats.ticketsByCategory);
```

## Configuration

### TicketSystemConfig

```typescript
interface TicketSystemConfig {
  // Required: Role IDs that have access to all tickets
  supportRoles: string[];
  
  // Required: Available ticket categories
  categories: string[];
  
  // Optional: Category to create ticket channels in
  ticketChannelCategory?: string;
  
  // Optional: Channel to send new ticket notifications
  notificationChannel?: string;
  
  // Optional: Category to move closed tickets before deletion
  archiveCategory?: string;
  
  // Optional: Maximum open tickets per user (default: unlimited)
  maxOpenTicketsPerUser?: number;
}
```

## Ticket Lifecycle

1. **Creation**
   - User requests ticket with category and initial message
   - System creates private Discord channel
   - Adds user and support roles to channel
   - Assigns unique ticket number
   - Sends notification to support roles
   - Records ticket in database

2. **Active**
   - Users and support staff communicate in private channel
   - Additional participants can be added/removed
   - Category can be updated

3. **Closure**
   - Moderator closes ticket with optional reason
   - System archives all messages to database
   - Sends summary to ticket creator via DM
   - Deletes Discord channel after 10 seconds

## Message Archival

When a ticket is closed, all messages are archived to the database including:
- Message content
- Author ID
- Timestamp
- Attachments (URL, filename, size, content type)

Archived messages can be retrieved using `getTicketMessages()`.

## Statistics

The system tracks:
- Total tickets (all time or by period)
- Open vs closed tickets
- Average resolution time
- Tickets by category
- Top ticket creators

Available periods: `day`, `week`, `month`, `all`

## Error Handling

The system handles various error scenarios:
- Missing Discord client or configuration
- Invalid categories
- User exceeding open ticket limit
- Attempting to close already closed ticket
- Channel not found
- Permission errors

All errors are logged and thrown with descriptive messages.

## Database Schema

### tickets table
```sql
CREATE TABLE tickets (
  id UUID PRIMARY KEY,
  tenant_id UUID REFERENCES tenants(id) ON DELETE CASCADE,
  ticket_number SERIAL,
  category VARCHAR(100) NOT NULL,
  creator_id VARCHAR(100) NOT NULL,
  channel_id VARCHAR(100) NOT NULL,
  status VARCHAR(50) DEFAULT 'open',
  created_at TIMESTAMP DEFAULT NOW(),
  closed_at TIMESTAMP,
  closed_by VARCHAR(100),
  close_reason TEXT
);
```

### ticket_messages table
```sql
CREATE TABLE ticket_messages (
  id UUID PRIMARY KEY,
  ticket_id UUID REFERENCES tickets(id) ON DELETE CASCADE,
  user_id VARCHAR(100) NOT NULL,
  content TEXT NOT NULL,
  attachments JSONB,
  timestamp TIMESTAMP DEFAULT NOW()
);
```

## Integration with Bot Core

```typescript
import { TicketSystem } from './tickets';
import { BotCore } from './core';

class MyBot {
  private ticketSystem: TicketSystem;
  
  async initialize() {
    this.ticketSystem = new TicketSystem();
    
    // Register for each tenant
    for (const tenant of tenants) {
      this.ticketSystem.registerClient(
        tenant.id,
        tenant.discordClient,
        tenant.ticketConfig
      );
    }
  }
  
  async handleTicketCommand(message: Message) {
    if (message.content.startsWith('!ticket')) {
      const category = 'General';
      const initialMessage = message.content.replace('!ticket', '').trim();
      
      const ticket = await this.ticketSystem.createTicket(
        tenantId,
        message.author.id,
        category,
        initialMessage
      );
      
      await message.reply(`Ticket #${ticket.ticketNumber} created! Check <#${ticket.channelId}>`);
    }
  }
}
```

## Best Practices

1. **Category Management**: Define clear, specific categories for your use case
2. **Support Roles**: Assign appropriate roles with proper permissions
3. **Notification Channel**: Use a dedicated channel for ticket notifications
4. **User Limits**: Set reasonable limits to prevent abuse
5. **Regular Cleanup**: Monitor and close stale tickets
6. **Statistics Review**: Regularly review statistics to improve support

## Requirements Satisfied

This implementation satisfies the following requirements:

- **15.1**: Creates private channel for each ticket
- **15.2**: Adds user and support roles to ticket channel
- **15.3**: Assigns unique number and timestamp to each ticket
- **15.4**: Archives complete message history on close
- **15.5**: Supports ticket categorization
- **15.6**: Notifies support roles when ticket is created
