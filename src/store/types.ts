import { TenantId, UserId, ChannelId } from '../types';

// ─── Product Types ───────────────────────────────────────────────────────────

export type ProductId = string;
export type SaleId = string;
export type PaymentId = string;

export enum ProductType {
  TEXT = 'text',
  FILE = 'file',
  ROLE = 'role',
  WEBHOOK = 'webhook',
}

export enum ProductStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  OUT_OF_STOCK = 'out_of_stock',
}

export interface ProductDeliveryData {
  /** For TEXT type: the content string (code, key, password, etc.) */
  content?: string;
  /** For TEXT type: array of multiple stock items (one delivered per sale) */
  stockItems?: string[];
  /** For FILE type: URL to the file to send */
  fileUrl?: string;
  /** For FILE type: display name of the file */
  fileName?: string;
  /** For ROLE type: Discord role ID to assign */
  roleId?: string;
  /** For WEBHOOK type: external URL to POST delivery notification */
  webhookUrl?: string;
  /** For WEBHOOK type: custom headers for the webhook */
  webhookHeaders?: Record<string, string>;
  /** For WEBHOOK type: custom payload template (supports {{user_id}}, {{sale_id}}, {{product_name}}) */
  webhookPayloadTemplate?: Record<string, unknown>;
}

export interface Product {
  id: ProductId;
  tenantId: TenantId;
  name: string;
  description: string;
  price: number;
  stock: number;
  type: ProductType;
  deliveryData: ProductDeliveryData;
  imageUrl?: string;
  category?: string;
  status: ProductStatus;
  maxPerUser?: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface CreateProductInput {
  name: string;
  description: string;
  price: number;
  stock: number;
  type: ProductType;
  deliveryData: ProductDeliveryData;
  imageUrl?: string;
  category?: string;
  maxPerUser?: number;
}

export interface UpdateProductInput {
  name?: string;
  description?: string;
  price?: number;
  stock?: number;
  type?: ProductType;
  deliveryData?: ProductDeliveryData;
  imageUrl?: string;
  category?: string;
  status?: ProductStatus;
  maxPerUser?: number;
}

export interface ProductFilter {
  status?: ProductStatus;
  type?: ProductType;
  category?: string;
  minPrice?: number;
  maxPrice?: number;
  inStock?: boolean;
}

// ─── Payment Types ───────────────────────────────────────────────────────────

export enum PaymentStatus {
  PENDING = 'pending',
  APPROVED = 'approved',
  REJECTED = 'rejected',
  CANCELLED = 'cancelled',
  REFUNDED = 'refunded',
  EXPIRED = 'expired',
}

export interface PixPaymentData {
  /** Mercado Pago payment ID */
  mpPaymentId?: string;
  /** Pix QR Code string (copia e cola) */
  qrCode: string;
  /** Pix QR Code base64 image */
  qrCodeBase64: string;
  /** Pix payment link */
  ticketUrl?: string;
  /** Payment expiration date */
  expiresAt: Date;
}

// ─── Sale Types ──────────────────────────────────────────────────────────────

export enum SaleStatus {
  AWAITING_PAYMENT = 'awaiting_payment',
  PAYMENT_CONFIRMED = 'payment_confirmed',
  DELIVERED = 'delivered',
  CANCELLED = 'cancelled',
  REFUNDED = 'refunded',
  EXPIRED = 'expired',
  DELIVERY_FAILED = 'delivery_failed',
}

export interface Sale {
  id: SaleId;
  tenantId: TenantId;
  productId: ProductId;
  userId: UserId;
  userTag: string;
  guildId: string;
  amount: number;
  quantity: number;
  paymentStatus: PaymentStatus;
  saleStatus: SaleStatus;
  paymentData?: PixPaymentData;
  mpPaymentId?: string;
  ticketChannelId?: ChannelId;
  deliveredAt?: Date;
  deliveryDetails?: string;
  cancelReason?: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface CreateSaleInput {
  productId: ProductId;
  userId: UserId;
  userTag: string;
  guildId: string;
  quantity?: number;
  ticketChannelId?: ChannelId;
}

export interface SaleFilter {
  userId?: UserId;
  productId?: ProductId;
  paymentStatus?: PaymentStatus;
  saleStatus?: SaleStatus;
  createdAfter?: Date;
  createdBefore?: Date;
}

// ─── Sales Statistics ────────────────────────────────────────────────────────

export interface SalesStatistics {
  totalSales: number;
  totalRevenue: number;
  completedSales: number;
  pendingSales: number;
  cancelledSales: number;
  averageOrderValue: number;
  topProducts: Array<{ productId: string; productName: string; count: number; revenue: number }>;
  salesByDay: Array<{ date: string; count: number; revenue: number }>;
  salesByStatus: Record<string, number>;
}

export interface SalesStatisticsFilter {
  period?: 'day' | 'week' | 'month' | 'year' | 'all';
  startDate?: Date;
  endDate?: Date;
}

// ─── Store Configuration ─────────────────────────────────────────────────────

export interface StoreConfig {
  /** Mercado Pago access token */
  mpAccessToken: string;
  /** Webhook base URL for Mercado Pago callbacks (e.g., https://your-domain.com) */
  webhookBaseUrl: string;
  /** Port for the webhook HTTP server (default: 3001) */
  webhookPort: number;
  /** Payment expiration time in minutes (default: 30) */
  paymentExpirationMinutes: number;
  /** Auto-close sale ticket after delivery in minutes (default: 5) */
  autoCloseTicketMinutes: number;
  /** Enable AI sales assistant in sale tickets */
  aiSalesAssistantEnabled: boolean;
  /** Sale ticket category name in Discord */
  saleTicketCategory: string;
  /** Channel ID for sale notifications */
  saleNotificationChannelId?: string;
  /** Channel ID for the store catalog */
  storeCatalogChannelId?: string;
  /** Support role IDs that can see sale tickets */
  supportRoleIds: string[];
  /** Currency display (default: R$) */
  currencySymbol: string;
  /** Maximum pending sales per user (default: 3) */
  maxPendingSalesPerUser: number;
}

// ─── Webhook Types (Mercado Pago) ────────────────────────────────────────────

export interface MercadoPagoWebhookPayload {
  id: number;
  live_mode: boolean;
  type: string;
  date_created: string;
  user_id: number;
  api_version: string;
  action: string;
  data: {
    id: string;
  };
}

export interface MercadoPagoPaymentResponse {
  id: number;
  status: string;
  status_detail: string;
  external_reference: string;
  transaction_amount: number;
  date_approved: string | null;
  date_created: string;
  payer: {
    email: string;
    identification?: {
      type: string;
      number: string;
    };
  };
  point_of_interaction?: {
    transaction_data?: {
      qr_code?: string;
      qr_code_base64?: string;
      ticket_url?: string;
    };
  };
}

// ─── Delivery Types ──────────────────────────────────────────────────────────

export enum DeliveryMethod {
  DM = 'dm',
  TICKET_CHANNEL = 'ticket_channel',
}

export interface DeliveryResult {
  success: boolean;
  method: DeliveryMethod;
  details: string;
  error?: string;
  deliveredAt: Date;
}

// ─── Event Types (for internal event bus) ────────────────────────────────────

export type StoreEventType =
  | 'sale:created'
  | 'sale:payment_confirmed'
  | 'sale:delivered'
  | 'sale:cancelled'
  | 'sale:expired'
  | 'sale:delivery_failed'
  | 'product:created'
  | 'product:updated'
  | 'product:deleted'
  | 'product:out_of_stock'
  | 'stock:low'
  | 'stock:replenished';

export interface StoreEvent {
  type: StoreEventType;
  tenantId: TenantId;
  timestamp: Date;
  data: Record<string, unknown>;
}

export type StoreEventListener = (event: StoreEvent) => void | Promise<void>;
