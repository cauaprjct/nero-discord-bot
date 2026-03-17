import { EmbedBuilder } from 'discord.js';
import { Command, CommandContext, CommandResult } from '../../commands/interfaces/ICommandHandler';
import { ProductService } from '../product.service';
import { StockService } from '../stock.service';

/**
 * !estoque Command (Admin)
 *
 * Displays current stock status for all products or a specific one.
 * Can also be used to set stock: !estoque set <id> <quantidade>
 * Or add stock items: !estoque add <id> <item1> <item2> ...
 *
 * Usage:
 *   !estoque                        — mostra todo o estoque
 *   !estoque <id>                   — mostra estoque de um produto
 *   !estoque set <id> <quantidade>  — define estoque
 *   !estoque add <id> <itens...>    — adiciona itens ao estoque (para tipo text)
 */
export function createEstoqueCommand(
  productService: ProductService,
  stockService: StockService
): Command {
  return {
    name: 'estoque',
    description: 'Gerenciar estoque dos produtos (Admin)',
    aliases: ['stock', 'inventory'],
    parameters: [
      { name: 'ação', description: 'Ação: set, add (opcional)', type: 'string', required: false },
      { name: 'produto', description: 'ID do produto (opcional)', type: 'string', required: false },
      { name: 'valor', description: 'Quantidade ou itens', type: 'string', required: false },
    ],
    permissions: [{ resource: 'store', action: 'manage' }],
    rateLimit: { maxRequests: 5, windowMs: 15000, perUser: true },
    timeout: 10000,
    execute: async (context: CommandContext): Promise<CommandResult> => {
      const startTime = Date.now();
      const tenantId = context.tenantId;

      if (!context.message.member?.permissions.has('Administrator')) {
        return {
          success: false,
          error: 'Apenas administradores podem gerenciar estoque.',
          executionTime: Date.now() - startTime,
        };
      }

      try {
        const action = context.args[0]?.toLowerCase();

        // !estoque set <id> <quantidade>
        if (action === 'set') {
          return await handleSetStock(context, tenantId, productService, stockService, startTime);
        }

        // !estoque add <id> <item1> <item2> ...
        if (action === 'add') {
          return await handleAddStockItems(context, tenantId, productService, stockService, startTime);
        }

        // !estoque <id> — show specific product
        if (context.args.length === 1 && action !== 'set' && action !== 'add') {
          return await handleShowProductStock(context, tenantId, productService, startTime);
        }

        // !estoque — show all
        return await handleShowAllStock(context, tenantId, productService, startTime);
      } catch (error) {
        const errorMsg = error instanceof Error ? error.message : 'Erro ao gerenciar estoque';
        return {
          success: false,
          error: errorMsg,
          executionTime: Date.now() - startTime,
        };
      }
    },
  };
}

async function handleShowAllStock(
  context: CommandContext,
  tenantId: string,
  productService: ProductService,
  startTime: number
): Promise<CommandResult> {
  const { products } = await productService.listProducts(tenantId, undefined, 50);

  if (products.length === 0) {
    await context.message.reply('📦 Nenhum produto cadastrado. Use `!addproduto` para adicionar.');
    return { success: true, executionTime: Date.now() - startTime };
  }

  const embed = new EmbedBuilder()
    .setTitle('📦 Estoque Geral')
    .setColor(0x00bfff)
    .setTimestamp()
    .setFooter({ text: 'Nero Bot • Gestão de Estoque' });

  const lines = products.map((p) => {
    const statusEmoji = p.stock === 0 ? '🔴' : p.stock <= 5 ? '🟡' : '🟢';
    return `${statusEmoji} **${p.name}** — ${p.stock} unid. | R$ ${p.price.toFixed(2)} | \`${p.id.substring(0, 8)}\``;
  });

  embed.setDescription(lines.join('\n'));

  const totalStock = products.reduce((sum, p) => sum + p.stock, 0);
  const outOfStock = products.filter((p) => p.stock === 0).length;
  const lowStock = products.filter((p) => p.stock > 0 && p.stock <= 5).length;

  embed.addFields(
    { name: '📊 Total de Itens', value: totalStock.toString(), inline: true },
    { name: '🔴 Sem Estoque', value: outOfStock.toString(), inline: true },
    { name: '🟡 Estoque Baixo', value: lowStock.toString(), inline: true },
  );

  await context.message.reply({ embeds: [embed] });
  return { success: true, executionTime: Date.now() - startTime };
}

async function handleShowProductStock(
  context: CommandContext,
  tenantId: string,
  productService: ProductService,
  startTime: number
): Promise<CommandResult> {
  const identifier = context.args[0];
  let product = await productService.getProduct(tenantId, identifier);
  if (!product) {
    product = await productService.getProductByName(tenantId, identifier);
  }
  if (!product) {
    const { products } = await productService.listProducts(tenantId);
    product = products.find((p) =>
      p.id.startsWith(identifier) ||
      p.name.toLowerCase().includes(identifier.toLowerCase())
    ) || null;
  }

  if (!product) {
    return {
      success: false,
      error: `Produto "${identifier}" não encontrado.`,
      executionTime: Date.now() - startTime,
    };
  }

  const stockItems = product.deliveryData?.stockItems || [];
  const embed = new EmbedBuilder()
    .setTitle(`📦 Estoque: ${product.name}`)
    .addFields(
      { name: 'Status', value: product.status, inline: true },
      { name: 'Tipo', value: product.type, inline: true },
      { name: 'Preço', value: `R$ ${product.price.toFixed(2)}`, inline: true },
      { name: 'Estoque', value: product.stock.toString(), inline: true },
      { name: 'ID', value: `\`${product.id.substring(0, 8)}\``, inline: true },
    )
    .setColor(product.stock === 0 ? 0xff0000 : product.stock <= 5 ? 0xffcc00 : 0x00ff00)
    .setTimestamp()
    .setFooter({ text: 'Nero Bot • Gestão de Estoque' });

  if (product.type === 'text' && stockItems.length > 0) {
    embed.addFields({
      name: '🔑 Itens Únicos em Estoque',
      value: `${stockItems.length} item(ns) disponível(is)`,
    });
  }

  await context.message.reply({ embeds: [embed] });
  return { success: true, executionTime: Date.now() - startTime };
}

async function handleSetStock(
  context: CommandContext,
  tenantId: string,
  productService: ProductService,
  stockService: StockService,
  startTime: number
): Promise<CommandResult> {
  if (context.args.length < 3) {
    return {
      success: false,
      error: 'Use: `!estoque set <id> <quantidade>`',
      executionTime: Date.now() - startTime,
    };
  }

  const identifier = context.args[1];
  const quantity = parseInt(context.args[2], 10);

  if (isNaN(quantity) || quantity < 0) {
    return {
      success: false,
      error: 'Quantidade inválida.',
      executionTime: Date.now() - startTime,
    };
  }

  let product = await productService.getProduct(tenantId, identifier);
  if (!product) {
    const { products } = await productService.listProducts(tenantId);
    product = products.find((p) => p.id.startsWith(identifier)) || null;
  }

  if (!product) {
    return {
      success: false,
      error: `Produto "${identifier}" não encontrado.`,
      executionTime: Date.now() - startTime,
    };
  }

  await stockService.setStock(tenantId, product.id, quantity);

  await context.message.reply(
    `✅ Estoque de **${product.name}** atualizado para **${quantity}** unidade(s).`
  );

  return { success: true, executionTime: Date.now() - startTime };
}

async function handleAddStockItems(
  context: CommandContext,
  tenantId: string,
  productService: ProductService,
  stockService: StockService,
  startTime: number
): Promise<CommandResult> {
  if (context.args.length < 3) {
    return {
      success: false,
      error: 'Use: `!estoque add <id> <item1> <item2> ...`\nCada item separado por espaço.',
      executionTime: Date.now() - startTime,
    };
  }

  const identifier = context.args[1];
  const items = context.args.slice(2);

  let product = await productService.getProduct(tenantId, identifier);
  if (!product) {
    const { products } = await productService.listProducts(tenantId);
    product = products.find((p) => p.id.startsWith(identifier)) || null;
  }

  if (!product) {
    return {
      success: false,
      error: `Produto "${identifier}" não encontrado.`,
      executionTime: Date.now() - startTime,
    };
  }

  if (product.type !== 'text') {
    return {
      success: false,
      error: 'Adição de itens ao estoque só é suportada para produtos do tipo **text**.',
      executionTime: Date.now() - startTime,
    };
  }

  const newTotal = await stockService.addStockItems(tenantId, product.id, items);

  await context.message.reply(
    `✅ **${items.length}** item(ns) adicionado(s) ao estoque de **${product.name}**.\n` +
    `📦 Total: **${newTotal}** item(ns).`
  );

  return { success: true, executionTime: Date.now() - startTime };
}
