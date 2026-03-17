import { EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } from 'discord.js';
import { Command, CommandContext, CommandResult } from '../../commands/interfaces/ICommandHandler';
import { ProductService } from '../product.service';
import { ProductStatus } from '../types';

/**
 * !loja Command
 *
 * Displays the product catalog with embeds and buy buttons.
 * Supports optional category filter: !loja [categoria]
 */
export function createLojaCommand(productService: ProductService): Command {
  return {
    name: 'loja',
    description: 'Exibe o catálogo de produtos disponíveis',
    aliases: ['shop', 'store', 'produtos'],
    parameters: [
      {
        name: 'categoria',
        description: 'Filtrar por categoria (opcional)',
        type: 'string',
        required: false,
      },
    ],
    permissions: [],
    rateLimit: { maxRequests: 3, windowMs: 10000, perUser: true },
    timeout: 10000,
    execute: async (context: CommandContext): Promise<CommandResult> => {
      const startTime = Date.now();
      const tenantId = context.tenantId;
      const category = context.args[0] || undefined;

      try {
        let products;

        if (category) {
          const result = await productService.listProducts(tenantId, {
            status: ProductStatus.ACTIVE,
            category,
            inStock: true,
          });
          products = result.products;
        } else {
          products = await productService.listActiveProducts(tenantId);
        }

        if (products.length === 0) {
          const noProductsEmbed = new EmbedBuilder()
            .setTitle('🛒 Loja')
            .setDescription(
              category
                ? `Nenhum produto encontrado na categoria **${category}**.`
                : 'Nenhum produto disponível no momento.'
            )
            .setColor(0xff6600)
            .setTimestamp()
            .setFooter({ text: 'Nero Bot • Loja' });

          await context.message.reply({ embeds: [noProductsEmbed] });

          return {
            success: true,
            executionTime: Date.now() - startTime,
          };
        }

        // Group products by category
        const grouped = new Map<string, typeof products>();
        for (const product of products) {
          const cat = product.category || 'Geral';
          if (!grouped.has(cat)) grouped.set(cat, []);
          grouped.get(cat)!.push(product);
        }

        // Build catalog embeds (max 10 embeds per message)
        const embeds: EmbedBuilder[] = [];
        const components: ActionRowBuilder<ButtonBuilder>[] = [];

        // Header embed
        const headerEmbed = new EmbedBuilder()
          .setTitle('🛒 Loja')
          .setDescription(
            `**${products.length} produto(s) disponível(is)**\n\n` +
            'Clique em **Comprar** ou use `!comprar <id>` para iniciar uma compra.'
          )
          .setColor(0x00bfff)
          .setTimestamp()
          .setFooter({ text: 'Nero Bot • Loja Automatizada' });

        if (category) {
          headerEmbed.setDescription(
            `📂 Categoria: **${category}**\n\n` +
            `**${products.length} produto(s)** encontrado(s)`
          );
        }

        embeds.push(headerEmbed);

        // Product embeds (max 4 per category to stay within Discord limits)
        let productIndex = 0;
        for (const [cat, catProducts] of grouped) {
          const fields = catProducts.slice(0, 8).map((p) => ({
            name: `${getTypeEmoji(p.type)} ${p.name}`,
            value: [
              `💰 **R$ ${p.price.toFixed(2)}**`,
              `📦 Estoque: ${p.stock}`,
              p.description.length > 80
                ? p.description.substring(0, 77) + '...'
                : p.description,
              `\`ID: ${p.id.substring(0, 8)}\``,
            ].join('\n'),
            inline: true,
          }));

          const categoryEmbed = new EmbedBuilder()
            .setTitle(`📂 ${cat}`)
            .addFields(fields)
            .setColor(0x9966ff);

          embeds.push(categoryEmbed);

          // Buy buttons for each product (max 5 buttons per row)
          const buttonRow = new ActionRowBuilder<ButtonBuilder>();
          for (const product of catProducts.slice(0, 5)) {
            buttonRow.addComponents(
              new ButtonBuilder()
                .setCustomId(`buy_product:${product.id}`)
                .setLabel(`Comprar ${product.name.substring(0, 20)}`)
                .setEmoji('🛒')
                .setStyle(ButtonStyle.Success)
            );
            productIndex++;
          }

          if (buttonRow.components.length > 0) {
            components.push(buttonRow);
          }
        }

        // Categories button if no filter
        if (!category) {
          const categories = await productService.getCategories(tenantId);
          if (categories.length > 1) {
            const catInfo = categories.map((c) => `\`!loja ${c}\``).join(' • ');
            embeds[0].addFields({
              name: '📂 Categorias',
              value: catInfo,
            });
          }
        }

        // Send (Discord limits: 10 embeds, 5 action rows)
        await context.message.reply({
          embeds: embeds.slice(0, 10),
          components: components.slice(0, 5),
        });

        return {
          success: true,
          executionTime: Date.now() - startTime,
        };
      } catch (error) {
        const errorMsg = error instanceof Error ? error.message : 'Erro ao carregar loja';
        return {
          success: false,
          error: errorMsg,
          executionTime: Date.now() - startTime,
        };
      }
    },
  };
}

function getTypeEmoji(type: string): string {
  switch (type) {
    case 'text': return '🔑';
    case 'file': return '📁';
    case 'role': return '🏷️';
    case 'webhook': return '🔗';
    default: return '📦';
  }
}
