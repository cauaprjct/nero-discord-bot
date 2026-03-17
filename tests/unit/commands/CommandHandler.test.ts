import { Message } from 'discord.js';
import { CommandHandler } from '../../../src/commands/CommandHandler';
import { Command } from '../../../src/commands/interfaces/ICommandHandler';

describe('CommandHandler', () => {
  let commandHandler: CommandHandler;
  const tenantId = 'test-tenant';
  const prefix = '!';

  beforeEach(() => {
    commandHandler = new CommandHandler();
    commandHandler.initialize(tenantId, prefix);
  });

  describe('Command Registration', () => {
    it('should register a command successfully', () => {
      const command: Command = {
        name: 'test',
        description: 'Test command',
        parameters: [],
        permissions: [],
        execute: async () => ({ success: true, executionTime: 0 }),
      };

      expect(() => commandHandler.registerCommand(tenantId, command)).not.toThrow();
    });

    it('should throw error when registering duplicate command', () => {
      const command: Command = {
        name: 'test',
        description: 'Test command',
        parameters: [],
        permissions: [],
        execute: async () => ({ success: true, executionTime: 0 }),
      };

      commandHandler.registerCommand(tenantId, command);
      expect(() => commandHandler.registerCommand(tenantId, command)).toThrow();
    });

    it('should register command with aliases', () => {
      const command: Command = {
        name: 'test',
        description: 'Test command',
        aliases: ['t', 'tst'],
        parameters: [],
        permissions: [],
        execute: async () => ({ success: true, executionTime: 0 }),
      };

      expect(() => commandHandler.registerCommand(tenantId, command)).not.toThrow();
    });

    it('should unregister a command successfully', () => {
      const command: Command = {
        name: 'test',
        description: 'Test command',
        parameters: [],
        permissions: [],
        execute: async () => ({ success: true, executionTime: 0 }),
      };

      commandHandler.registerCommand(tenantId, command);
      expect(() => commandHandler.unregisterCommand(tenantId, 'test')).not.toThrow();
    });
  });

  describe('Message Parsing', () => {
    it('should parse message with command and no args', () => {
      const message = {
        content: '!test',
      } as Message;

      const result = commandHandler.parseMessage(tenantId, message);
      expect(result).toEqual({ command: 'test', args: [] });
    });

    it('should parse message with command and args', () => {
      const message = {
        content: '!test arg1 arg2 arg3',
      } as Message;

      const result = commandHandler.parseMessage(tenantId, message);
      expect(result).toEqual({ command: 'test', args: ['arg1', 'arg2', 'arg3'] });
    });

    it('should return null for message without prefix', () => {
      const message = {
        content: 'test arg1 arg2',
      } as Message;

      const result = commandHandler.parseMessage(tenantId, message);
      expect(result).toBeNull();
    });

    it('should return null for message with only prefix', () => {
      const message = {
        content: '!',
      } as Message;

      const result = commandHandler.parseMessage(tenantId, message);
      expect(result).toBeNull();
    });

    it('should handle multiple spaces between args', () => {
      const message = {
        content: '!test   arg1    arg2',
      } as Message;

      const result = commandHandler.parseMessage(tenantId, message);
      expect(result).toEqual({ command: 'test', args: ['arg1', 'arg2'] });
    });

    it('should convert command name to lowercase', () => {
      const message = {
        content: '!TEST arg1',
      } as Message;

      const result = commandHandler.parseMessage(tenantId, message);
      expect(result).toEqual({ command: 'test', args: ['arg1'] });
    });
  });

  describe('Command Execution', () => {
    it('should execute command successfully', async () => {
      const command: Command = {
        name: 'test',
        description: 'Test command',
        parameters: [],
        permissions: [],
        execute: async () => ({
          success: true,
          response: 'Command executed',
          executionTime: 0,
        }),
      };

      commandHandler.registerCommand(tenantId, command);

      const message = {
        content: '!test',
        author: { id: 'user123' },
        channelId: 'channel123',
        guildId: 'guild123',
      } as unknown as Message;

      const result = await commandHandler.executeCommand(tenantId, message, 'test', []);
      expect(result.success).toBe(true);
      expect(result.response).toBe('Command executed');
    });

    it('should return error for non-existent command', async () => {
      const message = {
        content: '!nonexistent',
        author: { id: 'user123' },
        channelId: 'channel123',
      } as unknown as Message;

      const result = await commandHandler.executeCommand(tenantId, message, 'nonexistent', []);
      expect(result.success).toBe(false);
      expect(result.error).toContain('not found');
    });

    it('should execute command using alias', async () => {
      const command: Command = {
        name: 'test',
        description: 'Test command',
        aliases: ['t'],
        parameters: [],
        permissions: [],
        execute: async () => ({
          success: true,
          response: 'Command executed',
          executionTime: 0,
        }),
      };

      commandHandler.registerCommand(tenantId, command);

      const message = {
        content: '!t',
        author: { id: 'user123' },
        channelId: 'channel123',
      } as unknown as Message;

      const result = await commandHandler.executeCommand(tenantId, message, 't', []);
      expect(result.success).toBe(true);
    });

    it('should timeout command execution', async () => {
      const command: Command = {
        name: 'slow',
        description: 'Slow command',
        parameters: [],
        permissions: [],
        timeout: 100,
        execute: async () => {
          await new Promise((resolve) => setTimeout(resolve, 200));
          return { success: true, executionTime: 0 };
        },
      };

      commandHandler.registerCommand(tenantId, command);

      const message = {
        content: '!slow',
        author: { id: 'user123' },
        channelId: 'channel123',
      } as unknown as Message;

      const result = await commandHandler.executeCommand(tenantId, message, 'slow', []);
      expect(result.success).toBe(false);
      expect(result.error).toContain('error');
    });
  });

  describe('Parameter Validation', () => {
    it('should validate required parameters', async () => {
      const command: Command = {
        name: 'test',
        description: 'Test command',
        parameters: [
          { name: 'arg1', description: 'First arg', type: 'string', required: true },
          { name: 'arg2', description: 'Second arg', type: 'string', required: true },
        ],
        permissions: [],
        execute: async () => ({ success: true, executionTime: 0 }),
      };

      commandHandler.registerCommand(tenantId, command);

      const message = {
        content: '!test',
        author: { id: 'user123' },
        channelId: 'channel123',
      } as unknown as Message;

      const result = await commandHandler.executeCommand(tenantId, message, 'test', []);
      expect(result.success).toBe(false);
      expect(result.error).toContain('Missing required parameter');
    });

    it('should accept optional parameters', async () => {
      const command: Command = {
        name: 'test',
        description: 'Test command',
        parameters: [
          { name: 'arg1', description: 'First arg', type: 'string', required: false },
        ],
        permissions: [],
        execute: async () => ({ success: true, response: 'OK', executionTime: 0 }),
      };

      commandHandler.registerCommand(tenantId, command);

      const message = {
        content: '!test',
        author: { id: 'user123' },
        channelId: 'channel123',
      } as unknown as Message;

      const result = await commandHandler.executeCommand(tenantId, message, 'test', []);
      expect(result.success).toBe(true);
    });

    it('should validate number parameter type', async () => {
      const command: Command = {
        name: 'test',
        description: 'Test command',
        parameters: [
          { name: 'count', description: 'Count', type: 'number', required: true },
        ],
        permissions: [],
        execute: async () => ({ success: true, executionTime: 0 }),
      };

      commandHandler.registerCommand(tenantId, command);

      const message = {
        content: '!test notanumber',
        author: { id: 'user123' },
        channelId: 'channel123',
      } as unknown as Message;

      const result = await commandHandler.executeCommand(tenantId, message, 'test', ['notanumber']);
      expect(result.success).toBe(false);
      expect(result.error).toContain('must be a number');
    });

    it('should accept valid number parameter', async () => {
      const command: Command = {
        name: 'test',
        description: 'Test command',
        parameters: [
          { name: 'count', description: 'Count', type: 'number', required: true },
        ],
        permissions: [],
        execute: async () => ({ success: true, response: 'OK', executionTime: 0 }),
      };

      commandHandler.registerCommand(tenantId, command);

      const message = {
        content: '!test 42',
        author: { id: 'user123' },
        channelId: 'channel123',
      } as unknown as Message;

      const result = await commandHandler.executeCommand(tenantId, message, 'test', ['42']);
      expect(result.success).toBe(true);
    });
  });

  describe('Help System', () => {
    it('should return help for all commands', () => {
      const command1: Command = {
        name: 'test1',
        description: 'First test command',
        parameters: [],
        permissions: [],
        execute: async () => ({ success: true, executionTime: 0 }),
      };

      const command2: Command = {
        name: 'test2',
        description: 'Second test command',
        parameters: [],
        permissions: [],
        execute: async () => ({ success: true, executionTime: 0 }),
      };

      commandHandler.registerCommand(tenantId, command1);
      commandHandler.registerCommand(tenantId, command2);

      const help = commandHandler.getCommandHelp(tenantId);
      expect(help).toContain('test1');
      expect(help).toContain('test2');
      expect(help).toContain('First test command');
      expect(help).toContain('Second test command');
    });

    it('should return help for specific command', () => {
      const command: Command = {
        name: 'test',
        description: 'Test command',
        aliases: ['t'],
        parameters: [
          { name: 'arg1', description: 'First arg', type: 'string', required: true },
        ],
        permissions: [],
        execute: async () => ({ success: true, executionTime: 0 }),
      };

      commandHandler.registerCommand(tenantId, command);

      const help = commandHandler.getCommandHelp(tenantId, 'test');
      expect(help).toContain('test');
      expect(help).toContain('Test command');
      expect(help).toContain('Aliases');
      expect(help).toContain('Parameters');
      expect(help).toContain('arg1');
    });

    it('should return error for non-existent command help', () => {
      const help = commandHandler.getCommandHelp(tenantId, 'nonexistent');
      expect(help).toContain('not found');
    });
  });
});
