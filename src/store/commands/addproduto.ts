import { EmbedBuilder } from 'discord.js';
import { Command, CommandContext, CommandResult } from '../../commands/interfaces/ICommandHandler';
import { ProductService } from '../product.service';
import { ProductType } from '../types';

/**
 * !addproduto Command (Admin)
 *
 * Adds a new product to the store catalog.
 *
 * Usage:
 *   !addproduto <nome> <preço> <estoque> <tipo> <conteúdo>
 *
 * Types: text, file, role, webhook
 *
 * Examples:
 *   !addproduto "VIP Mensal" 15.00 100 role 1234567890
 *   !addproduto "Chave Steam" 25.00 50 text XXXXX-XXXXX-XXXXX
 *   !addproduto "Pack Premium" 30.00 10 file https://example.com/pack.zip
 */
export function createAddProdutoCommand(productService: ProductService): Command {
  return {
    name: 'addproduto',
    description: 'Adicionar um produto à loja (Admin)',
    aliases: ['addproduct', 'novoproduto', 'criarproduto'],
    parameters: [
      { name: 'nome', description: 'Nome do produto (use aspas para nomes com espaço)', type: 'string', required: true },
      { name: 'preco', description: 'Preço em reais (ex: 15.00)', type: 'number', required: true },
      { name: 'estoque', description: 'Quantidade em estoque', type: 'number', required: true },
      { name: 'tipo', description: 'Tipo: text, file, role, webhook', type: 'string', required: true },
      { name: 'conteudo', description: 'Conteúdo de entrega (código, URL, roleId, etc)', type: 'string', required: true },
    ],
    permissions: [{ resource: 'store', action: 'manage' }],
    rateLimit: { maxRequests: 10, windowMs: 60000, perUser: true },
    timeout: 10000,
    execute: async (context: CommandContext): Promise<CommandResult> => {
      const startTime = Date.now();
      const tenantId = context.tenantId;

      // Check admin permission
      if (!context.message.member?.permissions.has('Administrator')) {
        return {
          success: false,
          error: 'Apenas administradores podem adicionar produtos.',
          executionTime: Date.now() - startTime,
        };
      }

      // Parse arguments (support quoted strings for product name)
      const parsed = parseAddProductArgs(context.args);
      if (!parsed) {
        return {
          success: false,
          error: [
            '**Uso:** `!addproduto <nome> <preço> <estoque> <tipo> <conteúdo>`',
            '',
            '**Tipos disponíveis:**',
            '• `text` — Código, senha, chave (conteúdo = o texto a entregar)',
            '• `file` — Arquivo (conteúdo = URL do arquivo)',
            '• `role` — Cargo Discord (conteúdo = ID do cargo)',
            '• `webhook` — Webhook externo (conteúdo = URL do webhook)',
            '',
            '**Exemplos:**',
            '`!addproduto "VIP Mensal" 15.00 100 role 1234567890123456`',
            '`!addproduto "Key Steam" 25.00 50 text XXXXX-XXXXX-XXXXX`',
            '`!addproduto "Pack" 30.00 10 file https://exemplo.com/pack.zip`',
          ].join('\n'),
          executionTime: Date.now() - startTime,
        };
      }

      const { name, price, stock, type, content } = parsed;

      // Validate type
      if (!Object.values(ProductType).includes(type as ProductType)) {
        return {
          success: false,
          error: `Tipo inválido: "${type}". Use: text, file, role, webhook`,
          executionTime: Date.now() - startTime,
        };
      }

      // Build delivery data based on type
      const deliveryData = buildDeliveryData(type as ProductType, content);

      try {
        const product = await productService.createProduct(tenantId, {
          name,
          description: `Produto ${name}`,
          price,
          stock,
          type: type as ProductType,
          deliveryData,
        });

        const embed = new EmbedBuilder()
          .setTitle('✅ Produto Adicionado!')
          .addFields(
            { name: '📦 Nome', value: product.name, inline: true },
            { name: '💰 Preço', value: `R$ ${product.price.toFixed(2)}`, inline: true },
            { name: '📊 Estoque', value: product.stock.toString(), inline: true },
            { name: '🏷️ Tipo', value: product.type, inline: true },
            { name: '🔑 ID', value: `\`${product.id.substring(0, 8)}\``, inline: true },
          )
          .setColor(0x00ff00)
          .setTimestamp()
          .setFooter({ text: 'Nero Bot • Gestão de Produtos' });

        await context.message.reply({ embeds: [embed] });

        return {
          success: true,
          executionTime: Date.now() - startTime,
        };
      } catch (error) {
        const errorMsg = error instanceof Error ? error.message : 'Erro ao criar produto';
        return {
          success: false,
          error: errorMsg,
          executionTime: Date.now() - startTime,
        };
      }
    },
  };
}

/**
 * Parse arguments supporting quoted strings for product names with spaces.
 * Example: "VIP Mensal" 15.00 100 role 1234567890
 */
function parseAddProductArgs(
  args: string[]
): { name: string; price: number; stock: number; type: string; content: string } | null {
  if (args.length < 5) return null;

  const fullArg = args.join(' ');
  let name: string;
  let remaining: string;

  // Check for quoted name
  if (fullArg.startsWith('"')) {
    const closeQuote = fullArg.indexOf('"', 1);
    if (closeQuote === -1) return null;
    name = fullArg.substring(1, closeQuote);
    remaining = fullArg.substring(closeQuote + 1).trim();
  } else {
    name = args[0];
    remaining = args.slice(1).join(' ');
  }

  const parts = remaining.split(/\s+/);
  if (parts.length < 4) return null;

  const price = parseFloat(parts[0]);
  const stock = parseInt(parts[1], 10);
  const type = parts[2].toLowerCase();
  const content = parts.slice(3).join(' ');

  if (isNaN(price) || price <= 0) return null;
  if (isNaN(stock) || stock < 0) return null;
  if (!content) return null;

  return { name, price, stock, type, content };
}

function buildDeliveryData(type: ProductType, content: string): Record<string, unknown> {
  switch (type) {
    case ProductType.TEXT:
      return { content };
    case ProductType.FILE:
      return { fileUrl: content, fileName: content.split('/').pop() || 'arquivo' };
    case ProductType.ROLE:
      return { roleId: content };
    case ProductType.WEBHOOK:
      return { webhookUrl: content };
    default:
      return { content };
  }
}
