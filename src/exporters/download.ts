import { buildCadsFilename } from '../model/normalize';
import type { NormalizedCV } from '../model/types';
import { generateDocxBlob } from './docx';
import { generateMarkdown } from './markdown';
import { generatePdf, type PdfGenerationResult } from './pdf';
import { generatePlainText } from './txt';

export const MIME_TYPES = {
  pdf: 'application/pdf',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  txt: 'text/plain;charset=utf-8',
  md: 'text/markdown;charset=utf-8',
} as const;

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.rel = 'noopener';
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => {
    if (typeof URL.revokeObjectURL === 'function') {
      URL.revokeObjectURL(url);
    }
  }, 1500);
}

export async function exportCvAsPdf(
  cv: NormalizedCV,
  precomputed?: PdfGenerationResult,
): Promise<{
  filename: string;
  pageCount: number;
}> {
  const { bytes, pageCount } = precomputed ?? (await generatePdf(cv));
  const filename = buildCadsFilename(cv, 'pdf');
  const blob = new Blob([bytes.buffer as ArrayBuffer], { type: MIME_TYPES.pdf });
  triggerBlobDownload(blob, filename);
  return { filename, pageCount };
}

export async function exportCvAsDocx(
  cv: NormalizedCV,
  options?: { atsPlainDocx?: boolean },
): Promise<{ filename: string }> {
  const rawBlob = await generateDocxBlob(cv, options);
  const blob = new Blob([rawBlob], { type: MIME_TYPES.docx });
  const base = buildCadsFilename(cv, 'docx');
  const filename = options?.atsPlainDocx ? base.replace(/\.docx$/i, '_ATS.docx') : base;
  triggerBlobDownload(blob, filename);
  return { filename };
}

export function exportCvAsTxt(cv: NormalizedCV): { filename: string } {
  const text = generatePlainText(cv);
  const filename = buildCadsFilename(cv, 'txt');
  const blob = new Blob([text], { type: MIME_TYPES.txt });
  triggerBlobDownload(blob, filename);
  return { filename };
}

export function exportCvAsMarkdown(cv: NormalizedCV): { filename: string } {
  const md = generateMarkdown(cv);
  const filename = buildCadsFilename(cv, 'txt').replace(/\.txt$/i, '.md');
  const blob = new Blob([md], { type: MIME_TYPES.md });
  triggerBlobDownload(blob, filename);
  return { filename };
}
