import { PermissionSystem } from '../../../src/permissions/PermissionSystem';
import {
  Permission,
  PermissionDefinition,
  RoleHierarchy,
} from '../../../src/permissions/interfaces/IPermissionSystem';
import db from '../../../src/database/client';
import redis from '../../../src/database/redis';

// Mock dependencies
jest.mock('../../../src/database/client');
jest.mock('../../../src/database/redis');
jest.mock('../../../src/utils/logger');

describe('PermissionSystem', () => {
  let permissionSystem: PermissionSystem;

  const mockTenantId = 'tenant-123';
  const mockUserId = 'user-456';
  const mockRoleId = 'admin';

  beforeEach(() => {
    jest.clearAllMocks();

    // Mock cache methods used by PermissionSystem via the mocked redis module
    (redis.sAdd as jest.Mock).mockResolvedValue(1);
    (redis.sRem as jest.Mock).mockResolvedValue(1);
    (redis.sMembers as jest.Mock).mockResolvedValue([]);
    (redis.expire as jest.Mock).mockResolvedValue(true);
    (redis.get as jest.Mock).mockResolvedValue(null);
    (redis.set as jest.Mock).mockResolvedValue(undefined);

    permissionSystem = new PermissionSystem();
  });

  describe('assignRole', () => {
    it('should assign a role to a user', async () => {
      await permissionSystem.assignRole(mockTenantId, mockUserId, mockRoleId);

      expect(redis.sAdd).toHaveBeenCalledWith(
        `permissions:${mockTenantId}:user:${mockUserId}:roles`,
        mockRoleId
      );
      expect(redis.expire).toHaveBeenCalledWith(
        `permissions:${mockTenantId}:user:${mockUserId}:roles`,
        3600
      );
    });

    it('should handle errors when assigning role', async () => {
      (redis.sAdd as jest.Mock).mockRejectedValue(new Error('Redis error'));

      await expect(
        permissionSystem.assignRole(mockTenantId, mockUserId, mockRoleId)
      ).rejects.toThrow('Failed to assign role');
    });
  });

  describe('removeRole', () => {
    it('should remove a role from a user', async () => {
      await permissionSystem.removeRole(mockTenantId, mockUserId, mockRoleId);

      expect(redis.sRem).toHaveBeenCalledWith(
        `permissions:${mockTenantId}:user:${mockUserId}:roles`,
        mockRoleId
      );
    });

    it('should handle errors when removing role', async () => {
      (redis.sRem as jest.Mock).mockRejectedValue(new Error('Redis error'));

      await expect(
        permissionSystem.removeRole(mockTenantId, mockUserId, mockRoleId)
      ).rejects.toThrow('Failed to remove role');
    });
  });

  describe('getUserRoles', () => {
    it('should return user roles from Redis', async () => {
      const mockRoles = ['admin', 'moderator'];
      (redis.sMembers as jest.Mock).mockResolvedValue(mockRoles);

      const roles = await permissionSystem.getUserRoles(mockTenantId, mockUserId);

      expect(roles).toEqual(mockRoles);
      expect(redis.sMembers).toHaveBeenCalledWith(
        `permissions:${mockTenantId}:user:${mockUserId}:roles`
      );
    });

    it('should return empty array on error', async () => {
      (redis.sMembers as jest.Mock).mockRejectedValue(new Error('Redis error'));

      const roles = await permissionSystem.getUserRoles(mockTenantId, mockUserId);

      expect(roles).toEqual([]);
    });
  });

  describe('definePermission', () => {
    it('should define a permission in the database', async () => {
      const permission: PermissionDefinition = {
        resourceType: 'command',
        resourceId: 'test-command',
        action: 'execute',
        roleId: mockRoleId,
      };

      (db.query as jest.Mock).mockResolvedValue([{ id: 'perm-123' }]);

      await permissionSystem.definePermission(mockTenantId, permission);

      expect(db.query).toHaveBeenCalledWith(
        expect.stringContaining('INSERT INTO permissions'),
        [mockTenantId, 'command', 'test-command', 'execute', mockRoleId]
      );
    });

    it('should handle null resource_id', async () => {
      const permission: PermissionDefinition = {
        resourceType: 'module',
        action: 'view',
        roleId: mockRoleId,
      };

      (db.query as jest.Mock).mockResolvedValue([{ id: 'perm-456' }]);

      await permissionSystem.definePermission(mockTenantId, permission);

      expect(db.query).toHaveBeenCalledWith(
        expect.stringContaining('INSERT INTO permissions'),
        [mockTenantId, 'module', null, 'view', mockRoleId]
      );
    });

    it('should handle errors when defining permission', async () => {
      const permission: PermissionDefinition = {
        resourceType: 'command',
        action: 'execute',
        roleId: mockRoleId,
      };

      (db.query as jest.Mock).mockRejectedValue(new Error('Database error'));

      await expect(
        permissionSystem.definePermission(mockTenantId, permission)
      ).rejects.toThrow('Failed to define permission');
    });
  });

  describe('setRoleHierarchy', () => {
    it('should set role hierarchy in Redis', async () => {
      const hierarchy: RoleHierarchy = {
        roles: {
          admin: { name: 'Admin', inheritsFrom: ['moderator'] },
          moderator: { name: 'Moderator', inheritsFrom: ['user'] },
          user: { name: 'User' },
        },
        hierarchy: ['admin', 'moderator', 'user'],
      };

      await permissionSystem.setRoleHierarchy(mockTenantId, hierarchy);

      expect(redis.set).toHaveBeenCalledWith(
        `permissions:${mockTenantId}:hierarchy`,
        JSON.stringify(hierarchy),
        3600
      );
    });

    it('should handle errors when setting hierarchy', async () => {
      const hierarchy: RoleHierarchy = {
        roles: {},
        hierarchy: [],
      };

      (redis.set as jest.Mock).mockRejectedValue(new Error('Redis error'));

      await expect(
        permissionSystem.setRoleHierarchy(mockTenantId, hierarchy)
      ).rejects.toThrow('Failed to set role hierarchy');
    });
  });

  describe('getRolePermissions', () => {
    it('should return permissions for a role', async () => {
      const mockPermissions = [
        {
          id: 'perm-1',
          resource_type: 'command',
          resource_id: 'test',
          action: 'execute',
          role_id: mockRoleId,
        },
        {
          id: 'perm-2',
          resource_type: 'module',
          resource_id: null,
          action: 'view',
          role_id: mockRoleId,
        },
      ];

      (db.query as jest.Mock).mockResolvedValue(mockPermissions);

      const permissions = await permissionSystem.getRolePermissions(mockTenantId, mockRoleId);

      expect(permissions).toEqual([
        {
          id: 'perm-1',
          resourceType: 'command',
          resourceId: 'test',
          action: 'execute',
          roleId: mockRoleId,
        },
        {
          id: 'perm-2',
          resourceType: 'module',
          resourceId: undefined,
          action: 'view',
          roleId: mockRoleId,
        },
      ]);
    });

    it('should return empty array on error', async () => {
      (db.query as jest.Mock).mockRejectedValue(new Error('Database error'));

      const permissions = await permissionSystem.getRolePermissions(mockTenantId, mockRoleId);

      expect(permissions).toEqual([]);
    });
  });

  describe('removePermission', () => {
    it('should remove a permission from the database', async () => {
      const permissionId = 'perm-123';

      (db.query as jest.Mock).mockResolvedValue({ rows: [] });

      await permissionSystem.removePermission(mockTenantId, permissionId);

      expect(db.query).toHaveBeenCalledWith(
        expect.stringContaining('DELETE FROM permissions'),
        [mockTenantId, permissionId]
      );
    });

    it('should handle errors when removing permission', async () => {
      const permissionId = 'perm-123';

      (db.query as jest.Mock).mockRejectedValue(new Error('Database error'));

      await expect(
        permissionSystem.removePermission(mockTenantId, permissionId)
      ).rejects.toThrow('Failed to remove permission');
    });
  });

  describe('hasPermission', () => {
    it('should return true when user has direct permission', async () => {
      const permission: Permission = {
        resource: 'command',
        action: 'execute',
        scope: 'test-command',
      };

      // Mock user has admin role
      (redis.sMembers as jest.Mock).mockResolvedValue(['admin']);

      // Mock no hierarchy
      (redis.get as jest.Mock).mockResolvedValue(null);

      // Mock permission exists
      (db.query as jest.Mock).mockResolvedValue([{ count: '1' }]);

      const hasPermission = await permissionSystem.hasPermission(
        mockTenantId,
        mockUserId,
        permission
      );

      expect(hasPermission).toBe(true);
    });

    it('should return false when user has no roles', async () => {
      const permission: Permission = {
        resource: 'command',
        action: 'execute',
      };

      (redis.sMembers as jest.Mock).mockResolvedValue([]);

      const hasPermission = await permissionSystem.hasPermission(
        mockTenantId,
        mockUserId,
        permission
      );

      expect(hasPermission).toBe(false);
    });

    it('should return false when user has no matching permission', async () => {
      const permission: Permission = {
        resource: 'command',
        action: 'execute',
        scope: 'test-command',
      };

      (redis.sMembers as jest.Mock).mockResolvedValue(['user']);
      (redis.get as jest.Mock).mockResolvedValue(null);

      // Mock no permission found
      (db.query as jest.Mock).mockResolvedValue([{ count: '0' }]);

      const hasPermission = await permissionSystem.hasPermission(
        mockTenantId,
        mockUserId,
        permission
      );

      expect(hasPermission).toBe(false);
    });

    it('should check permission with inherited roles', async () => {
      const permission: Permission = {
        resource: 'module',
        action: 'view',
      };

      // User has moderator role
      (redis.sMembers as jest.Mock).mockResolvedValue(['moderator']);

      // Hierarchy: admin > moderator > user
      const hierarchy: RoleHierarchy = {
        roles: {
          admin: { name: 'Admin', inheritsFrom: ['moderator'] },
          moderator: { name: 'Moderator', inheritsFrom: ['user'] },
          user: { name: 'User' },
        },
        hierarchy: ['admin', 'moderator', 'user'],
      };

      (redis.get as jest.Mock).mockResolvedValue(JSON.stringify(hierarchy));

      // Permission granted to user role (inherited by moderator)
      (db.query as jest.Mock).mockResolvedValue([{ count: '1' }]);

      const hasPermission = await permissionSystem.hasPermission(
        mockTenantId,
        mockUserId,
        permission
      );

      expect(hasPermission).toBe(true);
    });

    it('should return false on database error', async () => {
      const permission: Permission = {
        resource: 'command',
        action: 'execute',
      };

      (redis.sMembers as jest.Mock).mockResolvedValue(['admin']);
      (redis.get as jest.Mock).mockResolvedValue(null);
      (db.query as jest.Mock).mockRejectedValue(new Error('Database error'));

      const hasPermission = await permissionSystem.hasPermission(
        mockTenantId,
        mockUserId,
        permission
      );

      expect(hasPermission).toBe(false);
    });

    it('should check permission without scope', async () => {
      const permission: Permission = {
        resource: 'module',
        action: 'manage',
      };

      (redis.sMembers as jest.Mock).mockResolvedValue(['admin']);
      (redis.get as jest.Mock).mockResolvedValue(null);

      (db.query as jest.Mock).mockResolvedValue([{ count: '1' }]);

      const hasPermission = await permissionSystem.hasPermission(
        mockTenantId,
        mockUserId,
        permission
      );

      expect(hasPermission).toBe(true);

      // Verify query includes resource_id IS NULL check
      expect(db.query).toHaveBeenCalledWith(
        expect.stringContaining('resource_id IS NULL'),
        expect.any(Array)
      );
    });
  });

  describe('permission hierarchy', () => {
    it('should correctly expand roles with multi-level inheritance', async () => {
      const permission: Permission = {
        resource: 'command',
        action: 'execute',
      };

      // User has admin role
      (redis.sMembers as jest.Mock).mockResolvedValue(['admin']);

      // Complex hierarchy: admin > moderator > helper > user
      const hierarchy: RoleHierarchy = {
        roles: {
          admin: { name: 'Admin', inheritsFrom: ['moderator'] },
          moderator: { name: 'Moderator', inheritsFrom: ['helper'] },
          helper: { name: 'Helper', inheritsFrom: ['user'] },
          user: { name: 'User' },
        },
        hierarchy: ['admin', 'moderator', 'helper', 'user'],
      };

      (redis.get as jest.Mock).mockResolvedValue(JSON.stringify(hierarchy));

      // Permission granted to user role
      (db.query as jest.Mock).mockResolvedValue([{ count: '1' }]);

      const hasPermission = await permissionSystem.hasPermission(
        mockTenantId,
        mockUserId,
        permission
      );

      expect(hasPermission).toBe(true);

      // Verify all inherited roles are checked
      const queryCall = (db.query as jest.Mock).mock.calls[0];
      const roles = queryCall[1][1] as string[];
      expect(roles).toContain('admin');
      expect(roles).toContain('moderator');
      expect(roles).toContain('helper');
      expect(roles).toContain('user');
    });
  });
});
