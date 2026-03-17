import { createServer, IncomingMessage, ServerResponse, Server } from 'http';
import logger from '../utils/logger';
import { TenantId } from '../types';
import { MercadoPagoWebhookPayload, PaymentStatus } from './types';
import { SaleService } from './sale.service';
import { PaymentService } from './payment.service';

/**
 * Webhook HTTP Server
 *
 * Lightweight HTTP server embedded in the bot process to receive
 * Mercado Pago payment notifications (webhooks).
 *
 * Uses Node.js built-in http module (no Express needed) to keep
 * dependencies minimal for GGMax buyers.
 *
 * Endpoints:
 * - POST /webhook/mercadopago  → payment notifications
 * - GET  /health               → health check
 */
export class WebhookServer {
  private server: Server | null = null;
  private port: number;
  private tenantId: TenantId;
  private saleService: SaleService;
  private paymentService: PaymentService;

  constructor(
    tenantId: TenantId,
    port: number,
    saleService: SaleService,
    paymentService: PaymentService
  ) {
    this.tenantId = tenantId;
    this.port = port;
    this.saleService = saleService;
    this.paymentService = paymentService;
  }

  // ─── Start Server ──────────────────────────────────────────────────────────

  async start(): Promise<void> {
    return new Promise((resolve, reject) => {
      this.server = createServer((req, res) => {
        this.handleRequest(req, res).catch((error) => {
          logger.error('Webhook server request error', { error });
          this.sendJson(res, 500, { error: 'Internal server error' });
        });
      });

      this.server.on('error', (error: NodeJS.ErrnoException) => {
        if (error.code === 'EADDRINUSE') {
          logger.warn(`Webhook port ${this.port} already in use, trying ${this.port + 1}`);
          this.port += 1;
          this.server?.listen(this.port);
        } else {
          logger.error('Webhook server error', { error });
          reject(error);
        }
      });

      this.server.listen(this.port, () => {
        logger.info(`Webhook server listening on port ${this.port}`, {
          tenantId: this.tenantId,
          endpoints: [
            `POST /webhook/mercadopago`,
            `GET /health`,
          ],
        });
        resolve();
      });
    });
  }

  // ─── Stop Server ───────────────────────────────────────────────────────────

  async stop(): Promise<void> {
    return new Promise((resolve) => {
      if (this.server) {
        this.server.close(() => {
          logger.info('Webhook server stopped');
          resolve();
        });
      } else {
        resolve();
      }
    });
  }

  // ─── Request Router ────────────────────────────────────────────────────────

  private async handleRequest(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const url = req.url || '/';
    const method = req.method || 'GET';

    // CORS headers
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, x-signature, x-request-id');

    if (method === 'OPTIONS') {
      res.writeHead(204);
      res.end();
      return;
    }

    // Route
    if (method === 'POST' && url.startsWith('/webhook/mercadopago')) {
      await this.handleMercadoPagoWebhook(req, res);
    } else if (method === 'GET' && url === '/health') {
      this.handleHealthCheck(res);
    } else {
      this.sendJson(res, 404, { error: 'Not found' });
    }
  }

  // ─── Mercado Pago Webhook Handler ──────────────────────────────────────────

  private async handleMercadoPagoWebhook(
    req: IncomingMessage,
    res: ServerResponse
  ): Promise<void> {
    let body: string;

    try {
      body = await this.readBody(req);
    } catch {
      this.sendJson(res, 400, { error: 'Invalid request body' });
      return;
    }

    let payload: MercadoPagoWebhookPayload;
    try {
      payload = JSON.parse(body);
    } catch {
      this.sendJson(res, 400, { error: 'Invalid JSON' });
      return;
    }

    logger.info('Mercado Pago webhook received', {
      type: payload.type,
      action: payload.action,
      dataId: payload.data?.id,
    });

    // Respond immediately (Mercado Pago expects fast response)
    this.sendJson(res, 200, { received: true });

    // Process asynchronously
    try {
      await this.processWebhookPayload(payload, req);
    } catch (error) {
      logger.error('Failed to process webhook payload', { payload, error });
    }
  }

  private async processWebhookPayload(
    payload: MercadoPagoWebhookPayload,
    _req: IncomingMessage
  ): Promise<void> {
    // Only process payment events
    if (payload.type !== 'payment') {
      logger.debug('Ignoring non-payment webhook', { type: payload.type });
      return;
    }

    const mpPaymentId = payload.data?.id;
    if (!mpPaymentId) {
      logger.warn('Webhook missing payment ID');
      return;
    }

    // Verify payment status with Mercado Pago API
    try {
      const { status } = await this.paymentService.getPaymentStatus(
        this.tenantId,
        mpPaymentId
      );

      logger.info('Payment status verified', {
        mpPaymentId,
        status,
      });

      if (status === PaymentStatus.APPROVED) {
        await this.saleService.handlePaymentConfirmed(this.tenantId, mpPaymentId);
      } else if (status === PaymentStatus.REJECTED) {
        // Find and cancel the sale
        const sale = await this.saleService.getSaleByMPPaymentId(mpPaymentId);
        if (sale) {
          await this.saleService.cancelSale(
            this.tenantId,
            sale.id,
            'Pagamento rejeitado pelo Mercado Pago'
          );
        }
      }
      // For other statuses (pending, etc.), we just wait
    } catch (error) {
      logger.error('Failed to verify payment status', { mpPaymentId, error });
    }
  }

  // ─── Health Check ──────────────────────────────────────────────────────────

  private handleHealthCheck(res: ServerResponse): void {
    this.sendJson(res, 200, {
      status: 'ok',
      service: 'nero-webhook-server',
      tenantId: this.tenantId,
      port: this.port,
      paymentService: this.paymentService.isHealthy() ? 'healthy' : 'degraded',
      timestamp: new Date().toISOString(),
    });
  }

  // ─── Utilities ─────────────────────────────────────────────────────────────

  private readBody(req: IncomingMessage): Promise<string> {
    return new Promise((resolve, reject) => {
      const chunks: Buffer[] = [];
      let totalSize = 0;
      const MAX_BODY_SIZE = 1024 * 1024; // 1MB limit

      req.on('data', (chunk: Buffer) => {
        totalSize += chunk.length;
        if (totalSize > MAX_BODY_SIZE) {
          reject(new Error('Request body too large'));
          req.destroy();
          return;
        }
        chunks.push(chunk);
      });

      req.on('end', () => {
        resolve(Buffer.concat(chunks).toString('utf-8'));
      });

      req.on('error', reject);
    });
  }

  private sendJson(res: ServerResponse, statusCode: number, data: Record<string, unknown>): void {
    res.writeHead(statusCode, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(data));
  }

  getPort(): number {
    return this.port;
  }
}
