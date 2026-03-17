/**
 * Sistema de Licenciamento do Nero Bot
 * 
 * Gerencia validação de licenças com:
 * - Validação online via API
 * - Cache local para modo offline (7 dias)
 * - Binding por servidor Discord
 * - Retry automático e timeout
 * - Proteção contra adulteração
 */

export { LicenseManager, LicenseStatus } from './LicenseManager';
export { LicenseValidator, LicenseInfo } from './LicenseValidator';
export { LicenseCache } from './LicenseCache';
export type { LicenseStatusInfo } from './LicenseManager';
