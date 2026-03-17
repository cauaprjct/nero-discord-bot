import {
  IPermissionSystem,
  Permission,
  PermissionContext,
  PermissionDefinition,
  RoleHierarchy,
} from './interfaces/IPermissionSystem';
import logger from '../utils/logger';
import db from '../database/client';
import cache from '../database/redis';
import { ICacheClient } from '../database/interfaces';

/**
 * Permission System Implementation
 *
 * Provides granular access control with role-based hierarchy,
 * supporting permissions at command, module, and channel levels.
 */
export class PermissionSystem implements IPermissionSystem {
  private cacheClient: ICacheClient;
  private roleHierarchyCache: Map<string, RoleHierarchy> = new Map();
  private userRolesCache: Map<string, Set<string>> = new Map();

  constructor() {
    this.cacheClient = cache;
  }

  /**
   * Check if a user has permission for a specific action
   */
  async hasPermission(
    tenantId: string,
    userId: string,
    permission: Permission,
    context?: PermissionContext
  ): Promise<boolean> {
    try {
      // Get user roles (with hierarchy expansion)
      const userRoles = await this.getUserRolesWithHierarchy(tenantId, userId);

      if (userRoles.length === 0) {
        logger.debug('User has no roles', { tenantId, userId });
        return false;
      }

      // Check if any of the user's roles has the required permission
      const hasPermission = await this.checkRolesPermission(
        tenantId,
        userRoles,
        permission,
        context
      );

      logger.debug('Permission check result', {
        tenantId,
        userId,
        permission,
        hasPermission,
        roles: userRoles,
      });

      return hasPermission;
    } catch (error) {
      logger.error('Error checking permission', {
        tenantId,
        userId,
        permission,
        error: error instanceof Error ? error.message : String(error),
      });
      return false;
    }
  }

  /**
   * Assign a role to a user
   */
  async assignRole(tenantId: string, userId: string, roleId: string): Promise<void> {
    try {
      // Store in Redis for fast access
      const cacheKey = this.getUserRolesCacheKey(tenantId, userId);
      await this.cacheClient.sAdd(cacheKey, roleId);
      await this.cacheClient.expire(cacheKey, 3600); // 1 hour TTL

      // Clear user roles cache
      this.userRolesCache.delete(`${tenantId}:${userId}`);

      logger.info('Role assigned to user', { tenantId, userId, roleId });
    } catch (error) {
      logger.error('Error assigning role', {
        tenantId,
        userId,
        roleId,
        error: error instanceof Error ? error.message : String(error),
      });
      throw new Error(
        `Failed to assign role: ${error instanceof Error ? error.message : String(error)}`
      );
    }
  }

  /**
   * Remove a role from a user
   */
  async removeRole(tenantId: string, userId: string, roleId: string): Promise<void> {
    try {
      // Remove from Redis
      const cacheKey = this.getUserRolesCacheKey(tenantId, userId);
      await this.cacheClient.sRem(cacheKey, roleId);

      // Clear user roles cache
      this.userRolesCache.delete(`${tenantId}:${userId}`);

      logger.info('Role removed from user', { tenantId, userId, roleId });
    } catch (error) {
      logger.error('Error removing role', {
        tenantId,
        userId,
        roleId,
        error: error instanceof Error ? error.message : String(error),
      });
      throw new Error(
        `Failed to remove role: ${error instanceof Error ? error.message : String(error)}`
      );
    }
  }

  /**
   * Define a permission for a role
   */
  async definePermission(tenantId: string, permission: PermissionDefinition): Promise<void> {
    try {
      const query = `
        INSERT INTO permissions (tenant_id, resource_type, resource_id, action, role_id)
        VALUES ($1, $2, $3, $4, $5)
        RETURNING id
      `;

      const values = [
        tenantId,
        permission.resourceType,
        permission.resourceId || null,
        permission.action,
        permission.roleId,
      ];

      const result = await db.query<{ id: string }>(query, values);

      logger.info('Permission defined', {
        tenantId,
        permissionId: result[0].id,
        permission,
      });
    } catch (error) {
      logger.error('Error defining permission', {
        tenantId,
        permission,
        error: error instanceof Error ? error.message : String(error),
      });
      throw new Error(
        `Failed to define permission: ${error instanceof Error ? error.message : String(error)}`
      );
    }
  }

  /**
   * Set role hierarchy for permission inheritance
   */
  async setRoleHierarchy(tenantId: string, hierarchy: RoleHierarchy): Promise<void> {
    try {
      // Store in Redis
      const cacheKey = this.getRoleHierarchyCacheKey(tenantId);
      await cache.set(cacheKey, JSON.stringify(hierarchy), 3600);

      // Update local cache
      this.roleHierarchyCache.set(tenantId, hierarchy);

      logger.info('Role hierarchy set', { tenantId, hierarchy });
    } catch (error) {
      logger.error('Error setting role hierarchy', {
        tenantId,
        hierarchy,
        error: error instanceof Error ? error.message : String(error),
      });
      throw new Error(
        `Failed to set role hierarchy: ${error instanceof Error ? error.message : String(error)}`
      );
    }
  }

  /**
   * Get all roles assigned to a user
   */
  async getUserRoles(tenantId: string, userId: string): Promise<string[]> {
    try {
      const cacheKey = this.getUserRolesCacheKey(tenantId, userId);
      const roles = await this.cacheClient.sMembers(cacheKey);

      return roles;
    } catch (error) {
      logger.error('Error getting user roles', {
        tenantId,
        userId,
        error: error instanceof Error ? error.message : String(error),
      });
      return [];
    }
  }

  /**
   * Get all permissions for a role
   */
  async getRolePermissions(tenantId: string, roleId: string): Promise<PermissionDefinition[]> {
    try {
      const query = `
        SELECT id, resource_type, resource_id, action, role_id
        FROM permissions
        WHERE tenant_id = $1 AND role_id = $2
      `;

      const result = await db.query<{
        id: string;
        resource_type: string;
        resource_id: string | null;
        action: string;
        role_id: string;
      }>(query, [tenantId, roleId]);

      return result.map((row) => ({
        id: row.id,
        resourceType: row.resource_type,
        resourceId: row.resource_id || undefined,
        action: row.action,
        roleId: row.role_id,
      }));
    } catch (error) {
      logger.error('Error getting role permissions', {
        tenantId,
        roleId,
        error: error instanceof Error ? error.message : String(error),
      });
      return [];
    }
  }

  /**
   * Remove a permission definition
   */
  async removePermission(tenantId: string, permissionId: string): Promise<void> {
    try {
      const query = `
        DELETE FROM permissions
        WHERE tenant_id = $1 AND id = $2
      `;

      await db.query(query, [tenantId, permissionId]);

      logger.info('Permission removed', { tenantId, permissionId });
    } catch (error) {
      logger.error('Error removing permission', {
        tenantId,
        permissionId,
        error: error instanceof Error ? error.message : String(error),
      });
      throw new Error(
        `Failed to remove permission: ${error instanceof Error ? error.message : String(error)}`
      );
    }
  }

  /**
   * Get user roles with hierarchy expansion
   */
  private async getUserRolesWithHierarchy(tenantId: string, userId: string): Promise<string[]> {
    // Check local cache first
    const cacheKey = `${tenantId}:${userId}`;
    if (this.userRolesCache.has(cacheKey)) {
      return Array.from(this.userRolesCache.get(cacheKey)!);
    }

    // Get direct roles
    const directRoles = await this.getUserRoles(tenantId, userId);

    // Get hierarchy
    const hierarchy = await this.getRoleHierarchy(tenantId);

    // Expand roles with inherited roles
    const expandedRoles = new Set<string>(directRoles);

    for (const role of directRoles) {
      const inheritedRoles = this.getInheritedRoles(role, hierarchy);
      inheritedRoles.forEach((r) => expandedRoles.add(r));
    }

    // Cache the result
    this.userRolesCache.set(cacheKey, expandedRoles);

    return Array.from(expandedRoles);
  }

  /**
   * Get role hierarchy from cache or Redis
   */
  private async getRoleHierarchy(tenantId: string): Promise<RoleHierarchy> {
    // Check local cache
    if (this.roleHierarchyCache.has(tenantId)) {
      return this.roleHierarchyCache.get(tenantId)!;
    }

    // Get from Redis
    const cacheKey = this.getRoleHierarchyCacheKey(tenantId);
    const hierarchyJson = await cache.get(cacheKey);

    if (hierarchyJson) {
      const hierarchy = JSON.parse(hierarchyJson) as RoleHierarchy;
      this.roleHierarchyCache.set(tenantId, hierarchy);
      return hierarchy;
    }

    // Return empty hierarchy if not found
    return { roles: {}, hierarchy: [] };
  }

  /**
   * Get inherited roles based on hierarchy
   */
  private getInheritedRoles(roleId: string, hierarchy: RoleHierarchy): string[] {
    const inherited: string[] = [];
    const roleConfig = hierarchy.roles[roleId];

    if (!roleConfig || !roleConfig.inheritsFrom) {
      return inherited;
    }

    for (const parentRole of roleConfig.inheritsFrom) {
      inherited.push(parentRole);
      // Recursively get inherited roles
      const parentInherited = this.getInheritedRoles(parentRole, hierarchy);
      inherited.push(...parentInherited);
    }

    return inherited;
  }

  /**
   * Check if any of the user's roles has the required permission
   */
  private async checkRolesPermission(
    tenantId: string,
    roles: string[],
    permission: Permission,
    _context?: PermissionContext
  ): Promise<boolean> {
    try {
      // Build query to check permissions
      let query = `
        SELECT COUNT(*) as count
        FROM permissions
        WHERE tenant_id = $1
          AND role_id = ANY($2)
          AND resource_type = $3
          AND action = $4
      `;

      const values: any[] = [tenantId, roles, permission.resource, permission.action];

      // Add scope filter if provided
      if (permission.scope) {
        query += ` AND (resource_id = $5 OR resource_id IS NULL)`;
        values.push(permission.scope);
      } else {
        query += ` AND resource_id IS NULL`;
      }

      const result = await db.query<{ count: string }>(query, values);
      const count = parseInt(result[0].count, 10);

      return count > 0;
    } catch (error) {
      logger.error('Error checking roles permission', {
        tenantId,
        roles,
        permission,
        error: error instanceof Error ? error.message : String(error),
      });
      return false;
    }
  }

  /**
   * Get Redis cache key for user roles
   */
  private getUserRolesCacheKey(tenantId: string, userId: string): string {
    return `permissions:${tenantId}:user:${userId}:roles`;
  }

  /**
   * Get Redis cache key for role hierarchy
   */
  private getRoleHierarchyCacheKey(tenantId: string): string {
    return `permissions:${tenantId}:hierarchy`;
  }
}
