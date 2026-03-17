import crypto from 'crypto';
import os from 'os';
import logger from '../utils/logger';

export interface LicenseInfo {
  valid: boolean;
  reason?: string;
  expiresAt?: string | null;
  maxGuilds?: number;
  features?: string[];
}

/**
 * Validador de licenças com retry logic e timeout
 * Comunica com API remota para validar chaves de licença
 */
export class LicenseValidator {
  private static readonly MAX_RETRIES = 3;
  private static readonly RETRY_DELAY_MS = 1000;
  private static readonly TIMEOUT_MS = 10000;
  private static readonly BOT_VERSION = '1.0.0';

  private apiUrl: string;

  constructor(apiUrl: string) {
    this.apiUrl = apiUrl;
  }

  /**
   * Valida licença com o servidor remoto
   * Inclui retry automático e timeout
   */
  async validate(licenseKey: string, guildId: string | null = null): Promise<LicenseInfo> {
    const maskedKey = this.maskLicenseKey(licenseKey);
    logger.debug('Validating license', { key: maskedKey, guildId });

    let lastError: Error | null = null;

    for (let attempt = 1; attempt <= LicenseValidator.MAX_RETRIES; attempt++) {
      try {
        const result = await this.attemptValidation(licenseKey, guildId);
        
        logger.info('License validation successful', {
          key: maskedKey,
          valid: result.valid,
          attempt,
        });

        return result;
      } catch (error) {
        lastError = error as Error;
        logger.warn(`License validation attempt ${attempt} failed`, {
          key: maskedKey,
          error: lastError.message,
        });

        // Retry com backoff exponencial
        if (attempt < LicenseValidator.MAX_RETRIES) {
          const delay = LicenseValidator.RETRY_DELAY_MS * Math.pow(2, attempt - 1);
          await this.sleep(delay);
        }
      }
    }

    // Todas as tentativas falharam
    logger.error('License validation failed after all retries', {
      key: maskedKey,
      error: lastError?.message,
    });

    return {
      valid: false,
      reason: 'Failed to validate license - API unreachable',
    };
  }

  /**
   * Tenta validar licença uma vez
   */
  private async attemptValidation(licenseKey: string, guildId: string | null): Promise<LicenseInfo> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), LicenseValidator.TIMEOUT_MS);

    try {
      const hardwareId = this.getHardwareId();
      
      const response = await fetch(this.apiUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'User-Agent': `NeroBot/${LicenseValidator.BOT_VERSION}`,
        },
        body: JSON.stringify({
          license: licenseKey,
          guild_id: guildId,
          hardware_id: hardwareId,
          bot_version: LicenseValidator.BOT_VERSION,
        }),
        signal: controller.signal as any,
      });

      clearTimeout(timeout);

      if (!response.ok) {
        throw new Error(`License API returned ${response.status}: ${response.statusText}`);
      }

      const data = (await response.json()) as LicenseInfo;

      // Validar resposta
      if (typeof data.valid !== 'boolean') {
        throw new Error('Invalid API response format');
      }

      return data;
    } catch (error) {
      clearTimeout(timeout);
      
      if ((error as Error).name === 'AbortError') {
        throw new Error('License validation timeout');
      }
      
      throw error;
    }
  }

  /**
   * Gera ID único da máquina baseado em hardware
   * Usado para binding de licença
   */
  private getHardwareId(): string {
    try {
      const cpus = os.cpus().map((cpu) => cpu.model).join('');
      const hostname = os.hostname();
      const platform = os.platform();
      const arch = os.arch();

      const combined = `${cpus}${hostname}${platform}${arch}`;
      return crypto.createHash('sha256').update(combined).digest('hex');
    } catch {
      // Fallback se não conseguir pegar info de hardware
      return crypto.createHash('sha256').update(os.hostname()).digest('hex');
    }
  }

  /**
   * Mascara chave de licença para logs (mostra apenas últimos 4 chars)
   */
  private maskLicenseKey(key: string): string {
    if (key.length <= 4) return '****';
    return '****-****-****-' + key.slice(-4);
  }

  /**
   * Sleep helper para retry backoff
   */
  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  /**
   * Valida formato da chave de licença
   */
  static isValidFormat(licenseKey: string): boolean {
    // Formato esperado: XXXX-XXXX-XXXX-XXXX (16 caracteres alfanuméricos)
    const pattern = /^[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/;
    return pattern.test(licenseKey);
  }
}
