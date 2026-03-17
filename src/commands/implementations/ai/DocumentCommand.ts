import { Command, CommandContext, CommandResult } from '../../interfaces/ICommandHandler';
import { IDocumentAnalyzer, DocumentType } from '../../../documents/interfaces/IDocumentAnalyzer';

/**
 * Document Command
 * Analyze a document (PDF, DOCX, XLSX, CSV)
 *
 * Requirements: 5.1, 8.1
 */
export class DocumentCommand {
  constructor(private documentAnalyzer: IDocumentAnalyzer) {}

  getCommand(): Command {
    return {
      name: 'document',
      description: 'Analyze a document (PDF, DOCX, XLSX, CSV)',
      aliases: ['doc', 'analyze-doc'],
      parameters: [
        {
          name: 'question',
          description: 'Optional question about the document',
          type: 'string',
          required: false,
        },
      ],
      permissions: [],
      timeout: 30000, // 30 seconds for document processing
      execute: async (context: CommandContext): Promise<CommandResult> => {
        const startTime = Date.now();

        // Check for document attachment
        const attachment = context.message.attachments.first();

        if (!attachment) {
          return {
            success: false,
            error: 'Please attach a document to analyze (PDF, DOCX, XLSX, or CSV)',
            executionTime: Date.now() - startTime,
          };
        }

        // Determine document type from extension
        const extension = attachment.name?.split('.').pop()?.toLowerCase();
        const typeMap: Record<string, DocumentType> = {
          pdf: 'pdf',
          docx: 'docx',
          xlsx: 'xlsx',
          xls: 'xlsx',
          csv: 'csv',
        };

        const documentType = extension ? typeMap[extension] : undefined;

        if (!documentType) {
          return {
            success: false,
            error: 'Unsupported document format. Please use PDF, DOCX, XLSX, or CSV',
            executionTime: Date.now() - startTime,
          };
        }

        // Validate document
        const validation = await this.documentAnalyzer.validateDocument(
          attachment.url,
          documentType
        );

        if (!validation.isValid) {
          return {
            success: false,
            error: validation.error || 'Invalid document format or size (max 25MB)',
            executionTime: Date.now() - startTime,
          };
        }

        try {
          // Analyze document
          const analysis = await this.documentAnalyzer.analyzeDocument(
            context.tenantId,
            attachment.url,
            documentType
          );

          const question = context.args.join(' ');

          let response: string;

          if (question) {
            // Answer specific question about the document
            const answer = await this.documentAnalyzer.queryDocument(
              context.tenantId,
              analysis.documentId,
              question
            );

            response = [
              '📄 **Document Analysis**',
              '',
              `**Question:** ${question}`,
              '',
              `**Answer:** ${answer}`,
              '',
              `_Document: ${analysis.metadata.fileName}_`,
              `_Pages: ${analysis.pageCount || 'N/A'}_`,
            ].join('\n');
          } else {
            // Provide summary
            let summary = analysis.summary || 'No summary available';
            if (summary.length > 1500) {
              summary = summary.substring(0, 1500) + '...';
            }

            response = [
              '📄 **Document Analysis**',
              '',
              `**File:** ${analysis.metadata.fileName}`,
              `**Type:** ${analysis.metadata.fileType.toUpperCase()}`,
              `**Size:** ${Math.round(analysis.metadata.fileSize / 1024)} KB`,
              analysis.pageCount ? `**Pages:** ${analysis.pageCount}` : '',
              '',
              '**Summary:**',
              summary,
              '',
              `_Processing time: ${analysis.processingTime}ms_`,
              '',
              '💡 Use `!document <question>` with the same file to ask specific questions',
            ]
              .filter(Boolean)
              .join('\n');
          }

          return {
            success: true,
            response,
            executionTime: Date.now() - startTime,
          };
        } catch (error) {
          return {
            success: false,
            error: 'Failed to analyze document. Please try again later.',
            executionTime: Date.now() - startTime,
          };
        }
      },
    };
  }
}
