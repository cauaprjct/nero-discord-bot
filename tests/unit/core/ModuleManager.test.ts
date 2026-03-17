import { ModuleManager } from '../../../src/core/ModuleManager';
import { IModule, ModuleContext } from '../../../src/core/interfaces/IModule';

jest.mock('../../../src/utils/logger');

describe('ModuleManager', () => {
  let moduleManager: ModuleManager;
  let mockModule: IModule;
  const mockTenantId = 'test-tenant-123';
  const mockContext: ModuleContext = {
    tenantId: mockTenantId,
    botCore: {} as any,
    config: {},
  };

  beforeEach(() => {
    moduleManager = new ModuleManager();
    mockModule = {
      id: 'test-module',
      name: 'Test Module',
      version: '1.0.0',
      onLoad: jest.fn().mockResolvedValue(undefined),
      onUnload: jest.fn().mockResolvedValue(undefined),
      isHealthy: jest.fn().mockReturnValue(true),
    };
  });

  describe('registerModule', () => {
    it('should register a new module', () => {
      moduleManager.registerModule(mockModule);

      const registered = moduleManager.getModule('test-module');
      expect(registered).toBe(mockModule);
    });

    it('should not register duplicate modules', () => {
      moduleManager.registerModule(mockModule);
      moduleManager.registerModule(mockModule);

      const modules = moduleManager.getRegisteredModules();
      expect(modules).toHaveLength(1);
    });
  });

  describe('unregisterModule', () => {
    it('should unregister a module with no active tenants', () => {
      moduleManager.registerModule(mockModule);
      moduleManager.unregisterModule('test-module');

      const registered = moduleManager.getModule('test-module');
      expect(registered).toBeUndefined();
    });

    it('should not unregister module with active tenants', async () => {
      moduleManager.registerModule(mockModule);
      await moduleManager.loadModuleForTenant('test-module', mockContext);

      expect(() => moduleManager.unregisterModule('test-module')).toThrow(
        'Module test-module is still loaded for 1 tenants'
      );
    });

    it('should handle unregistering non-existent module', () => {
      expect(() => moduleManager.unregisterModule('non-existent')).not.toThrow();
    });
  });

  describe('loadModuleForTenant', () => {
    beforeEach(() => {
      moduleManager.registerModule(mockModule);
    });

    it('should load module for tenant', async () => {
      await moduleManager.loadModuleForTenant('test-module', mockContext);

      expect(mockModule.onLoad).toHaveBeenCalledWith(mockContext);
      expect(moduleManager.isModuleLoaded('test-module', mockTenantId)).toBe(true);
    });

    it('should not load module twice for same tenant', async () => {
      await moduleManager.loadModuleForTenant('test-module', mockContext);
      await moduleManager.loadModuleForTenant('test-module', mockContext);

      expect(mockModule.onLoad).toHaveBeenCalledTimes(1);
    });

    it('should throw error for unregistered module', async () => {
      await expect(
        moduleManager.loadModuleForTenant('non-existent', mockContext)
      ).rejects.toThrow('Module not registered: non-existent');
    });

    it('should handle module load failure', async () => {
      const failingModule: IModule = {
        ...mockModule,
        id: 'failing-module',
        onLoad: jest.fn().mockRejectedValue(new Error('Load failed')),
      };
      moduleManager.registerModule(failingModule);

      await expect(
        moduleManager.loadModuleForTenant('failing-module', mockContext)
      ).rejects.toThrow('Module failing-module failed to load');

      expect(moduleManager.isModuleLoaded('failing-module', mockTenantId)).toBe(false);
    });

    it('should timeout if module load takes too long', async () => {
      const slowModule: IModule = {
        ...mockModule,
        id: 'slow-module',
        onLoad: jest.fn().mockImplementation(
          () => new Promise((resolve) => setTimeout(resolve, 35000))
        ),
      };
      moduleManager.registerModule(slowModule);

      await expect(
        moduleManager.loadModuleForTenant('slow-module', mockContext)
      ).rejects.toThrow('timeout');
    }, 35000);
  });

  describe('unloadModuleForTenant', () => {
    beforeEach(async () => {
      moduleManager.registerModule(mockModule);
      await moduleManager.loadModuleForTenant('test-module', mockContext);
    });

    it('should unload module for tenant', async () => {
      await moduleManager.unloadModuleForTenant('test-module', mockContext);

      expect(mockModule.onUnload).toHaveBeenCalledWith(mockContext);
      expect(moduleManager.isModuleLoaded('test-module', mockTenantId)).toBe(false);
    });

    it('should handle unloading non-loaded module', async () => {
      await moduleManager.unloadModuleForTenant('test-module', mockContext);
      await moduleManager.unloadModuleForTenant('test-module', mockContext);

      expect(mockModule.onUnload).toHaveBeenCalledTimes(1);
    });

    it('should handle module unload failure gracefully', async () => {
      (mockModule.onUnload as jest.Mock).mockRejectedValue(new Error('Unload failed'));

      await expect(
        moduleManager.unloadModuleForTenant('test-module', mockContext)
      ).resolves.not.toThrow();

      expect(moduleManager.isModuleLoaded('test-module', mockTenantId)).toBe(false);
    });
  });

  describe('isModuleLoaded', () => {
    beforeEach(() => {
      moduleManager.registerModule(mockModule);
    });

    it('should return false for unloaded module', () => {
      expect(moduleManager.isModuleLoaded('test-module', mockTenantId)).toBe(false);
    });

    it('should return true for loaded module', async () => {
      await moduleManager.loadModuleForTenant('test-module', mockContext);
      expect(moduleManager.isModuleLoaded('test-module', mockTenantId)).toBe(true);
    });

    it('should return false for non-existent module', () => {
      expect(moduleManager.isModuleLoaded('non-existent', mockTenantId)).toBe(false);
    });
  });

  describe('getLoadedModules', () => {
    it('should return empty array when no modules loaded', () => {
      const loaded = moduleManager.getLoadedModules(mockTenantId);
      expect(loaded).toEqual([]);
    });

    it('should return loaded modules for tenant', async () => {
      const module2: IModule = {
        ...mockModule,
        id: 'test-module-2',
        name: 'Test Module 2',
      };

      moduleManager.registerModule(mockModule);
      moduleManager.registerModule(module2);

      await moduleManager.loadModuleForTenant('test-module', mockContext);
      await moduleManager.loadModuleForTenant('test-module-2', mockContext);

      const loaded = moduleManager.getLoadedModules(mockTenantId);
      expect(loaded).toEqual(['test-module', 'test-module-2']);
    });
  });

  describe('isModuleHealthy', () => {
    beforeEach(async () => {
      moduleManager.registerModule(mockModule);
      await moduleManager.loadModuleForTenant('test-module', mockContext);
    });

    it('should return true for healthy module', () => {
      expect(moduleManager.isModuleHealthy('test-module', mockTenantId)).toBe(true);
    });

    it('should return false for unhealthy module', () => {
      (mockModule.isHealthy as jest.Mock).mockReturnValue(false);
      expect(moduleManager.isModuleHealthy('test-module', mockTenantId)).toBe(false);
    });

    it('should return false for non-loaded module', () => {
      expect(moduleManager.isModuleHealthy('test-module', 'other-tenant')).toBe(false);
    });

    it('should handle health check errors', () => {
      (mockModule.isHealthy as jest.Mock).mockImplementation(() => {
        throw new Error('Health check failed');
      });

      expect(moduleManager.isModuleHealthy('test-module', mockTenantId)).toBe(false);
    });
  });

  describe('getStatistics', () => {
    it('should return statistics for all modules', async () => {
      const module2: IModule = {
        ...mockModule,
        id: 'test-module-2',
        name: 'Test Module 2',
      };

      moduleManager.registerModule(mockModule);
      moduleManager.registerModule(module2);

      await moduleManager.loadModuleForTenant('test-module', mockContext);

      const stats = moduleManager.getStatistics();

      expect(stats.totalModules).toBe(2);
      expect(stats.moduleStats).toHaveLength(2);
      expect(stats.moduleStats[0]).toMatchObject({
        moduleId: 'test-module',
        name: 'Test Module',
        version: '1.0.0',
        loadedTenants: 1,
      });
      expect(stats.moduleStats[1]).toMatchObject({
        moduleId: 'test-module-2',
        name: 'Test Module 2',
        loadedTenants: 0,
      });
    });
  });
});
