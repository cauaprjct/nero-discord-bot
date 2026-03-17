import { Client } from '@elastic/elasticsearch';
import logger from '../utils/logger';

/**
 * ElasticsearchLogger
 *
 * Sends logs to Elasticsearch for centralized log aggregation and search
 */
export class ElasticsearchLogger {
  private client: Client | null = null;
  private indexPrefix: string = 'nero-logs';
  private enabled: boolean = false;

  /**
   * Initialize Elasticsearch client
   */
  async initialize(config: { node: string; enabled?: boolean }): Promise<void> {
    try {
      if (config.enabled === false) {
        logger.info('Elasticsearch logging disabled');
        return;
      }

      this.client = new Client({
        node: config.node,
      });

      // Test connection
      await this.client.ping();

      this.enabled = true;

      // Create index template
      await this.createIndexTemplate();

      logger.info('Elasticsearch logger initialized', { node: config.node });
    } catch (error) {
      logger.error('Failed to initialize Elasticsearch logger', { error });
      this.enabled = false;
      // Don't throw - logging to Elasticsearch is optional
    }
  }

  /**
   * Create index template with mappings
   */
  private async createIndexTemplate(): Promise<void> {
    if (!this.client) return;

    try {
      await this.client.indices.putIndexTemplate({
        name: `${this.indexPrefix}-template`,
        body: {
          index_patterns: [`${this.indexPrefix}-*`],
          template: {
            settings: {
              number_of_shards: 1,
              number_of_replicas: 1,
              'index.lifecycle.name': 'nero-logs-policy',
              'index.lifecycle.rollover_alias': `${this.indexPrefix}`,
            },
            mappings: {
              properties: {
                '@timestamp': {
                  type: 'date',
                },
                level: {
                  type: 'keyword',
                },
                message: {
                  type: 'text',
                  fields: {
                    keyword: {
                      type: 'keyword',
                      ignore_above: 256,
                    },
                  },
                },
                tenant_id: {
                  type: 'keyword',
                },
                action_type: {
                  type: 'keyword',
                },
                actor_id: {
                  type: 'keyword',
                },
                target_id: {
                  type: 'keyword',
                },
                channel_id: {
                  type: 'keyword',
                },
                guild_id: {
                  type: 'keyword',
                },
                user_id: {
                  type: 'keyword',
                },
                command_name: {
                  type: 'keyword',
                },
                service: {
                  type: 'keyword',
                },
                error_name: {
                  type: 'keyword',
                },
                error_message: {
                  type: 'text',
                },
                error_stack: {
                  type: 'text',
                },
                details: {
                  type: 'object',
                  enabled: true,
                },
                result: {
                  type: 'keyword',
                },
                execution_time: {
                  type: 'long',
                },
                response_time: {
                  type: 'long',
                },
                status_code: {
                  type: 'integer',
                },
              },
            },
          },
        },
      });

      logger.info('Elasticsearch index template created');
    } catch (error) {
      logger.error('Failed to create Elasticsearch index template', { error });
    }
  }

  /**
   * Create ILM policy for log retention
   */
  async createILMPolicy(retentionDays: number = 30): Promise<void> {
    if (!this.client || !this.enabled) return;

    try {
      await this.client.ilm.putLifecycle({
        name: 'nero-logs-policy',
        body: {
          policy: {
            phases: {
              hot: {
                min_age: '0ms',
                actions: {
                  rollover: {
                    max_age: '1d',
                    max_size: '50gb',
                  },
                  set_priority: {
                    priority: 100,
                  },
                },
              },
              warm: {
                min_age: '7d',
                actions: {
                  set_priority: {
                    priority: 50,
                  },
                  shrink: {
                    number_of_shards: 1,
                  },
                },
              },
              delete: {
                min_age: `${retentionDays}d`,
                actions: {
                  delete: {},
                },
              },
            },
          },
        },
      });

      logger.info('Elasticsearch ILM policy created', { retentionDays });
    } catch (error) {
      logger.error('Failed to create Elasticsearch ILM policy', { error });
    }
  }

  /**
   * Log an event to Elasticsearch
   */
  async log(event: LogEvent): Promise<void> {
    if (!this.client || !this.enabled) return;

    try {
      const index = this.getIndexName();

      await this.client.index({
        index,
        body: {
          '@timestamp': event.timestamp || new Date(),
          level: event.level || 'info',
          message: event.message,
          tenant_id: event.tenantId,
          action_type: event.actionType,
          actor_id: event.actorId,
          target_id: event.targetId,
          channel_id: event.channelId,
          guild_id: event.guildId,
          user_id: event.userId,
          command_name: event.commandName,
          service: event.service,
          error_name: event.errorName,
          error_message: event.errorMessage,
          error_stack: event.errorStack,
          details: event.details,
          result: event.result,
          execution_time: event.executionTime,
          response_time: event.responseTime,
          status_code: event.statusCode,
        },
      });
    } catch (error) {
      // Don't log to Winston to avoid infinite loop
      console.error('Failed to log to Elasticsearch:', error);
    }
  }

  /**
   * Bulk log events to Elasticsearch
   */
  async bulkLog(events: LogEvent[]): Promise<void> {
    if (!this.client || !this.enabled || events.length === 0) return;

    try {
      const index = this.getIndexName();
      const body = events.flatMap((event) => [
        { index: { _index: index } },
        {
          '@timestamp': event.timestamp || new Date(),
          level: event.level || 'info',
          message: event.message,
          tenant_id: event.tenantId,
          action_type: event.actionType,
          actor_id: event.actorId,
          target_id: event.targetId,
          channel_id: event.channelId,
          guild_id: event.guildId,
          user_id: event.userId,
          command_name: event.commandName,
          service: event.service,
          error_name: event.errorName,
          error_message: event.errorMessage,
          error_stack: event.errorStack,
          details: event.details,
          result: event.result,
          execution_time: event.executionTime,
          response_time: event.responseTime,
          status_code: event.statusCode,
        },
      ]);

      await this.client.bulk({ body });
    } catch (error) {
      console.error('Failed to bulk log to Elasticsearch:', error);
    }
  }

  /**
   * Search logs in Elasticsearch
   */
  async search(query: SearchQuery): Promise<SearchResult[]> {
    if (!this.client || !this.enabled) {
      return [];
    }

    try {
      const must: Record<string, unknown>[] = [];

      if (query.tenantId) {
        must.push({ term: { tenant_id: query.tenantId } });
      }

      if (query.level) {
        must.push({ term: { level: query.level } });
      }

      if (query.actionType) {
        must.push({ term: { action_type: query.actionType } });
      }

      if (query.userId) {
        must.push({ term: { user_id: query.userId } });
      }

      if (query.channelId) {
        must.push({ term: { channel_id: query.channelId } });
      }

      if (query.message) {
        must.push({ match: { message: query.message } });
      }

      if (query.startDate || query.endDate) {
        const range: { gte?: string; lte?: string } = {};
        if (query.startDate) range.gte = query.startDate.toISOString();
        if (query.endDate) range.lte = query.endDate.toISOString();
        must.push({ range: { '@timestamp': range } });
      }

      const result = await this.client.search({
        index: `${this.indexPrefix}-*`,
        query: {
          bool: {
            must: must as never[],
          },
        },
        sort: [{ '@timestamp': { order: 'desc' as const } }],
        size: query.limit || 100,
        from: query.offset || 0,
      });

      return result.hits.hits.map((hit: any) => ({
        id: hit._id,
        ...hit._source,
      }));
    } catch (error) {
      logger.error('Failed to search Elasticsearch', { query, error });
      return [];
    }
  }

  /**
   * Get current index name (date-based)
   */
  private getIndexName(): string {
    const date = new Date();
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${this.indexPrefix}-${year}.${month}.${day}`;
  }

  /**
   * Close Elasticsearch client
   */
  async close(): Promise<void> {
    if (this.client) {
      await this.client.close();
      this.enabled = false;
      logger.info('Elasticsearch logger closed');
    }
  }
}

export interface LogEvent {
  timestamp?: Date;
  level?: 'debug' | 'info' | 'warn' | 'error';
  message: string;
  tenantId?: string;
  actionType?: string;
  actorId?: string;
  targetId?: string;
  channelId?: string;
  guildId?: string;
  userId?: string;
  commandName?: string;
  service?: string;
  errorName?: string;
  errorMessage?: string;
  errorStack?: string;
  details?: Record<string, unknown>;
  result?: 'success' | 'failure';
  executionTime?: number;
  responseTime?: number;
  statusCode?: number;
}

export interface SearchQuery {
  tenantId?: string;
  level?: string;
  actionType?: string;
  userId?: string;
  channelId?: string;
  message?: string;
  startDate?: Date;
  endDate?: Date;
  limit?: number;
  offset?: number;
}

export interface SearchResult {
  id: string;
  '@timestamp': Date;
  level: string;
  message: string;
  [key: string]: unknown;
}

export default new ElasticsearchLogger();
