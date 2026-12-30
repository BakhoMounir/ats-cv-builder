import type { CVDraft } from '../model/types';

export const MAX_IMPORT_FILE_BYTES = 10 * 1024 * 1024; // 10 MB
export const MAX_IMPORT_FILE_LABEL = '10 MB';

export type ImportErrorCode =
  | 'UNSUPPORTED_TYPE'
  | 'FILE_TOO_LARGE'
  | 'EMPTY_FILE'
  | 'PASSWORD_PROTECTED'
  | 'SCANNED_PDF'
  | 'MALFORMED_FILE'
  | 'EXTRACTION_FAILED';

export class ImportExtractionError extends Error {
  readonly code: ImportErrorCode;

  constructor(code: ImportErrorCode, message: string) {
    super(message);
    this.name = 'ImportExtractionError';
    this.code = code;
  }
}

export interface ImportedRichLink {
  label: string;
  url: string;
  isLinkedTitle?: boolean;
}

export interface ImportedLine {
  text: string;
  isHeading?: boolean;
  headingLevel?: number;
  isBullet?: boolean;
  page?: number;
  urls?: string[];
  richLinks?: ImportedRichLink[];
  isLinkOnlyLine?: boolean;
}

export interface ExtractedDocument {
  sourceKind: 'pdf' | 'docx' | 'txt' | 'md' | 'paste';
  lines: ImportedLine[];
  urls: string[];
  warnings: string[];
  ambiguousLayout: boolean;
}

export type ImportMergeMode = 'fill' | 'replace';

export interface ParsedImportResult {
  proposed: CVDraft;
  needsReview: Record<string, string>;
  unmappedLines: string[];
  warnings: string[];
  ambiguousLayout: boolean;
}
