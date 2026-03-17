import { Message, EmbedBuilder } from 'discord.js';
import logger from '../utils/logger';
import { TenantId } from '../types';
import { SaleStatus } from './types';
import { SaleService } from './sale.service';
import { ProductService } from './product.service';

/**
 * AI Sales Service
 *
 * Uses the existing Gemini AI integration to act as an automatic
 * sales assistant inside purchase ticket channels.
 *
 * While the buyer waits for payment confirmation, the AI:
 * - Answers product questions
 * - Explains how to pay via Pix
 * - Provides usage instructions
 * - Keeps the buyer engaged (reduces cancellations)
 *
 * This is a UNIQUE differentiator on GGMax — no other bot does this.
 */
export class AISalesService {
  private saleService: SaleService;
  private productService: ProductService;
  private enabled: Map<TenantId, boolean> = new Map();

  // Cooldown to avoid spam (1 response per 5 seconds per channel)
  private cooldowns: Map<string, number> = new Map();
  private readonly COOLDOWN_MS = 5000;

  // Conversation history per channel (lightweight, not using full AI context)
  private channelHistory: Map<string, Array<{ role: string; content: string }>> = new Map();
  private readonly MAX_HISTORY = 10;

  constructor(saleService: SaleService, productService: ProductService) {
    this.saleService = saleService;
    this.productService = productService;
  }

  setEnabled(tenantId: TenantId, enabled: boolean): void {
    this.enabled.set(tenantId, enabled);
  }

  isEnabled(tenantId: TenantId): boolean {
    return this.enabled.get(tenantId) ?? true;
  }

  // ─── Handle Message in Sale Ticket ─────────────────────────────────────────

  /**
   * Called for every message in a sale ticket channel.
   * Determines if AI should respond and generates contextual response.
   */
  async handleTicketMessage(tenantId: TenantId, message: Message): Promise<void> {
    // Skip if disabled, bot messages, or system messages
    if (!this.isEnabled(tenantId)) return;
    if (message.author.bot) return;
    if (!message.guild) return;

    // Check if this channel is a sale ticket
    const sale = await this.saleService.getSaleByTicketChannel(message.channel.id);
    if (!sale) return;

    // Only respond while awaiting payment
    if (sale.saleStatus !== SaleStatus.AWAITING_PAYMENT) return;

    // Check cooldown
    if (this.isOnCooldown(message.channel.id)) return;
    this.setCooldown(message.channel.id);

    try {
      const product = await this.productService.getProduct(tenantId, sale.productId);
      if (!product) return;

      const response = await this.generateResponse(
        tenantId,
        message.content,
        message.channel.id,
        {
          productName: product.name,
          productDescription: product.description,
          productPrice: product.price,
          saleAmount: sale.amount,
          buyerName: message.author.displayName || message.author.username,
        }
      );

      if (response) {
        await message.reply({
          embeds: [
            new EmbedBuilder()
              .setDescription(response)
              .setColor(0x9966ff)
              .setFooter({ text: '🤖 Nero AI • Assistente de Vendas' }),
          ],
        });
      }
    } catch (error) {
      logger.warn('AI sales response failed', {
        tenantId,
        channelId: message.channel.id,
        error,
      });
    }
  }

  // ─── Response Generation ───────────────────────────────────────────────────

  private async generateResponse(
    tenantId: TenantId,
    userMessage: string,
    channelId: string,
    context: {
      productName: string;
      productDescription: string;
      productPrice: number;
      saleAmount: number;
      buyerName: string;
    }
  ): Promise<string | null> {
    // Skip very short messages or commands
    if (userMessage.length < 3) return null;
    if (userMessage.startsWith('!')) return null;

    // Build conversation history
    const history = this.getHistory(channelId);
    history.push({ role: 'user', content: userMessage });

    const systemPrompt = this.buildSalesPrompt(context);

    try {
      // Use dynamic import to avoid circular dependency with AIService
      const { GoogleGenerativeAI } = await import('@google/generative-ai');
      const config = await import('../config');
      const apiKey = config.default.gemini.apiKey;

      if (!apiKey) {
        logger.debug('Gemini API key not configured, skipping AI sales response');
        return null;
      }

      const genAI = new GoogleGenerativeAI(apiKey);
      const model = genAI.getGenerativeModel({ model: 'gemini-2.0-flash-exp' });

      const chatHistory = history.slice(-this.MAX_HISTORY).map((msg) => ({
        role: msg.role as 'user' | 'model',
        parts: [{ text: msg.content }],
      }));

      // Remove the last user message from history (it goes as the prompt)
      const previousMessages = chatHistory.slice(0, -1);

      const chat = model.startChat({
        history: previousMessages.length > 0 ? previousMessages : undefined,
      });

      const fullPrompt = `${systemPrompt}\n\nMensagem do cliente: "${userMessage}"`;
      const result = await chat.sendMessage(fullPrompt);
      const responseText = result.response.text();

      // Trim response to Discord-friendly length
      const trimmedResponse = responseText.length > 1500
        ? responseText.substring(0, 1497) + '...'
        : responseText;

      // Save to history
      history.push({ role: 'model', content: trimmedResponse });
      this.setHistory(channelId, history);

      return trimmedResponse;
    } catch (error) {
      logger.error('AI sales generation failed', { tenantId, channelId, error });
      return null;
    }
  }

  // ─── System Prompt ─────────────────────────────────────────────────────────

  private buildSalesPrompt(context: {
    productName: string;
    productDescription: string;
    productPrice: number;
    saleAmount: number;
    buyerName: string;
  }): string {
    return `Você é o assistente de vendas do Nero Bot em um servidor Discord brasileiro.

CONTEXTO DA VENDA:
- Produto: ${context.productName}
- Descrição: ${context.productDescription}
- Valor: R$ ${context.saleAmount.toFixed(2)}
- Comprador: ${context.buyerName}
- Status: Aguardando pagamento via Pix

SUAS REGRAS:
1. Responda SEMPRE em português brasileiro, de forma amigável e profissional
2. Seja BREVE (máximo 3 frases por resposta)
3. Se perguntarem sobre o produto, use a descrição acima
4. Se perguntarem "quanto tempo demora", diga que o Pix é confirmado em até 2 minutos
5. Se perguntarem "como pagar", explique para escanear o QR Code ou copiar o código Pix
6. Se perguntarem sobre cancelamento, diga que podem clicar no botão "Cancelar Compra"
7. Se perguntarem sobre reembolso, diga que após o pagamento a entrega é automática e instantânea
8. NÃO invente informações sobre o produto que não estejam na descrição
9. NÃO fale sobre outros produtos ou promoções
10. Se a mensagem não for uma pergunta, responda de forma simpática e curta
11. Use emojis moderadamente (1-2 por mensagem)
12. NUNCA mencione que você é uma IA — aja como um atendente real`;
  }

  // ─── History Management ────────────────────────────────────────────────────

  private getHistory(channelId: string): Array<{ role: string; content: string }> {
    return this.channelHistory.get(channelId) || [];
  }

  private setHistory(channelId: string, history: Array<{ role: string; content: string }>): void {
    // Keep only last N messages
    if (history.length > this.MAX_HISTORY) {
      history = history.slice(-this.MAX_HISTORY);
    }
    this.channelHistory.set(channelId, history);
  }

  clearHistory(channelId: string): void {
    this.channelHistory.delete(channelId);
    this.cooldowns.delete(channelId);
  }

  // ─── Cooldown ──────────────────────────────────────────────────────────────

  private isOnCooldown(channelId: string): boolean {
    const lastTime = this.cooldowns.get(channelId) || 0;
    return Date.now() - lastTime < this.COOLDOWN_MS;
  }

  private setCooldown(channelId: string): void {
    this.cooldowns.set(channelId, Date.now());
  }

  // ─── Cleanup ───────────────────────────────────────────────────────────────

  shutdown(): void {
    this.channelHistory.clear();
    this.cooldowns.clear();
  }
}
