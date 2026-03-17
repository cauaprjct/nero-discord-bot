/**
 * Permission System Interface
 *
 * Provides granular access control for commands, modules, and channels
 * with role-based hierarchy support.
 */

export interface IPermissionSystem {
  /**
   * Check if a user has permission for a specific action
   *
   * @param tenantId - Tenant identifier
   * @param userId - User identifier
   * @param permission - Permission to check
   * @param context - Optional context for permission check
   * @returns Promise resolving to true if user has permission
   */
  hasPermission(
    tenantId: string,
    userId: string,
    permission: Permission,
    context?: PermissionContext
  ): Promise<boolean>;

  /**
   * Assign a role to a user
   *
   * @param tenantId - Tenant identifier
   * @param userId - User identifier
   * @param roleId - Role identifier to assign
   */
  assignRole(tenantId: string, userId: string, roleId: string): Promise<void>;

  /**
   * Remove a role from a user
   *
   * @param tenantId - Tenant identifier
   * @param userId - User identifier
   * @param roleId - Role identifier to remove
   */
  removeRole(tenantId: string, userId: string, roleId: string): Promise<void>;

  /**
   * Define a permission for a role
   *
   * @param tenantId - Tenant identifier
   * @param permission - Permission definition to create
   */
  definePermission(tenantId: string, permission: PermissionDefinition): Promise<void>;

  /**
   * Set role hierarchy for permission inheritance
   *
   * @param tenantId - Tenant identifier
   * @param hierarchy - Role hierarchy configuration
   */
  setRoleHierarchy(tenantId: string, hierarchy: RoleHierarchy): Promise<void>;

  /**
   * Get all roles assigned to a user
   *
   * @param tenantId - Tenant identifier
   * @param userId - User identifier
   * @returns Promise resolving to array of role IDs
   */
  getUserRoles(tenantId: string, userId: string): Promise<string[]>;

  /**
   * Get all permissions for a role
   *
   * @param tenantId - Tenant identifier
   * @param roleId - Role identifier
   * @returns Promise resolving to array of permissions
   */
  getRolePermissions(tenantId: string, roleId: string): Promise<PermissionDefinition[]>;

  /**
   * Remove a permission definition
   *
   * @param tenantId - Tenant identifier
   * @param permissionId - Permission identifier to remove
   */
  removePermission(tenantId: string, permissionId: string): Promise<void>;
}

/**
 * Permission definition
 */
export interface Permission {
  resource: string; // command, module, channel
  action: string; // execute, view, manage
  scope?: string; // specific resource ID
}

/**
 * Permission context for contextual checks
 */
export interface PermissionContext {
  channelId?: string;
  guildId?: string;
  commandName?: string;
  moduleId?: string;
}

/**
 * Permission definition with role assignment
 */
export interface PermissionDefinition {
  id?: string;
  resourceType: string;
  resourceId?: string;
  action: string;
  roleId: string;
}

/**
 * Role hierarchy configuration
 */
export interface RoleHierarchy {
  roles: Record<string, RoleConfig>;
  hierarchy: string[]; // Ordered from highest to lowest priority
}

/**
 * Role configuration
 */
export interface RoleConfig {
  name: string;
  inheritsFrom?: string[];
}

/**
 * Permission check result with explanation
 */
export interface PermissionCheckResult {
  allowed: boolean;
  reason?: string;
  matchedRole?: string;
}
