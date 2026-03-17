import db from '../database/client';
import cache from '../database/redis';
import logger from '../utils/logger';
import { TenantId } from '../types';
import { ProductId, StoreEvent, StoreEventListener } from './types';

/**
 * Stock Service
 *
 * Manages product stock with optimistic locking to prevent overselling
 * under concurrent purchases. Uses PostgreSQL row-level locks and
 * Redis for low-stock alerting cache.
 */
export class StockService {
  private eventListeners: Map<string, StoreEventListener[]> = new Map();
  private readonly LOW_STOCK_THRESHOLD = 5;

  // ─── Reserve Stock (Atomic Decrement with Lock) ────────────────────────────

  /**
   * Atomically reserves stock for a purchase.
   * Uses SELECT ... FOR UPDATE to prevent race conditions.
   * Returns true if stock was successfully reserved, false if insufficient.
   */
  async reserveStock(
    tenantId: TenantId,
    productId: ProductId,
    quantity: number = 1
  ): Promise<boolean> {
    if (quantity <= 0) {
      throw new Error('Quantidade deve ser maior que zero');
    }

    const client = await db.getClient();
    try {
      await client.query('BEGIN');

      // Lock the row and check stock atomically
      const lockResult = await client.query(
        `SELECT id, stock, name, status FROM products 
         WHERE tenant_id = $1 AND id = $2
         FOR UPDATE`,
        [tenantId, productId]
      );

      if (lockResult.rows.length === 0) {
        await client.query('ROLLBACK');
        throw new Error('Produto não encontrado');
      }

      const product = lockResult.rows[0];

      if (product.status !== 'active') {
        await client.query('ROLLBACK');
        throw new Error('Produto não está disponível para venda');
      }

      if (product.stock < quantity) {
        await client.query('ROLLBACK');
        return false;
      }

      // Decrement stock
      const newStock = product.stock - quantity;
      await client.query(
        `UPDATE products SET stock = $1 WHERE id = $2`,
        [newStock, productId]
      );

      await client.query('COMMIT');

      logger.info('Stock reserved', {
        tenantId,
        productId,
        quantity,
        previousStock: product.stock,
        newStock,
      });

      // Invalidate cache
      await this.invalidateStockCache(tenantId, productId);

      // Emit events
      if (newStock === 0) {
        await this.emitEvent({
          type: 'product:out_of_stock',
          tenantId,
          timestamp: new Date(),
          data: { productId, productName: product.name },
        });
      } else if (newStock <= this.LOW_STOCK_THRESHOLD) {
        await this.emitEvent({
          type: 'stock:low',
          tenantId,
          timestamp: new Date(),
          data: { productId, productName: product.name, remainingStock: newStock },
        });
      }

      return true;
    } catch (error) {
      try { await client.query('ROLLBACK'); } catch { /* ignore rollback errors */ }
      throw error;
    } finally {
      client.release();
    }
  }

  // ─── Release Stock (Revert on Cancelled/Expired Sales) ─────────────────────

  /**
   * Returns stock when a sale is cancelled or expires.
   */
  async releaseStock(
    tenantId: TenantId,
    productId: ProductId,
    quantity: number = 1
  ): Promise<void> {
    if (quantity <= 0) {
      throw new Error('Quantidade deve ser maior que zero');
    }

    const client = await db.getClient();
    try {
      await client.query('BEGIN');

      const result = await client.query(
        `UPDATE products SET stock = stock + $1
         WHERE tenant_id = $2 AND id = $3
         RETURNING stock, name`,
        [quantity, tenantId, productId]
      );

      if (result.rows.length === 0) {
        await client.query('ROLLBACK');
        throw new Error('Produto não encontrado');
      }

      await client.query('COMMIT');

      const newStock = result.rows[0].stock;

      logger.info('Stock released', {
        tenantId,
        productId,
        quantity,
        newStock,
      });

      // Invalidate cache
      await this.invalidateStockCache(tenantId, productId);

      // Emit replenished event if was out of stock
      if (newStock === quantity) {
        await this.emitEvent({
          type: 'stock:replenished',
          tenantId,
          timestamp: new Date(),
          data: { productId, productName: result.rows[0].name, newStock },
        });
      }
    } catch (error) {
      try { await client.query('ROLLBACK'); } catch { /* ignore */ }
      throw error;
    } finally {
      client.release();
    }
  }

  // ─── Consume Stock Item (for TEXT products with stockItems array) ───────────

  /**
   * For products with `stockItems` (array of unique codes/keys),
   * atomically pops one item from the array and returns it.
   */
  async consumeStockItem(
    tenantId: TenantId,
    productId: ProductId
  ): Promise<string | null> {
    const client = await db.getClient();
    try {
      await client.query('BEGIN');

      // Lock the product row
      const lockResult = await client.query(
        `SELECT id, delivery_data, stock FROM products 
         WHERE tenant_id = $1 AND id = $2
         FOR UPDATE`,
        [tenantId, productId]
      );

      if (lockResult.rows.length === 0) {
        await client.query('ROLLBACK');
        return null;
      }

      const deliveryData = lockResult.rows[0].delivery_data;
      const stockItems: string[] = deliveryData?.stockItems || [];

      if (stockItems.length === 0) {
        await client.query('ROLLBACK');
        return null;
      }

      // Pop the first item
      const item = stockItems.shift()!;

      // Update delivery_data and stock
      await client.query(
        `UPDATE products 
         SET delivery_data = jsonb_set(delivery_data, '{stockItems}', $1::jsonb),
             stock = $2
         WHERE id = $3`,
        [JSON.stringify(stockItems), stockItems.length, productId]
      );

      await client.query('COMMIT');

      logger.debug('Stock item consumed', {
        tenantId,
        productId,
        remainingItems: stockItems.length,
      });

      await this.invalidateStockCache(tenantId, productId);

      return item;
    } catch (error) {
      try { await client.query('ROLLBACK'); } catch { /* ignore */ }
      throw error;
    } finally {
      client.release();
    }
  }

  // ─── Add Stock Items (batch add unique codes/keys) ─────────────────────────

  async addStockItems(
    tenantId: TenantId,
    productId: ProductId,
    items: string[]
  ): Promise<number> {
    if (items.length === 0) return 0;

    const client = await db.getClient();
    try {
      await client.query('BEGIN');

      const lockResult = await client.query(
        `SELECT id, delivery_data FROM products 
         WHERE tenant_id = $1 AND id = $2
         FOR UPDATE`,
        [tenantId, productId]
      );

      if (lockResult.rows.length === 0) {
        await client.query('ROLLBACK');
        throw new Error('Produto não encontrado');
      }

      const deliveryData = lockResult.rows[0].delivery_data;
      const existingItems: string[] = deliveryData?.stockItems || [];
      const allItems = [...existingItems, ...items];

      await client.query(
        `UPDATE products 
         SET delivery_data = jsonb_set(delivery_data, '{stockItems}', $1::jsonb),
             stock = $2
         WHERE id = $3`,
        [JSON.stringify(allItems), allItems.length, productId]
      );

      await client.query('COMMIT');

      logger.info('Stock items added', {
        tenantId,
        productId,
        addedCount: items.length,
        totalStock: allItems.length,
      });

      await this.invalidateStockCache(tenantId, productId);

      return allItems.length;
    } catch (error) {
      try { await client.query('ROLLBACK'); } catch { /* ignore */ }
      throw error;
    } finally {
      client.release();
    }
  }

  // ─── Check Stock ───────────────────────────────────────────────────────────

  async getStock(tenantId: TenantId, productId: ProductId): Promise<number> {
    const cacheKey = `stock:${tenantId}:${productId}`;
    const cached = await cache.get(cacheKey);
    if (cached !== null) {
      return parseInt(cached, 10);
    }

    const result = await db.query<{ stock: number }>(
      `SELECT stock FROM products WHERE tenant_id = $1 AND id = $2`,
      [tenantId, productId]
    );

    if (result.length === 0) {
      throw new Error('Produto não encontrado');
    }

    const stock = result[0].stock;
    await cache.set(cacheKey, stock.toString(), 60); // Cache for 60 seconds

    return stock;
  }

  async setStock(
    tenantId: TenantId,
    productId: ProductId,
    quantity: number
  ): Promise<void> {
    if (quantity < 0) {
      throw new Error('Estoque não pode ser negativo');
    }

    await db.query(
      `UPDATE products SET stock = $1 WHERE tenant_id = $2 AND id = $3`,
      [quantity, tenantId, productId]
    );

    await this.invalidateStockCache(tenantId, productId);

    logger.info('Stock set', { tenantId, productId, quantity });
  }

  // ─── Cache Management ──────────────────────────────────────────────────────

  private async invalidateStockCache(tenantId: TenantId, productId: ProductId): Promise<void> {
    try {
      await cache.del(`stock:${tenantId}:${productId}`);
    } catch (error) {
      logger.warn('Failed to invalidate stock cache', { tenantId, productId, error });
    }
  }

  // ─── Event System ──────────────────────────────────────────────────────────

  on(eventType: string, listener: StoreEventListener): void {
    const listeners = this.eventListeners.get(eventType) || [];
    listeners.push(listener);
    this.eventListeners.set(eventType, listeners);
  }

  private async emitEvent(event: StoreEvent): Promise<void> {
    const listeners = this.eventListeners.get(event.type) || [];
    for (const listener of listeners) {
      try {
        await listener(event);
      } catch (error) {
        logger.error('Event listener error', { eventType: event.type, error });
      }
    }
  }
}
