import { CommandHandler } from '../commands/CommandHandler';
import { TenantId } from '../types';
import logger from '../utils/logger';
import { ProductService } from './product.service';
import { StockService } from './stock.service';
import { SaleService } from './sale.service';
import { createLojaCommand } from './commands/loja';
import { createComprarCommand } from './commands/comprar';
import { createAddProdutoCommand } from './commands/addproduto';
import { createRemoveProdutoCommand } from './commands/removeproduto';
import { createEstoqueCommand } from './commands/estoque';
import { createVendasCommand } from './commands/vendas';

/**
 * Register all store commands for a tenant.
 */
export function registerStoreCommands(
  handler: CommandHandler,
  tenantId: TenantId,
  productService: ProductService,
  stockService: StockService,
  saleService: SaleService
): void {
  const commands = [
    createLojaCommand(productService),
    createComprarCommand(saleService, productService),
    createAddProdutoCommand(productService),
    createRemoveProdutoCommand(productService),
    createEstoqueCommand(productService, stockService),
    createVendasCommand(saleService),
  ];

  let registered = 0;
  for (const cmd of commands) {
    try {
      handler.registerCommand(tenantId, cmd);
      registered++;
    } catch (error) {
      logger.warn('Failed to register store command', { command: cmd.name, error });
    }
  }

  logger.info(`Registered ${registered}/${commands.length} store commands`, { tenantId });
}
