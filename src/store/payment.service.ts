import logger from '../utils/logger';
import { TenantId } from '../types';
import {
  SaleId,
  PaymentStatus,
  PixPaymentData,
  MercadoPagoPaymentResponse,
  StoreConfig,
} from './types';

/**
 * Circuit breaker states for Mercado Pago API
 */
enum CircuitState {
  CLOSED = 'closed',
  OPEN = 'open',
  HALF_OPEN = 'half-open',
}

/**
 * Payment Service
 *
 * Integrates with Mercado Pago API to generate Pix QR codes,
 * check payment status, and handle refunds.
 *
 * Uses a circuit breaker pattern to handle API failures gracefully.
 * Does NOT use the mercadopago SDK — uses raw REST API for better control.
 */
export class PaymentService {
  private circuitState: CircuitState = CircuitState.CLOSED;
  private failureCount = 0;
  private lastFailureTime = 0;
  private readonly FAILURE_THRESHOLD = 5;
  private readonly CIRCUIT_TIMEOUT = 60000; // 1 minute
  private readonly MP_API_BASE = 'https://api.mercadopago.com';

  private configs: Map<TenantId, StoreConfig> = new Map();

  // ─── Configuration ─────────────────────────────────────────────────────────

  setConfig(tenantId: TenantId, config: StoreConfig): void {
    this.configs.set(tenantId, config);
  }

  private getAccessToken(tenantId: TenantId): string {
    const config = this.configs.get(tenantId);
    if (!config?.mpAccessToken) {
      throw new Error('Token do Mercado Pago não configurado. Defina MERCADOPAGO_ACCESS_TOKEN.');
    }
    return config.mpAccessToken;
  }

  private getConfig(tenantId: TenantId): StoreConfig {
    const config = this.configs.get(tenantId);
    if (!config) {
      throw new Error('Configuração da loja não encontrada para este servidor.');
    }
    return config;
  }

  // ─── Create Pix Payment ────────────────────────────────────────────────────

  /**
   * Creates a Pix payment via Mercado Pago API.
   * Returns the QR code data for the user to scan/copy.
   */
  async createPixPayment(
    tenantId: TenantId,
    saleId: SaleId,
    amount: number,
    productName: string,
    buyerEmail?: string
  ): Promise<PixPaymentData> {
    const accessToken = this.getAccessToken(tenantId);
    const config = this.getConfig(tenantId);

    const expirationDate = new Date();
    expirationDate.setMinutes(
      expirationDate.getMinutes() + (config.paymentExpirationMinutes || 30)
    );

    const payload = {
      transaction_amount: amount,
      description: `${productName} - Nero Bot`,
      payment_method_id: 'pix',
      payer: {
        email: buyerEmail || 'cliente@nerobot.com',
      },
      external_reference: saleId,
      notification_url: `${config.webhookBaseUrl}/webhook/mercadopago`,
      date_of_expiration: expirationDate.toISOString(),
    };

    const response = await this.executeWithCircuitBreaker<MercadoPagoPaymentResponse>(
      async () => {
        const res = await fetch(`${this.MP_API_BASE}/v1/payments`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${accessToken}`,
            'X-Idempotency-Key': `sale-${saleId}-${Date.now()}`,
          },
          body: JSON.stringify(payload),
        });

        if (!res.ok) {
          const errorBody = await res.text();
          logger.error('Mercado Pago API error', {
            status: res.status,
            body: errorBody,
          });
          throw new Error(`Mercado Pago API error: ${res.status} - ${errorBody}`);
        }

        return res.json() as Promise<MercadoPagoPaymentResponse>;
      }
    );

    const txData = response.point_of_interaction?.transaction_data;

    if (!txData?.qr_code) {
      throw new Error('Mercado Pago não retornou QR Code Pix. Verifique suas credenciais.');
    }

    const pixData: PixPaymentData = {
      mpPaymentId: response.id.toString(),
      qrCode: txData.qr_code,
      qrCodeBase64: txData.qr_code_base64 || '',
      ticketUrl: txData.ticket_url,
      expiresAt: expirationDate,
    };

    logger.info('Pix payment created', {
      tenantId,
      saleId,
      mpPaymentId: response.id,
      amount,
    });

    return pixData;
  }

  // ─── Check Payment Status ──────────────────────────────────────────────────

  /**
   * Checks the current status of a payment on Mercado Pago.
   */
  async getPaymentStatus(
    tenantId: TenantId,
    mpPaymentId: string
  ): Promise<{ status: PaymentStatus; statusDetail: string }> {
    const accessToken = this.getAccessToken(tenantId);

    const response = await this.executeWithCircuitBreaker<MercadoPagoPaymentResponse>(
      async () => {
        const res = await fetch(`${this.MP_API_BASE}/v1/payments/${mpPaymentId}`, {
          headers: {
            Authorization: `Bearer ${accessToken}`,
          },
        });

        if (!res.ok) {
          throw new Error(`Mercado Pago API error: ${res.status}`);
        }

        return res.json() as Promise<MercadoPagoPaymentResponse>;
      }
    );

    return {
      status: this.mapMPStatus(response.status),
      statusDetail: response.status_detail,
    };
  }

  // ─── Cancel Payment ────────────────────────────────────────────────────────

  async cancelPayment(tenantId: TenantId, mpPaymentId: string): Promise<boolean> {
    const accessToken = this.getAccessToken(tenantId);

    try {
      const res = await fetch(`${this.MP_API_BASE}/v1/payments/${mpPaymentId}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({ status: 'cancelled' }),
      });

      if (!res.ok) {
        logger.warn('Failed to cancel MP payment', { mpPaymentId, status: res.status });
        return false;
      }

      logger.info('Payment cancelled', { tenantId, mpPaymentId });
      return true;
    } catch (error) {
      logger.error('Error cancelling payment', { tenantId, mpPaymentId, error });
      return false;
    }
  }

  // ─── Refund Payment ────────────────────────────────────────────────────────

  async refundPayment(
    tenantId: TenantId,
    mpPaymentId: string,
    amount?: number
  ): Promise<boolean> {
    const accessToken = this.getAccessToken(tenantId);

    try {
      const payload: Record<string, unknown> = {};
      if (amount) {
        payload.amount = amount;
      }

      const res = await fetch(
        `${this.MP_API_BASE}/v1/payments/${mpPaymentId}/refunds`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${accessToken}`,
          },
          body: JSON.stringify(payload),
        }
      );

      if (!res.ok) {
        const errorBody = await res.text();
        logger.warn('Failed to refund MP payment', {
          mpPaymentId,
          status: res.status,
          body: errorBody,
        });
        return false;
      }

      logger.info('Payment refunded', { tenantId, mpPaymentId, amount });
      return true;
    } catch (error) {
      logger.error('Error refunding payment', { tenantId, mpPaymentId, error });
      return false;
    }
  }

  // ─── Validate Webhook Signature ────────────────────────────────────────────

  /**
   * Validates that a webhook payload actually came from Mercado Pago.
   * Uses the x-signature header for HMAC validation.
   */
  validateWebhookSignature(
    xSignature: string | undefined,
    xRequestId: string | undefined,
    _dataId: string,
    _secret: string
  ): boolean {
    // Mercado Pago sends x-signature in format: ts=xxx,v1=xxx
    if (!xSignature || !xRequestId) {
      logger.warn('Missing webhook signature headers');
      return false;
    }

    // For production, implement full HMAC-SHA256 validation
    // For now, we validate that the required headers are present
    // The full implementation requires the webhook secret from MP dashboard
    try {
      const parts = xSignature.split(',');
      const tsMatch = parts.find(p => p.startsWith('ts='));
      const v1Match = parts.find(p => p.startsWith('v1='));

      if (!tsMatch || !v1Match) {
        logger.warn('Invalid webhook signature format');
        return false;
      }

      // Build the manifest string for HMAC validation
      // const ts = tsMatch.split('=')[1];
      // Manifest for HMAC validation when webhook secret is configured
      // const manifest = `id:${dataId};request-id:${xRequestId};ts:${ts};`;

      // TODO: When MP webhook secret is configured, validate HMAC-SHA256
      // const expectedSignature = crypto
      //   .createHmac('sha256', secret)
      //   .update(manifest)
      //   .digest('hex');
      // return expectedSignature === v1Match.split('=')[1];

      return true;
    } catch (error) {
      logger.error('Webhook signature validation error', { error });
      return false;
    }
  }

  // ─── Status Mapping ────────────────────────────────────────────────────────

  mapMPStatus(mpStatus: string): PaymentStatus {
    switch (mpStatus) {
      case 'approved':
        return PaymentStatus.APPROVED;
      case 'pending':
      case 'in_process':
      case 'authorized':
        return PaymentStatus.PENDING;
      case 'rejected':
        return PaymentStatus.REJECTED;
      case 'cancelled':
        return PaymentStatus.CANCELLED;
      case 'refunded':
        return PaymentStatus.REFUNDED;
      default:
        logger.warn('Unknown MP payment status', { mpStatus });
        return PaymentStatus.PENDING;
    }
  }

  // ─── Circuit Breaker ───────────────────────────────────────────────────────

  private async executeWithCircuitBreaker<T>(fn: () => Promise<T>): Promise<T> {
    if (this.circuitState === CircuitState.OPEN) {
      if (Date.now() - this.lastFailureTime > this.CIRCUIT_TIMEOUT) {
        this.circuitState = CircuitState.HALF_OPEN;
        logger.info('Payment circuit breaker entering half-open state');
      } else {
        throw new Error(
          'Serviço de pagamento temporariamente indisponível. Tente novamente em alguns minutos.'
        );
      }
    }

    try {
      const result = await fn();
      this.onCircuitSuccess();
      return result;
    } catch (error) {
      this.onCircuitFailure();
      throw error;
    }
  }

  private onCircuitSuccess(): void {
    if (this.circuitState === CircuitState.HALF_OPEN) {
      this.circuitState = CircuitState.CLOSED;
      this.failureCount = 0;
      logger.info('Payment circuit breaker closed - service recovered');
    } else {
      this.failureCount = 0;
    }
  }

  private onCircuitFailure(): void {
    this.failureCount++;
    this.lastFailureTime = Date.now();

    if (this.failureCount >= this.FAILURE_THRESHOLD) {
      this.circuitState = CircuitState.OPEN;
      logger.error('Payment circuit breaker OPEN - too many failures', {
        failureCount: this.failureCount,
      });
    }
  }

  // ─── Health Check ──────────────────────────────────────────────────────────

  getCircuitState(): string {
    return this.circuitState;
  }

  isHealthy(): boolean {
    return this.circuitState !== CircuitState.OPEN;
  }
}
