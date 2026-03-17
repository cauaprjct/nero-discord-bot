import fs from 'fs/promises';
import path from 'path';
import crypto from 'crypto';
import logger from '../utils/logger';

interface CacheData {
  timestamp: number;
  licenseKey: string;
  guildId: string | null;
  valid: boolean;
  expiresAt: string | null;
  features: string[];
  checksum: string;
}

/**
 * Sistema de cache local para validações de licença
 * Permite operação offline por até 7 dias
 */
export class LicenseCache {
  private static readonly CACHE_FILE = '.license-cache';
  private static readonly CACHE_SECRET = 'nero-bot-license-v1'; // Usado para checksum
  private static readonly MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000; // 7 dias

  private cachePath: string;

  constructor() {
    this.cachePath = path.join(process.cwd(), LicenseCache.CACHE_FILE);
  }

  /**
   * Salva validação no cache local
   */
  async save(data: Omit<CacheData, 'timestamp' | 'checksum'>): Promise<void> {
    try {
      const cacheData: CacheData = {
        ...data,
        timestamp: Date.now(),
        checksum: this.calculateChecksum(data),
      };

      await fs.writeFile(this.cachePath, JSON.stringify(cacheData, null, 2), 'utf-8');
      logger.debug('License validation cached locally');
    } catch (error) {
      logger.warn('Failed to save license cache', { error });
      // Não lançar erro - cache é opcional
    }
  }

  /**
   * Carrega validação do cache local
   * Retorna null se cache não existe, está corrompido ou expirado
   */
  async load(): Promise<Omit<CacheData, 'checksum'> | null> {
    try {
      const content = await fs.readFile(this.cachePath, 'utf-8');
      const data: CacheData = JSON.parse(content);

      // Verificar checksum (detecta adulteração)
      const expectedChecksum = this.calculateChecksum({
        licenseKey: data.licenseKey,
        guildId: data.guildId,
        valid: data.valid,
        expiresAt: data.expiresAt,
        features: data.features,
      });

      if (data.checksum !== expectedChecksum) {
        logger.warn('License cache checksum mismatch - cache may be tampered');
        await this.clear();
        return null;
      }

      // Verificar idade do cache
      const age = Date.now() - data.timestamp;
      if (age > LicenseCache.MAX_AGE_MS) {
        logger.debug('License cache expired', { ageHours: Math.round(age / 3600000) });
        await this.clear();
        return null;
      }

      logger.debug('License cache loaded', {
        ageHours: Math.round(age / 3600000),
        valid: data.valid,
      });

      return {
        timestamp: data.timestamp,
        licenseKey: data.licenseKey,
        guildId: data.guildId,
        valid: data.valid,
        expiresAt: data.expiresAt,
        features: data.features,
      };
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
        logger.debug('No license cache found');
      } else {
        logger.warn('Failed to load license cache', { error });
      }
      return null;
    }
  }

  /**
   * Limpa o cache local
   */
  async clear(): Promise<void> {
    try {
      await fs.unlink(this.cachePath);
      logger.debug('License cache cleared');
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
        logger.warn('Failed to clear license cache', { error });
      }
    }
  }

  /**
   * Verifica se existe cache válido
   */
  async hasValidCache(): Promise<boolean> {
    const cache = await this.load();
    return cache !== null && cache.valid;
  }

  /**
   * Calcula checksum dos dados para detectar adulteração
   */
  private calculateChecksum(data: Omit<CacheData, 'timestamp' | 'checksum'>): string {
    const payload = JSON.stringify({
      ...data,
      secret: LicenseCache.CACHE_SECRET,
    });
    return crypto.createHash('sha256').update(payload).digest('hex');
  }
}
