import {
  IDocumentAnalyzer,
  DocumentType,
  DocumentAnalysis,
  DocumentValidation,
  DocumentMetadata,
} from './interfaces/IDocumentAnalyzer';
import { TenantId } from '../types';
import { IAIService } from '../ai/interfaces/IAIService';
import logger from '../utils/logger';
import * as path from 'path';
import * as https from 'https';
import * as http from 'http';
import { randomUUID } from 'crypto';

// Import document processing libraries
// eslint-disable-next-line @typescript-eslint/no-var-requires
const pdfParse = require('pdf-parse') as (buffer: Buffer) => Promise<{
  text: string;
  numpages: number;
  info: Record<string, unknown>;
}>;

/**
 * DocumentAnalyzer implementation
 * Processes PDF, DOCX, XLSX, and CSV documents
 */
export class DocumentAnalyzer implements IDocumentAnalyzer {
  private readonly MAX_FILE_SIZE = 25 * 1024 * 1024; // 25MB
  private readonly SUPPORTED_TYPES: DocumentType[] = ['pdf', 'docx', 'xlsx', 'csv'];
  private documentCache: Map<string, DocumentAnalysis> = new Map();

  constructor(private aiService: IAIService) {}

  /**
   * Analyze a document and extract content
   */
  async analyzeDocument(
    tenantId: TenantId,
    fileUrl: string,
    fileType: DocumentType
  ): Promise<DocumentAnalysis> {
    const startTime = Date.now();

    try {
      logger.info('Starting document analysis', {
        tenantId,
        fileUrl,
        fileType,
      });

      // Validate document
      const validation = await this.validateDocument(fileUrl, fileType);
      if (!validation.isValid) {
        throw new Error(validation.error || 'Document validation failed');
      }

      // Download document
      const buffer = await this.downloadFile(fileUrl);

      // Extract text based on file type
      let text: string;
      let metadata: DocumentMetadata;
      let pageCount: number | undefined;

      switch (fileType) {
        case 'pdf':
          ({ text, metadata, pageCount } = await this.processPDF(buffer, fileUrl));
          break;
        case 'docx':
          ({ text, metadata } = await this.processDOCX(buffer, fileUrl));
          break;
        case 'xlsx':
          ({ text, metadata } = await this.processXLSX(buffer, fileUrl));
          break;
        case 'csv':
          ({ text, metadata } = await this.processCSV(buffer, fileUrl));
          break;
        default:
          throw new Error(`Unsupported file type: ${fileType}`);
      }

      // Generate summary using AI
      const summary = await this.generateSummary(tenantId, text);

      const documentId = randomUUID();
      const processingTime = Date.now() - startTime;

      const analysis: DocumentAnalysis = {
        documentId,
        text,
        metadata,
        pageCount,
        summary,
        processingTime,
      };

      // Cache the analysis
      this.documentCache.set(documentId, analysis);

      logger.info('Document analysis completed', {
        tenantId,
        documentId,
        processingTime,
      });

      return analysis;
    } catch (error) {
      logger.error('Document analysis failed', {
        tenantId,
        fileUrl,
        error: error instanceof Error ? error.message : 'Unknown error',
      });
      throw error;
    }
  }

  /**
   * Query document content using AI
   */
  async queryDocument(tenantId: TenantId, documentId: string, question: string): Promise<string> {
    try {
      const analysis = this.documentCache.get(documentId);
      if (!analysis) {
        throw new Error('Document not found in cache');
      }

      const prompt = `Based on the following document content, please answer this question: ${question}\n\nDocument content:\n${analysis.text.substring(0, 10000)}`;

      const response = await this.aiService.processText(tenantId, prompt);
      return response.text;
    } catch (error) {
      logger.error('Document query failed', {
        tenantId,
        documentId,
        question,
        error: error instanceof Error ? error.message : 'Unknown error',
      });
      throw error;
    }
  }

  /**
   * Validate document format and size
   */
  async validateDocument(fileUrl: string, fileType: DocumentType): Promise<DocumentValidation> {
    try {
      // Check if file type is supported
      if (!this.SUPPORTED_TYPES.includes(fileType)) {
        return {
          isValid: false,
          error: `Unsupported file type: ${fileType}. Supported types: ${this.SUPPORTED_TYPES.join(', ')}`,
        };
      }

      // Get file size
      const size = await this.getFileSize(fileUrl);

      // Check file size
      if (size > this.MAX_FILE_SIZE) {
        return {
          isValid: false,
          format: fileType,
          size,
          error: `File size (${(size / 1024 / 1024).toFixed(2)}MB) exceeds maximum allowed size (${this.MAX_FILE_SIZE / 1024 / 1024}MB)`,
        };
      }

      return {
        isValid: true,
        format: fileType,
        size,
      };
    } catch (error) {
      return {
        isValid: false,
        error: error instanceof Error ? error.message : 'Validation failed',
      };
    }
  }

  /**
   * Process PDF document
   */
  private async processPDF(
    buffer: Buffer,
    fileUrl: string
  ): Promise<{ text: string; metadata: DocumentMetadata; pageCount: number }> {
    try {
      const data = await pdfParse(buffer);

      const metadata: DocumentMetadata = {
        fileName: path.basename(fileUrl),
        fileType: 'pdf',
        fileSize: buffer.length,
        title: data.info?.Title as string | undefined,
        author: data.info?.Author as string | undefined,
        subject: data.info?.Subject as string | undefined,
        keywords: data.info?.Keywords ? [String(data.info.Keywords)] : undefined,
        createdAt: data.info?.CreationDate ? new Date(String(data.info.CreationDate)) : undefined,
        modifiedAt: data.info?.ModDate ? new Date(String(data.info.ModDate)) : undefined,
      };

      return {
        text: data.text,
        metadata,
        pageCount: data.numpages,
      };
    } catch (error) {
      throw new Error(
        `PDF processing failed: ${error instanceof Error ? error.message : 'Unknown error'}`
      );
    }
  }

  /**
   * Process DOCX document
   */
  private async processDOCX(
    buffer: Buffer,
    fileUrl: string
  ): Promise<{ text: string; metadata: DocumentMetadata }> {
    // For now, return a placeholder implementation
    // In production, you would use a library like 'mammoth' or 'docx'
    const metadata: DocumentMetadata = {
      fileName: path.basename(fileUrl),
      fileType: 'docx',
      fileSize: buffer.length,
    };

    // Placeholder: In production, extract actual text from DOCX
    const text =
      'DOCX processing not yet implemented. Please install and configure a DOCX parser library.';

    return { text, metadata };
  }

  /**
   * Process XLSX document
   */
  private async processXLSX(
    buffer: Buffer,
    fileUrl: string
  ): Promise<{ text: string; metadata: DocumentMetadata }> {
    // For now, return a placeholder implementation
    // In production, you would use a library like 'xlsx' or 'exceljs'
    const metadata: DocumentMetadata = {
      fileName: path.basename(fileUrl),
      fileType: 'xlsx',
      fileSize: buffer.length,
    };

    // Placeholder: In production, extract actual data from XLSX
    const text =
      'XLSX processing not yet implemented. Please install and configure an XLSX parser library.';

    return { text, metadata };
  }

  /**
   * Process CSV document
   */
  private async processCSV(
    buffer: Buffer,
    fileUrl: string
  ): Promise<{ text: string; metadata: DocumentMetadata }> {
    try {
      const text = buffer.toString('utf-8');

      const metadata: DocumentMetadata = {
        fileName: path.basename(fileUrl),
        fileType: 'csv',
        fileSize: buffer.length,
      };

      return { text, metadata };
    } catch (error) {
      throw new Error(
        `CSV processing failed: ${error instanceof Error ? error.message : 'Unknown error'}`
      );
    }
  }

  /**
   * Generate summary using AI
   */
  private async generateSummary(tenantId: TenantId, text: string): Promise<string> {
    try {
      // Limit text length for summary generation
      const truncatedText = text.substring(0, 5000);
      const prompt = `Please provide a concise summary of the following document:\n\n${truncatedText}`;

      const response = await this.aiService.processText(tenantId, prompt);
      return response.text;
    } catch (error) {
      logger.warn('Summary generation failed', {
        tenantId,
        error: error instanceof Error ? error.message : 'Unknown error',
      });
      return 'Summary generation failed';
    }
  }

  /**
   * Download file from URL
   */
  private async downloadFile(fileUrl: string): Promise<Buffer> {
    return new Promise((resolve, reject) => {
      const client = fileUrl.startsWith('https') ? https : http;

      client
        .get(fileUrl, (response) => {
          if (response.statusCode !== 200) {
            reject(new Error(`Failed to download file: HTTP ${response.statusCode}`));
            return;
          }

          const chunks: Buffer[] = [];
          response.on('data', (chunk) => chunks.push(chunk));
          response.on('end', () => resolve(Buffer.concat(chunks)));
          response.on('error', reject);
        })
        .on('error', reject);
    });
  }

  /**
   * Get file size from URL
   */
  private async getFileSize(fileUrl: string): Promise<number> {
    return new Promise((resolve, reject) => {
      const client = fileUrl.startsWith('https') ? https : http;

      client
        .get(fileUrl, { method: 'HEAD' }, (response) => {
          const contentLength = response.headers['content-length'];
          if (contentLength) {
            resolve(parseInt(contentLength, 10));
          } else {
            reject(new Error('Content-Length header not found'));
          }
        })
        .on('error', reject);
    });
  }
}
