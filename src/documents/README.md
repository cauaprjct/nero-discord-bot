# Document Analyzer Module

## Overview

The Document Analyzer module provides functionality for processing and analyzing various document formats including PDF, DOCX, XLSX, and CSV files. It integrates with the AI Service to provide intelligent document interpretation and querying capabilities.

## Features

- **Multi-format Support**: Process PDF, DOCX, XLSX, and CSV documents
- **Text Extraction**: Extract text content and metadata from documents
- **Size Validation**: Validate document size (max 25MB)
- **AI Integration**: Generate summaries and answer questions about document content
- **Caching**: Cache analyzed documents for efficient querying

## Supported Formats

| Format | Extension | Max Size | Status |
|--------|-----------|----------|--------|
| PDF    | .pdf      | 25MB     | ✅ Implemented |
| DOCX   | .docx     | 25MB     | ⚠️ Placeholder |
| XLSX   | .xlsx     | 25MB     | ⚠️ Placeholder |
| CSV    | .csv      | 25MB     | ✅ Implemented |

## Usage

```typescript
import { DocumentAnalyzer } from './documents';
import { AIService } from './ai';

// Initialize
const aiService = new AIService(geminiApiKey);
const documentAnalyzer = new DocumentAnalyzer(aiService);

// Analyze a document
const analysis = await documentAnalyzer.analyzeDocument(
  tenantId,
  'https://example.com/document.pdf',
  'pdf'
);

console.log('Document ID:', analysis.documentId);
console.log('Extracted Text:', analysis.text);
console.log('Summary:', analysis.summary);
console.log('Page Count:', analysis.pageCount);

// Query document content
const answer = await documentAnalyzer.queryDocument(
  tenantId,
  analysis.documentId,
  'What is the main topic of this document?'
);

console.log('Answer:', answer);
```

## Validation

Documents are validated before processing:

```typescript
const validation = await documentAnalyzer.validateDocument(
  'https://example.com/document.pdf',
  'pdf'
);

if (!validation.isValid) {
  console.error('Validation failed:', validation.error);
}
```

## Document Analysis Result

```typescript
interface DocumentAnalysis {
  documentId: string;        // Unique identifier for caching
  text: string;              // Extracted text content
  metadata: DocumentMetadata; // File metadata
  pageCount?: number;        // Number of pages (PDF only)
  summary?: string;          // AI-generated summary
  processingTime: number;    // Processing time in milliseconds
}
```

## Metadata Extraction

The analyzer extracts metadata when available:

```typescript
interface DocumentMetadata {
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
```

## Error Handling

The module handles various error scenarios:

- **Unsupported Format**: Returns descriptive error for unsupported file types
- **Size Limit Exceeded**: Rejects files larger than 25MB
- **Download Failures**: Handles network errors gracefully
- **Processing Errors**: Logs and throws errors with context

## Implementation Notes

### PDF Processing

PDF processing is fully implemented using the `pdf-parse` library:
- Extracts text content
- Extracts metadata (title, author, dates, etc.)
- Returns page count

### CSV Processing

CSV processing is implemented with native Node.js:
- Reads file as UTF-8 text
- Returns raw CSV content for AI interpretation

### DOCX and XLSX Processing

DOCX and XLSX processing are currently placeholders. To implement:

**For DOCX:**
```bash
npm install mammoth
```

**For XLSX:**
```bash
npm install xlsx
```

Then update the respective processing methods in `DocumentAnalyzer.ts`.

## Dependencies

- `pdf-parse`: PDF text extraction
- `@google/generative-ai`: AI integration for summaries and queries
- Node.js built-in modules: `fs`, `path`, `https`, `http`, `crypto`

## Future Enhancements

- [ ] Implement DOCX processing with mammoth or docx library
- [ ] Implement XLSX processing with xlsx or exceljs library
- [ ] Add support for more document formats (RTF, ODT, etc.)
- [ ] Implement document comparison functionality
- [ ] Add OCR for scanned PDFs
- [ ] Implement document chunking for large files
- [ ] Add support for password-protected documents
- [ ] Implement document conversion between formats
