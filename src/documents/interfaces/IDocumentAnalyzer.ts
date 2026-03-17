import { TenantId } from '../../types';

/**
 * Interface for Document Analyzer
 * Handles processing and analysis of various document formats
 */
export interface IDocumentAnalyzer {
  /**
   * Analyze a document and extract content
   * @param tenantId - Tenant identifier
   * @param fileUrl - URL of the document to analyze
   * @param fileType - Type of the document
   * @returns Document analysis result
   */
  analyzeDocument(
    tenantId: TenantId,
    fileUrl: string,
    fileType: DocumentType
  ): Promise<DocumentAnalysis>;

  /**
   * Query document content using AI
   * @param tenantId - Tenant identifier
   * @param documentId - Document identifier
   * @param question - Question to ask about the document
   * @returns AI-generated answer
   */
  queryDocument(tenantId: TenantId, documentId: string, question: string): Promise<string>;

  /**
   * Validate document format and size
   * @param fileUrl - URL of the document to validate
   * @param fileType - Expected document type
   * @returns Validation result
   */
  validateDocument(fileUrl: string, fileType: DocumentType): Promise<DocumentValidation>;
}

/**
 * Supported document types
 */
export type DocumentType = 'pdf' | 'docx' | 'xlsx' | 'csv';

/**
 * Document analysis result
 */
export interface DocumentAnalysis {
  documentId: string;
  text: string;
  metadata: DocumentMetadata;
  pageCount?: number;
  summary?: string;
  processingTime: number;
}

/**
 * Document metadata
 */
export interface DocumentMetadata {
  fileName: string;
  fileType: DocumentType;
  fileSize: number;
  createdAt?: Date;
  modifiedAt?: Date;
  author?: string;
  title?: string;
  subject?: string;
  keywords?: string[];
}

/**
 * Document validation result
 */
export interface DocumentValidation {
  isValid: boolean;
  format?: DocumentType;
  size?: number;
  error?: string;
}
