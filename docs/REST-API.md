# Nero Discord Bot - REST API Documentation

## Overview

The Nero Discord Bot Dashboard provides a REST API for managing tenant configurations, viewing analytics, and controlling bot behavior. All endpoints require authentication via OAuth2.

## Base URL

```
Production: https://api.nero-bot.com/v1
Development: http://localhost:3000/api
```

## Authentication

All API requests require an OAuth2 access token in the Authorization header:

```http
Authorization: Bearer YOUR_ACCESS_TOKEN
```

### Obtaining a Token

```http
POST /auth/token
Content-Type: application/json

{
  "grant_type": "client_credentials",
  "client_id": "YOUR_CLIENT_ID",
  "client_secret": "YOUR_CLIENT_SECRET"
}
```

**Response:**
```json
{
  "access_token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "token_type": "Bearer",
  "expires_in": 3600
}
```

## Endpoints

### Tenants

#### Get Tenant Information

```http
GET /tenants/{tenantId}
```

**Response:**
```json
{
  "id": "tenant-123",
  "name": "My Discord Server",
  "status": "active",
  "createdAt": "2024-01-01T00:00:00Z",
  "updatedAt": "2024-01-15T10:30:00Z"
}
```

#### Update Tenant Configuration

```http
PUT /tenants/{tenantId}/config
Content-Type: application/json

{
  "commandPrefix": "!",
  "modules": {
    "ai": { "enabled": true },
    "moderation": { "enabled": true }
  }
}
```

**Response:**
```json
{
  "success": true,
  "message": "Configuration updated successfully"
}
```

### Modules

#### List Available Modules

```http
GET /tenants/{tenantId}/modules
```

**Response:**
```json
{
  "modules": [
    {
      "id": "ai",
      "name": "AI Service",
      "description": "Natural language processing with Gemini 2.5",
      "enabled": true
    },
    {
      "id": "moderation",
      "name": "Moderation Engine",
      "description": "Automated content moderation",
      "enabled": true
    }
  ]
}
```

#### Enable/Disable Module

```http
POST /tenants/{tenantId}/modules/{moduleId}/toggle
Content-Type: application/json

{
  "enabled": true
}
```

**Response:**
```json
{
  "success": true,
  "moduleId": "ai",
  "enabled": true
}
```

### Permissions

#### List Permissions

```http
GET /tenants/{tenantId}/permissions
```

**Response:**
```json
{
  "permissions": [
    {
      "id": "perm-123",
      "resourceType": "command",
      "resourceId": "ban",
      "action": "execute",
      "roleId": "moderator"
    }
  ]
}
```

#### Create Permission

```http
POST /tenants/{tenantId}/permissions
Content-Type: application/json

{
  "resourceType": "command",
  "resourceId": "ban",
  "action": "execute",
  "roleId": "moderator"
}
```

**Response:**
```json
{
  "success": true,
  "permissionId": "perm-456"
}
```

#### Delete Permission

```http
DELETE /tenants/{tenantId}/permissions/{permissionId}
```

**Response:**
```json
{
  "success": true,
  "message": "Permission deleted successfully"
}
```

### Moderation

#### Get Moderation Configuration

```http
GET /tenants/{tenantId}/moderation/config
```

**Response:**
```json
{
  "enabled": true,
  "sensitivity": "medium",
  "autoActions": {
    "spam": "delete",
    "toxicity": "warn",
    "nsfw": "ban"
  },
  "whitelist": ["example", "test"],
  "blacklist": ["badword1", "badword2"],
  "monitoredChannels": ["channel-123", "channel-456"]
}
```

#### Update Moderation Configuration

```http
PUT /tenants/{tenantId}/moderation/config
Content-Type: application/json

{
  "sensitivity": "high",
  "autoActions": {
    "spam": "mute",
    "toxicity": "delete",
    "nsfw": "ban"
  }
}
```

**Response:**
```json
{
  "success": true,
  "message": "Moderation configuration updated"
}
```

#### Get Moderation Actions

```http
GET /tenants/{tenantId}/moderation/actions?limit=50&offset=0
```

**Query Parameters:**
- `limit`: Number of results (default: 50, max: 100)
- `offset`: Pagination offset
- `userId`: Filter by user ID
- `actionType`: Filter by action type (warn, mute, kick, ban)
- `startDate`: Filter by start date (ISO 8601)
- `endDate`: Filter by end date (ISO 8601)

**Response:**
```json
{
  "actions": [
    {
      "id": "action-123",
      "userId": "user-456",
      "moderatorId": "user-789",
      "actionType": "warn",
      "reason": "Spam detected",
      "confidence": 0.95,
      "timestamp": "2024-01-15T10:30:00Z"
    }
  ],
  "total": 150,
  "limit": 50,
  "offset": 0
}
```

### Webhooks

#### List Webhooks

```http
GET /tenants/{tenantId}/webhooks
```

**Response:**
```json
{
  "webhooks": [
    {
      "id": "webhook-123",
      "url": "https://example.com/webhook",
      "events": ["moderation.action", "ticket.created"],
      "enabled": true,
      "createdAt": "2024-01-01T00:00:00Z"
    }
  ]
}
```

#### Create Webhook

```http
POST /tenants/{tenantId}/webhooks
Content-Type: application/json

{
  "url": "https://example.com/webhook",
  "events": ["moderation.action", "ticket.created"],
  "headers": {
    "Authorization": "Bearer secret-token"
  },
  "retryPolicy": {
    "maxAttempts": 3,
    "backoffMultiplier": 2
  }
}
```

**Response:**
```json
{
  "success": true,
  "webhookId": "webhook-456"
}
```

#### Delete Webhook

```http
DELETE /tenants/{tenantId}/webhooks/{webhookId}
```

**Response:**
```json
{
  "success": true,
  "message": "Webhook deleted successfully"
}
```

### Analytics

#### Get Dashboard Statistics

```http
GET /tenants/{tenantId}/analytics/dashboard
```

**Query Parameters:**
- `period`: Time period (day, week, month)

**Response:**
```json
{
  "period": "week",
  "metrics": {
    "commandsExecuted": 1250,
    "messagesProcessed": 5430,
    "moderationActions": 23,
    "activeUsers": 145,
    "aiRequests": 890
  },
  "topCommands": [
    { "command": "help", "count": 234 },
    { "command": "ask", "count": 189 }
  ],
  "topChannels": [
    { "channelId": "channel-123", "name": "general", "activity": 1234 }
  ]
}
```

#### Generate Report

```http
POST /tenants/{tenantId}/analytics/reports
Content-Type: application/json

{
  "type": "usage",
  "period": "monthly",
  "format": "pdf"
}
```

**Response:**
```json
{
  "success": true,
  "reportId": "report-123",
  "downloadUrl": "/tenants/tenant-123/analytics/reports/report-123/download"
}
```

#### Download Report

```http
GET /tenants/{tenantId}/analytics/reports/{reportId}/download
```

**Response:** Binary file (PDF or CSV)

### Logs

#### Query Logs

```http
GET /tenants/{tenantId}/logs
```

**Query Parameters:**
- `limit`: Number of results (default: 100, max: 1000)
- `offset`: Pagination offset
- `level`: Log level (error, warn, info, debug)
- `type`: Event type (command, moderation, error, etc.)
- `userId`: Filter by user ID
- `channelId`: Filter by channel ID
- `startDate`: Start date (ISO 8601)
- `endDate`: End date (ISO 8601)

**Response:**
```json
{
  "logs": [
    {
      "id": "log-123",
      "timestamp": "2024-01-15T10:30:00Z",
      "level": "info",
      "type": "command",
      "actorId": "user-456",
      "details": {
        "command": "ban",
        "target": "user-789",
        "reason": "Spam"
      },
      "result": "success"
    }
  ],
  "total": 5430,
  "limit": 100,
  "offset": 0
}
```

#### Export Logs

```http
POST /tenants/{tenantId}/logs/export
Content-Type: application/json

{
  "format": "csv",
  "filters": {
    "startDate": "2024-01-01T00:00:00Z",
    "endDate": "2024-01-31T23:59:59Z",
    "type": "moderation"
  }
}
```

**Response:**
```json
{
  "success": true,
  "exportId": "export-123",
  "downloadUrl": "/tenants/tenant-123/logs/exports/export-123/download"
}
```

### Tickets

#### List Tickets

```http
GET /tenants/{tenantId}/tickets
```

**Query Parameters:**
- `status`: Filter by status (open, closed)
- `category`: Filter by category
- `limit`: Number of results
- `offset`: Pagination offset

**Response:**
```json
{
  "tickets": [
    {
      "id": "ticket-123",
      "number": 42,
      "category": "support",
      "creatorId": "user-456",
      "channelId": "channel-789",
      "status": "open",
      "createdAt": "2024-01-15T10:00:00Z"
    }
  ],
  "total": 156,
  "limit": 50,
  "offset": 0
}
```

#### Get Ticket Details

```http
GET /tenants/{tenantId}/tickets/{ticketId}
```

**Response:**
```json
{
  "id": "ticket-123",
  "number": 42,
  "category": "support",
  "creatorId": "user-456",
  "channelId": "channel-789",
  "status": "open",
  "createdAt": "2024-01-15T10:00:00Z",
  "participants": ["user-456", "user-789"],
  "messageCount": 15
}
```

### Scheduled Commands

#### List Schedules

```http
GET /tenants/{tenantId}/schedules
```

**Response:**
```json
{
  "schedules": [
    {
      "id": "schedule-123",
      "command": "backup",
      "args": [],
      "schedule": "0 0 * * *",
      "recurring": true,
      "timezone": "UTC",
      "nextExecution": "2024-01-16T00:00:00Z",
      "enabled": true
    }
  ]
}
```

#### Create Schedule

```http
POST /tenants/{tenantId}/schedules
Content-Type: application/json

{
  "command": "announce",
  "args": ["Daily reminder!"],
  "schedule": "0 9 * * *",
  "recurring": true,
  "timezone": "America/New_York"
}
```

**Response:**
```json
{
  "success": true,
  "scheduleId": "schedule-456"
}
```

#### Cancel Schedule

```http
DELETE /tenants/{tenantId}/schedules/{scheduleId}
```

**Response:**
```json
{
  "success": true,
  "message": "Schedule cancelled successfully"
}
```

## Error Responses

All error responses follow this format:

```json
{
  "error": {
    "code": "ERROR_CODE",
    "message": "Human-readable error message",
    "details": {
      "field": "Additional context"
    }
  }
}
```

### Common Error Codes

- `UNAUTHORIZED`: Missing or invalid authentication token
- `FORBIDDEN`: Insufficient permissions
- `NOT_FOUND`: Resource not found
- `VALIDATION_ERROR`: Invalid request data
- `RATE_LIMIT_EXCEEDED`: Too many requests
- `INTERNAL_ERROR`: Server error

### HTTP Status Codes

- `200 OK`: Successful request
- `201 Created`: Resource created successfully
- `400 Bad Request`: Invalid request data
- `401 Unauthorized`: Authentication required
- `403 Forbidden`: Insufficient permissions
- `404 Not Found`: Resource not found
- `429 Too Many Requests`: Rate limit exceeded
- `500 Internal Server Error`: Server error
- `503 Service Unavailable`: Service temporarily unavailable

## Rate Limiting

API requests are rate limited:
- **Standard**: 100 requests per minute
- **Burst**: 20 requests per second

Rate limit headers are included in all responses:

```http
X-RateLimit-Limit: 100
X-RateLimit-Remaining: 95
X-RateLimit-Reset: 1642262400
```

## Webhooks

When events occur, the bot sends POST requests to configured webhook URLs:

```http
POST https://your-webhook-url.com/endpoint
Content-Type: application/json
X-Nero-Signature: sha256=...
X-Nero-Event: moderation.action

{
  "event": "moderation.action",
  "tenantId": "tenant-123",
  "timestamp": "2024-01-15T10:30:00Z",
  "data": {
    "actionType": "ban",
    "userId": "user-456",
    "reason": "Spam detected",
    "confidence": 0.95
  }
}
```

### Webhook Events

- `moderation.action`: Moderation action executed
- `ticket.created`: New ticket created
- `ticket.closed`: Ticket closed
- `command.executed`: Command executed
- `user.joined`: User joined server
- `error.critical`: Critical error occurred

### Webhook Signature Verification

Verify webhook authenticity using the `X-Nero-Signature` header:

```typescript
import crypto from 'crypto';

function verifyWebhook(payload: string, signature: string, secret: string): boolean {
  const expectedSignature = 'sha256=' + crypto
    .createHmac('sha256', secret)
    .update(payload)
    .digest('hex');
  
  return crypto.timingSafeEqual(
    Buffer.from(signature),
    Buffer.from(expectedSignature)
  );
}
```

## Pagination

List endpoints support pagination:

```http
GET /tenants/{tenantId}/logs?limit=50&offset=100
```

**Response includes pagination metadata:**
```json
{
  "data": [...],
  "pagination": {
    "total": 500,
    "limit": 50,
    "offset": 100,
    "hasMore": true
  }
}
```

## Versioning

The API uses URL versioning:
- Current version: `/v1`
- Deprecated versions are supported for 6 months after new version release

## Support

For API support:
- Documentation: https://docs.nero-bot.com
- GitHub Issues: https://github.com/nero-bot/issues
- Email: api-support@nero-bot.com
