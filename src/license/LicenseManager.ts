import logger from '../utils/logger';
import { LicenseValidator, LicenseInfo } from './LicenseValidator';
import { LicenseCache } from './LicenseCache';

export enum LicenseStatus {
  UNINITIALIZED = 'uninitialized',
  VALIDATING = 'validating',
  VALID = 'valid',
  INVALID = 'invalid',
  EXPIRED = 'expired',
  OFFLINE_MODE = 'offline_mode',
}

export interface LicenseStatusInfo {
  status: LicenseStatus;
  licenseKey: string;
  guildId: string | null;
  expiresAt: string | null;
  features: string[];
  lastValidated: Date | null;
  offlineMode: boolean;
}

/**
 * Gerenciador principal do sistema de licenciamento
 * Orquestra validação, cache e estado da licença
 */
export class LicenseManager {
  private validator: LicenseValidator;
  private cache: LicenseCache;
  private status: LicenseStatus = LicenseStatus.UNINITIALIZED;
  private licenseKey: string = '';
  private guildId: string | null = null;
  private expiresAt: string | null = null;
  private features: string[] = [];
  private lastValidated: Date | null = null;
  private offlineMode: boolean = false;

  constructor(apiUrl: string) {
    this.validator = new LicenseValidator(apiUrl);
    this.cache = new LicenseCache();
  }

  /**
   * Inicializa o gerenciador e faz validação pre-flight
   * Deve ser chamado antes de conectar ao Discord
   */
  async initialize(licenseKey: string): Promise<void> {
    logger.info('Initializing license manager');

    // Validar formato da chave
    if (!LicenseValidator.isValidFormat(licenseKey)) {
      throw new Error(
        'Invalid license key format. Expected format: XXXX-XXXX-XXXX-XXXX\n' +
          'Please check your LICENSE_KEY in .env file.'
      );
    }

    this.licenseKey = licenseKey;
    this.status = LicenseStatus.VALIDATING;

    // Tentar carregar cache primeiro
    const cachedData = await this.cache.load();
    if (cachedData && cachedData.licenseKey === licenseKey) {
      logger.info('Found valid license cache', {
        valid: cachedData.valid,
        ageHours: Math.round((Date.now() - cachedData.timestamp) / 3600000),
      });

      if (cachedData.valid) {
        this.status = LicenseStatus.OFFLINE_MODE;
        this.guildId = cachedData.guildId;
        this.expiresAt = cachedData.expiresAt;
        this.features = cachedData.features;
        this.offlineMode = true;
        logger.warn('Running in OFFLINE MODE - license validation will be attempted on next startup');
        return;
      }
    }

    // Fazer validação pre-flight (sem guild_id)
    try {
      const result = await this.validator.validate(licenseKey, null);

      if (!result.valid) {
        this.status = LicenseStatus.INVALID;
        throw new Error(
          `License validation failed: ${result.reason || 'Unknown error'}\n` +
            'Please contact support or check your license key.'
        );
      }

      // Validação pre-flight OK
      this.status = LicenseStatus.VALID;
      this.expiresAt = result.expiresAt || null;
      this.features = result.features || ['basic'];
      this.lastValidated = new Date();

      logger.info('License pre-flight validation successful', {
        expiresAt: this.expiresAt,
        features: this.features,
      });
    } catch (error) {
      // Se temos cache válido, permitir continuar em modo offline
      if (cachedData && cachedData.valid) {
        logger.warn('License validation failed but valid cache exists - continuing in offline mode', {
          error: (error as Error).message,
        });
        this.status = LicenseStatus.OFFLINE_MODE;
        this.guildId = cachedData.guildId;
        this.expiresAt = cachedData.expiresAt;
        this.features = cachedData.features;
        this.offlineMode = true;
        return;
      }

      // Sem cache válido - falhar
      this.status = LicenseStatus.INVALID;
      throw error;
    }
  }

  /**
   * Valida licença para um servidor Discord específico
   * Deve ser chamado após ClientReady
   */
  async validateForGuild(guildId: string): Promise<LicenseInfo> {
    logger.info('Validating license for guild', { guildId });

    if (this.status === LicenseStatus.UNINITIALIZED) {
      throw new Error('License manager not initialized. Call initialize() first.');
    }

    // Se já estamos em modo offline com cache válido, aceitar
    if (this.status === LicenseStatus.OFFLINE_MODE && this.guildId === guildId) {
      logger.info('License validated from cache (offline mode)', { guildId });
      return {
        valid: true,
        expiresAt: this.expiresAt,
        features: this.features,
      };
    }

    this.status = LicenseStatus.VALIDATING;

    try {
      const result = await this.validator.validate(this.licenseKey, guildId);

      if (!result.valid) {
        this.status = LicenseStatus.INVALID;
        
        // Limpar cache se validação falhar
        await this.cache.clear();

        throw new Error(
          `License validation failed for guild ${guildId}: ${result.reason || 'Unknown error'}\n` +
            'This license may be bound to a different Discord server.\n' +
            'Please contact support if you believe this is an error.'
        );
      }

      // Validação bem-sucedida
      this.status = LicenseStatus.VALID;
      this.guildId = guildId;
      this.expiresAt = result.expiresAt || null;
      this.features = result.features || ['basic'];
      this.lastValidated = new Date();
      this.offlineMode = false;

      // Salvar no cache
      await this.cache.save({
        licenseKey: this.licenseKey,
        guildId,
        valid: true,
        expiresAt: this.expiresAt,
        features: this.features,
      });

      logger.info('License validated and cached successfully', {
        guildId,
        expiresAt: this.expiresAt,
        features: this.features,
      });

      return result;
    } catch (error) {
      // Tentar usar cache como fallback
      const cachedData = await this.cache.load();
      if (cachedData && cachedData.valid && cachedData.guildId === guildId) {
        logger.warn('License validation failed but valid cache exists - continuing in offline mode', {
          error: (error as Error).message,
        });
        this.status = LicenseStatus.OFFLINE_MODE;
        this.offlineMode = true;
        return {
          valid: true,
          expiresAt: cachedData.expiresAt,
          features: cachedData.features,
        };
      }

      // Sem cache válido - falhar
      this.status = LicenseStatus.INVALID;
      throw error;
    }
  }

  /**
   * Retorna informações sobre o status atual da licença
   */
  getStatusInfo(): LicenseStatusInfo {
    return {
      status: this.status,
      licenseKey: this.maskLicenseKey(this.licenseKey),
      guildId: this.guildId,
      expiresAt: this.expiresAt,
      features: this.features,
      lastValidated: this.lastValidated,
      offlineMode: this.offlineMode,
    };
  }

  /**
   * Verifica se a licença está válida
   */
  isValid(): boolean {
    return this.status === LicenseStatus.VALID || this.status === LicenseStatus.OFFLINE_MODE;
  }

  /**
   * Verifica se está em modo offline
   */
  isOfflineMode(): boolean {
    return this.offlineMode;
  }

  /**
   * Limpa cache e força revalidação
   */
  async clearCache(): Promise<void> {
    await this.cache.clear();
    this.offlineMode = false;
    logger.info('License cache cleared');
  }

  /**
   * Mascara chave de licença para exibição
   */
  private maskLicenseKey(key: string): string {
    if (!key || key.length <= 4) return '****-****-****-****';
    return '****-****-****-' + key.slice(-4);
  }
}
