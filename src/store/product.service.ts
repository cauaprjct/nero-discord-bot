import db from '../database/client';
import logger from '../utils/logger';
import { TenantId } from '../types';
import {
  Product,
  ProductId,
  ProductType,
  ProductStatus,
  ProductDeliveryData,
  CreateProductInput,
  UpdateProductInput,
  ProductFilter,
} from './types';

/**
 * Product Service
 *
 * Manages the product catalog with full CRUD operations,
 * validation, filtering, and pagination.
 */
export class ProductService {
  // ─── Create ──────────────────────────────────────────────────────────────────

  async createProduct(tenantId: TenantId, input: CreateProductInput): Promise<Product> {
    this.validateCreateInput(input);

    const result = await db.query<{
      id: string;
      tenant_id: string;
      name: string;
      description: string;
      price: string;
      stock: number;
      type: string;
      delivery_data: ProductDeliveryData;
      image_url: string | null;
      category: string | null;
      status: string;
      max_per_user: number | null;
      created_at: Date;
      updated_at: Date;
    }>(
      `INSERT INTO products (tenant_id, name, description, price, stock, type, delivery_data, image_url, category, max_per_user)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       RETURNING *`,
      [
        tenantId,
        input.name.trim(),
        input.description.trim(),
        input.price,
        input.stock,
        input.type,
        JSON.stringify(input.deliveryData),
        input.imageUrl || null,
        input.category || null,
        input.maxPerUser || null,
      ]
    );

    const product = this.mapRowToProduct(result[0]);

    logger.info('Product created', {
      tenantId,
      productId: product.id,
      name: product.name,
      price: product.price,
      type: product.type,
    });

    return product;
  }

  // ─── Read ────────────────────────────────────────────────────────────────────

  async getProduct(tenantId: TenantId, productId: ProductId): Promise<Product | null> {
    const result = await db.query<Record<string, unknown>>(
      `SELECT * FROM products WHERE tenant_id = $1 AND id = $2`,
      [tenantId, productId]
    );

    if (result.length === 0) return null;
    return this.mapRowToProduct(result[0]);
  }

  async getProductByName(tenantId: TenantId, name: string): Promise<Product | null> {
    const result = await db.query<Record<string, unknown>>(
      `SELECT * FROM products WHERE tenant_id = $1 AND LOWER(name) = LOWER($2)`,
      [tenantId, name.trim()]
    );

    if (result.length === 0) return null;
    return this.mapRowToProduct(result[0]);
  }

  async listProducts(
    tenantId: TenantId,
    filter?: ProductFilter,
    limit: number = 50,
    offset: number = 0
  ): Promise<{ products: Product[]; total: number }> {
    let whereClause = 'WHERE tenant_id = $1';
    const params: unknown[] = [tenantId];
    let paramIndex = 2;

    if (filter?.status) {
      whereClause += ` AND status = $${paramIndex++}`;
      params.push(filter.status);
    }

    if (filter?.type) {
      whereClause += ` AND type = $${paramIndex++}`;
      params.push(filter.type);
    }

    if (filter?.category) {
      whereClause += ` AND category = $${paramIndex++}`;
      params.push(filter.category);
    }

    if (filter?.minPrice !== undefined) {
      whereClause += ` AND price >= $${paramIndex++}`;
      params.push(filter.minPrice);
    }

    if (filter?.maxPrice !== undefined) {
      whereClause += ` AND price <= $${paramIndex++}`;
      params.push(filter.maxPrice);
    }

    if (filter?.inStock) {
      whereClause += ` AND stock > 0 AND status = 'active'`;
    }

    // Get total count
    const countResult = await db.query<{ count: string }>(
      `SELECT COUNT(*) as count FROM products ${whereClause}`,
      params
    );
    const total = parseInt(countResult[0].count, 10);

    // Get paginated results
    const dataParams = [...params, limit, offset];
    const result = await db.query<Record<string, unknown>>(
      `SELECT * FROM products ${whereClause} ORDER BY created_at DESC LIMIT $${paramIndex++} OFFSET $${paramIndex++}`,
      dataParams
    );

    return {
      products: result.map((row) => this.mapRowToProduct(row)),
      total,
    };
  }

  async listActiveProducts(tenantId: TenantId): Promise<Product[]> {
    const result = await db.query<Record<string, unknown>>(
      `SELECT * FROM products 
       WHERE tenant_id = $1 AND status = 'active' AND stock > 0
       ORDER BY created_at DESC`,
      [tenantId]
    );

    return result.map((row) => this.mapRowToProduct(row));
  }

  async getCategories(tenantId: TenantId): Promise<string[]> {
    const result = await db.query<{ category: string }>(
      `SELECT DISTINCT category FROM products 
       WHERE tenant_id = $1 AND category IS NOT NULL
       ORDER BY category`,
      [tenantId]
    );

    return result.map((row) => row.category);
  }

  // ─── Update ──────────────────────────────────────────────────────────────────

  async updateProduct(
    tenantId: TenantId,
    productId: ProductId,
    input: UpdateProductInput
  ): Promise<Product | null> {
    const existing = await this.getProduct(tenantId, productId);
    if (!existing) return null;

    const updates: string[] = [];
    const values: unknown[] = [];
    let paramIndex = 1;

    if (input.name !== undefined) {
      updates.push(`name = $${paramIndex++}`);
      values.push(input.name.trim());
    }
    if (input.description !== undefined) {
      updates.push(`description = $${paramIndex++}`);
      values.push(input.description.trim());
    }
    if (input.price !== undefined) {
      if (input.price <= 0) throw new Error('Preço deve ser maior que zero');
      updates.push(`price = $${paramIndex++}`);
      values.push(input.price);
    }
    if (input.stock !== undefined) {
      if (input.stock < 0) throw new Error('Estoque não pode ser negativo');
      updates.push(`stock = $${paramIndex++}`);
      values.push(input.stock);
    }
    if (input.type !== undefined) {
      updates.push(`type = $${paramIndex++}`);
      values.push(input.type);
    }
    if (input.deliveryData !== undefined) {
      updates.push(`delivery_data = $${paramIndex++}`);
      values.push(JSON.stringify(input.deliveryData));
    }
    if (input.imageUrl !== undefined) {
      updates.push(`image_url = $${paramIndex++}`);
      values.push(input.imageUrl || null);
    }
    if (input.category !== undefined) {
      updates.push(`category = $${paramIndex++}`);
      values.push(input.category || null);
    }
    if (input.status !== undefined) {
      updates.push(`status = $${paramIndex++}`);
      values.push(input.status);
    }
    if (input.maxPerUser !== undefined) {
      updates.push(`max_per_user = $${paramIndex++}`);
      values.push(input.maxPerUser || null);
    }

    if (updates.length === 0) return existing;

    values.push(tenantId, productId);
    const result = await db.query<Record<string, unknown>>(
      `UPDATE products SET ${updates.join(', ')} 
       WHERE tenant_id = $${paramIndex++} AND id = $${paramIndex++}
       RETURNING *`,
      values
    );

    if (result.length === 0) return null;

    const product = this.mapRowToProduct(result[0]);

    logger.info('Product updated', {
      tenantId,
      productId,
      changes: Object.keys(input),
    });

    return product;
  }

  // ─── Delete ──────────────────────────────────────────────────────────────────

  async deleteProduct(tenantId: TenantId, productId: ProductId): Promise<boolean> {
    // Check for active sales before deleting
    const activeSales = await db.query<{ count: string }>(
      `SELECT COUNT(*) as count FROM sales 
       WHERE tenant_id = $1 AND product_id = $2 
       AND sale_status IN ('awaiting_payment', 'payment_confirmed')`,
      [tenantId, productId]
    );

    if (parseInt(activeSales[0].count, 10) > 0) {
      throw new Error('Não é possível deletar produto com vendas ativas. Desative-o primeiro.');
    }

    const result = await db.query(
      `DELETE FROM products WHERE tenant_id = $1 AND id = $2`,
      [tenantId, productId]
    );

    if (result.length === 0) {
      // DELETE doesn't return rows by default, check via separate query
      const check = await this.getProduct(tenantId, productId);
      if (check) return false;
    }

    logger.info('Product deleted', { tenantId, productId });
    return true;
  }

  // ─── Validation ──────────────────────────────────────────────────────────────

  private validateCreateInput(input: CreateProductInput): void {
    if (!input.name || input.name.trim().length === 0) {
      throw new Error('Nome do produto é obrigatório');
    }
    if (input.name.trim().length > 255) {
      throw new Error('Nome do produto deve ter no máximo 255 caracteres');
    }
    if (!input.description || input.description.trim().length === 0) {
      throw new Error('Descrição do produto é obrigatória');
    }
    if (input.price <= 0) {
      throw new Error('Preço deve ser maior que zero');
    }
    if (input.price > 999999.99) {
      throw new Error('Preço máximo é R$ 999.999,99');
    }
    if (input.stock < 0) {
      throw new Error('Estoque não pode ser negativo');
    }
    if (!Object.values(ProductType).includes(input.type)) {
      throw new Error(`Tipo inválido. Use: ${Object.values(ProductType).join(', ')}`);
    }

    this.validateDeliveryData(input.type, input.deliveryData);
  }

  private validateDeliveryData(type: ProductType, data: ProductDeliveryData): void {
    switch (type) {
      case ProductType.TEXT:
        if (!data.content && (!data.stockItems || data.stockItems.length === 0)) {
          throw new Error('Produto tipo TEXT requer "content" ou "stockItems" em deliveryData');
        }
        break;
      case ProductType.FILE:
        if (!data.fileUrl) {
          throw new Error('Produto tipo FILE requer "fileUrl" em deliveryData');
        }
        break;
      case ProductType.ROLE:
        if (!data.roleId) {
          throw new Error('Produto tipo ROLE requer "roleId" em deliveryData');
        }
        break;
      case ProductType.WEBHOOK:
        if (!data.webhookUrl) {
          throw new Error('Produto tipo WEBHOOK requer "webhookUrl" em deliveryData');
        }
        break;
    }
  }

  // ─── Mapping ─────────────────────────────────────────────────────────────────

  private mapRowToProduct(row: Record<string, unknown>): Product {
    return {
      id: row.id as string,
      tenantId: row.tenant_id as string,
      name: row.name as string,
      description: row.description as string,
      price: parseFloat(row.price as string),
      stock: row.stock as number,
      type: row.type as ProductType,
      deliveryData: (typeof row.delivery_data === 'string'
        ? JSON.parse(row.delivery_data)
        : row.delivery_data) as ProductDeliveryData,
      imageUrl: (row.image_url as string) || undefined,
      category: (row.category as string) || undefined,
      status: row.status as ProductStatus,
      maxPerUser: (row.max_per_user as number) || undefined,
      createdAt: row.created_at as Date,
      updatedAt: row.updated_at as Date,
    };
  }
}
