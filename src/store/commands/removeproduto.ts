import { EmbedBuilder } from 'discord.js';
import { Command, CommandContext, CommandResult } from '../../commands/interfaces/ICommandHandler';
import { ProductService } from '../product.service';

/**
 * !removeproduto Command (Admin)
 *
 * Removes or deactivates a product from the store.
 *
 * Usage: !removeproduto <id ou nome>
 */
export function createRemoveProdutoCommand(productService: ProductService): Command {
  return {
    name: 'removeproduto',
    description: 'Remover um produto da loja (Admin)',
    aliases: ['removeproduct', 'delproduto', 'deletarproduto'],
    parameters: [
      {
        name: 'produto',
        description: 'ID ou nome do produto a remover',
        type: 'string',
        required: true,
      },
    ],
    permissions: [{ resource: 'store', action: 'manage' }],
    rateLimit: { maxRequests: 5, windowMs: 30000, perUser: true },
    timeout: 10000,
    execute: async (context: CommandContext): Promise<CommandResult> => {
      const startTime = Date.now();
      const tenantId = context.tenantId;

      if (!context.message.member?.permissions.has('Administrator')) {
        return {
          success: false,
          error: 'Apenas administradores podem remover produtos.',
          executionTime: Date.now() - startTime,
        };
      }

      if (context.args.length === 0) {
        return {
          success: false,
          error: 'Use: `!removeproduto <id ou nome do produto>`',
          executionTime: Date.now() - startTime,
        };
      }

      const identifier = context.args.join(' ');

      try {
        // Find product by ID or name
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

        // Try to delete; if there are active sales, deactivate instead
        try {
          await productService.deleteProduct(tenantId, product.id);

          const embed = new EmbedBuilder()
            .setTitle('🗑️ Produto Removido')
            .setDescription(`O produto **${product.name}** foi removido permanentemente.`)
            .addFields(
              { name: 'ID', value: `\`${product.id.substring(0, 8)}\``, inline: true },
              { name: 'Preço', value: `R$ ${product.price.toFixed(2)}`, inline: true },
            )
            .setColor(0xff0000)
            .setTimestamp()
            .setFooter({ text: 'Nero Bot • Gestão de Produtos' });

          await context.message.reply({ embeds: [embed] });
        } catch (deleteError) {
          // If delete fails (active sales), deactivate instead
          await productService.updateProduct(tenantId, product.id, { status: 'inactive' as never });

          const embed = new EmbedBuilder()
            .setTitle('⚠️ Produto Desativado')
            .setDescription(
              `O produto **${product.name}** foi **desativado** (não removido) porque tem vendas ativas.\n` +
              'Ele não aparecerá mais na loja.'
            )
            .setColor(0xff6600)
            .setTimestamp()
            .setFooter({ text: 'Nero Bot • Gestão de Produtos' });

          await context.message.reply({ embeds: [embed] });
        }

        return {
          success: true,
          executionTime: Date.now() - startTime,
        };
      } catch (error) {
        const errorMsg = error instanceof Error ? error.message : 'Erro ao remover produto';
        return {
          success: false,
          error: errorMsg,
          executionTime: Date.now() - startTime,
        };
      }
    },
  };
}
