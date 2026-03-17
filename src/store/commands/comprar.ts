import { Command, CommandContext, CommandResult } from '../../commands/interfaces/ICommandHandler';
import { SaleService } from '../sale.service';
import { ProductService } from '../product.service';

/**
 * !comprar Command
 *
 * Initiates a purchase flow:
 * - Validates product exists and is in stock
 * - Creates sale + Pix payment
 * - Opens sale ticket with QR code
 *
 * Usage: !comprar <id ou nome do produto> [quantidade]
 */
export function createComprarCommand(
  saleService: SaleService,
  productService: ProductService
): Command {
  return {
    name: 'comprar',
    description: 'Comprar um produto da loja',
    aliases: ['buy', 'purchase'],
    parameters: [
      {
        name: 'produto',
        description: 'ID ou nome do produto',
        type: 'string',
        required: true,
      },
      {
        name: 'quantidade',
        description: 'Quantidade (padrão: 1)',
        type: 'number',
        required: false,
        default: 1,
      },
    ],
    permissions: [],
    rateLimit: { maxRequests: 2, windowMs: 30000, perUser: true },
    timeout: 10000,
    execute: async (context: CommandContext): Promise<CommandResult> => {
      const startTime = Date.now();
      const tenantId = context.tenantId;

      if (context.args.length === 0) {
        return {
          success: false,
          error: 'Use: `!comprar <id ou nome do produto> [quantidade]`\nExemplo: `!comprar VIP` ou `!comprar a1b2c3d4`',
          executionTime: Date.now() - startTime,
        };
      }

      if (!context.guildId) {
        return {
          success: false,
          error: 'Este comando só pode ser usado em um servidor.',
          executionTime: Date.now() - startTime,
        };
      }

      const productIdentifier = context.args[0];
      const quantity = context.args[1] ? parseInt(context.args[1], 10) : 1;

      if (isNaN(quantity) || quantity <= 0) {
        return {
          success: false,
          error: 'Quantidade inválida. Use um número maior que zero.',
          executionTime: Date.now() - startTime,
        };
      }

      try {
        // Find product by ID or name
        let product = await productService.getProduct(tenantId, productIdentifier);
        if (!product) {
          product = await productService.getProductByName(tenantId, productIdentifier);
        }
        // Try partial ID match
        if (!product) {
          const { products } = await productService.listProducts(tenantId, { inStock: true });
          product = products.find((p) =>
            p.id.startsWith(productIdentifier) ||
            p.name.toLowerCase().includes(productIdentifier.toLowerCase())
          ) || null;
        }

        if (!product) {
          return {
            success: false,
            error: `Produto "${productIdentifier}" não encontrado.\nUse \`!loja\` para ver os produtos disponíveis.`,
            executionTime: Date.now() - startTime,
          };
        }

        if (product.status !== 'active') {
          return {
            success: false,
            error: 'Este produto não está disponível para venda no momento.',
            executionTime: Date.now() - startTime,
          };
        }

        if (product.stock < quantity) {
          return {
            success: false,
            error: `Estoque insuficiente. Disponível: ${product.stock} unidade(s).`,
            executionTime: Date.now() - startTime,
          };
        }

        // Send "processing" message
        const processingMsg = await context.message.reply(
          `⏳ Processando sua compra de **${product.name}** (R$ ${(product.price * quantity).toFixed(2)})...`
        );

        // Create sale (this opens the ticket, generates Pix, etc.)
        const sale = await saleService.createSale(tenantId, {
          productId: product.id,
          userId: context.userId,
          userTag: context.message.author.tag,
          guildId: context.guildId,
          quantity,
        });

        // Edit processing message with success
        try {
          await processingMsg.edit(
            `✅ Compra iniciada! Acesse o ticket ${sale.ticketChannelId ? `<#${sale.ticketChannelId}>` : ''} para pagar via Pix.`
          );
        } catch {
          // If edit fails, send new message
          await context.message.reply(
            `✅ Compra iniciada! Acesse o ticket ${sale.ticketChannelId ? `<#${sale.ticketChannelId}>` : ''} para pagar via Pix.`
          );
        }

        return {
          success: true,
          executionTime: Date.now() - startTime,
        };
      } catch (error) {
        const errorMsg = error instanceof Error ? error.message : 'Erro ao processar compra';
        return {
          success: false,
          error: `❌ ${errorMsg}`,
          executionTime: Date.now() - startTime,
        };
      }
    },
  };
}
