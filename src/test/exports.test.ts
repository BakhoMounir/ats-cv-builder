import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';
import { generateDocxBytes } from '../exporters/docx';
import { PdfGlyphError, generatePdf, type PdfFontBytes } from '../exporters/pdf';
import { generatePlainText } from '../exporters/txt';
import { createExampleDraft } from '../model/example';
import { normalizeCV } from '../model/normalize';
import { createLongSyntheticDraft, createMinimalStudentDraft } from './fixtures';

const FONTS_DIR = resolve(__dirname, '../assets/fonts');

function loadLocalFonts(): PdfFontBytes {
  return {
    regular: new Uint8Array(readFileSync(join(FONTS_DIR, 'LiberationSans-Regular.ttf'))),
    bold: new Uint8Array(readFileSync(join(FONTS_DIR, 'LiberationSans-Bold.ttf'))),
    italic: new Uint8Array(readFileSync(join(FONTS_DIR, 'LiberationSans-Italic.ttf'))),
  };
}

function decodeXmlEntities(text: string): string {
  return text
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");
}

function extractDocxText(documentXml: string): string {
  const paragraphs = documentXml.match(/<w:p\b[\s\S]*?<\/w:p>/g) ?? [];
  return paragraphs
    .map((p) => {
      const runs = [...p.matchAll(/<w:t(?:\s+[^>]*)?>([\s\S]*?)<\/w:t>|<w:tab\/>/g)];
      return runs
        .map((match) => (match[0] === '<w:tab/>' ? ' ' : decodeXmlEntities(match[1] ?? '')))
        .join('');
    })
    .filter((line) => line.trim().length > 0)
    .join('\n');
}

/**
 * Normalizes layout-only differences (whitespace, page breaks, bullet markers, header pipe vs tab)
 * so we can assert strict content & reading-order parity across TXT, PDF, and DOCX.
 */
function normalizeForParity(raw: string): string {
  return raw
    .replace(/\f/g, ' ') // form feeds from PDF page breaks
    .replace(/(?:^|\n)\s*[•-]\s+/g, ' ') // list markers
    .replace(/\s*\|\s*/g, ' ') // pipe separators used in TXT entry headers / contact lines
    .replace(/\s+/g, ' ')
    .trim();
}

function extractPdfTextWithPdftotext(pdfBytes: Uint8Array): string {
  const dir = mkdtempSync(join(tmpdir(), 'cv-pdf-check-'));
  try {
    const pdfPath = join(dir, 'test.pdf');
    writeFileSync(pdfPath, pdfBytes);
    return execFileSync('pdftotext', [pdfPath, '-'], { encoding: 'utf8' });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

describe('PDF, Word (.docx), and Plain Text (.txt) export parity', () => {
  const fonts = loadLocalFonts();

  it('maintains strict content and reading-order parity for Mohamed Ahmed example CV', async () => {
    const cv = normalizeCV(createExampleDraft('mohamed-ai'));
    const txt = generatePlainText(cv);
    const docxBytes = await generateDocxBytes(cv);
    const pdfResult = await generatePdf(cv, fonts);

    expect(pdfResult.pageCount).toBe(1);

    // Inspect Word XML structure
    const zip = await JSZip.loadAsync(docxBytes);
    const documentXml = await zip.file('word/document.xml')!.async('string');
    expect(documentXml).toContain('Heading1');
    expect(documentXml).toContain('Heading2');
    expect(documentXml).toContain('<w:numPr>');
    expect(documentXml).not.toContain('<w:tbl');
    expect(documentXml).not.toContain('txbxContent');

    const docxText = extractDocxText(documentXml);
    const pdfText = extractPdfTextWithPdftotext(pdfResult.bytes);

    expect(normalizeForParity(docxText)).toBe(normalizeForParity(txt));
    expect(normalizeForParity(pdfText)).toBe(normalizeForParity(txt));

    // Key achievements and claims verified across all formats
    for (const content of [txt, docxText, pdfText]) {
      expect(content).toContain('Mohamed Ahmed');
      expect(content).toContain('Junior AI Engineer');
      expect(content).toContain('GPA 3.85/4.30');
      expect(content).toContain('5.04×');
      expect(content).toContain('86%');
      expect(content).toContain('0.9613 macro-F1');
      expect(content).toContain('Full merit tuition scholarship');
      expect(content).not.toContain('Illustrative example');
      expect(content).not.toContain('Supporting experience');
      expect(content).not.toContain('Interpersonal Skills');
    }
  });

  it('omits empty sections cleanly across all three formats for a student with no experience or certificates', async () => {
    const cv = normalizeCV(createMinimalStudentDraft());
    const txt = generatePlainText(cv);
    const docxBytes = await generateDocxBytes(cv);
    const pdfResult = await generatePdf(cv, fonts);

    const zip = await JSZip.loadAsync(docxBytes);
    const documentXml = await zip.file('word/document.xml')!.async('string');
    const docxText = extractDocxText(documentXml);
    const pdfText = extractPdfTextWithPdftotext(pdfResult.bytes);

    expect(normalizeForParity(docxText)).toBe(normalizeForParity(txt));
    expect(normalizeForParity(pdfText)).toBe(normalizeForParity(txt));

    for (const content of [txt, docxText, pdfText]) {
      expect(content).not.toContain('EXPERIENCE');
      expect(content).not.toContain('CERTIFICATES AND AWARDS');
      expect(content).not.toContain('LANGUAGES');
      expect(content).not.toContain('EXTRACURRICULAR ACTIVITIES');
      expect(content).not.toContain('2.99');
      expect(content).toContain('Alexandria University');
    }
  });

  it('maintains parity across page breaks and accented characters on a long multi-page synthetic CV', async () => {
    const cv = normalizeCV(createLongSyntheticDraft());
    const txt = generatePlainText(cv);
    const docxBytes = await generateDocxBytes(cv);
    const pdfResult = await generatePdf(cv, fonts);

    expect(pdfResult.pageCount).toBeGreaterThanOrEqual(2);

    const zip = await JSZip.loadAsync(docxBytes);
    const documentXml = await zip.file('word/document.xml')!.async('string');
    expect(documentXml).toContain('<w:hyperlink');
    expect(documentXml).not.toContain('<w:tbl');

    const docxText = extractDocxText(documentXml);
    const pdfText = extractPdfTextWithPdftotext(pdfResult.bytes);

    expect(normalizeForParity(docxText)).toBe(normalizeForParity(txt));
    expect(normalizeForParity(pdfText)).toBe(normalizeForParity(txt));

    // Verify accented characters, hyperlinks, and content that falls after a page break
    for (const content of [txt, docxText, pdfText]) {
      expect(content).toContain('José García-López');
      expect(content).toContain('https://jose-garcia-demo.example.com/portfolio');
      expect(content).toContain('EXTRACURRICULAR ACTIVITIES');
      expect(content).toContain('UPM Open Source Student Society');
    }
  });

  it('throws a specific PdfGlyphError for glyphs the bundled font cannot represent', async () => {
    const draft = createExampleDraft();
    draft.objective.text = `${draft.objective.text} 🚀`;
    const cv = normalizeCV(draft);
    await expect(generatePdf(cv, fonts)).rejects.toThrow(PdfGlyphError);
    await expect(generatePdf(cv, fonts)).rejects.toThrow('U+1F680');
  });

  it('sanitizes Word Symbol PUA bullets (U+F0B7) without PDF glyph errors and formats certificates as compact bullets', async () => {
    const draft = createExampleDraft('mohamed-ai');
    draft.experience[0].bullets[0] = `\uF0B7 ${draft.experience[0].bullets[0]}`;
    draft.certificates = [
      {
        id: 'cert-ibm',
        category: 'Course certificate',
        name: '\uF0B7 IBM RAG and Agentic AI Specialization',
        organization: 'Coursera',
        month: '12',
        year: '2026',
        credentialUrl: '',
        detail: '',
      },
    ];
    const cv = normalizeCV(draft);
    const txt = generatePlainText(cv);
    const docxBytes = await generateDocxBytes(cv);
    const pdfResult = await generatePdf(cv, fonts);

    expect(txt).toContain('- IBM RAG and Agentic AI Specialization, Coursera | Dec 2026');
    expect(txt).not.toContain('\uF0B7');

    const zip = await JSZip.loadAsync(docxBytes);
    const documentXml = await zip.file('word/document.xml')!.async('string');
    const docxText = extractDocxText(documentXml);
    const pdfText = extractPdfTextWithPdftotext(pdfResult.bytes);

    expect(normalizeForParity(docxText)).toBe(normalizeForParity(txt));
    expect(normalizeForParity(pdfText)).toBe(normalizeForParity(txt));
    expect(pdfText).toContain('IBM RAG and Agentic AI Specialization, Coursera | Dec 2026');
  });

  const hasLibreOffice = (() => {
    try {
      execFileSync('which', ['libreoffice'], { stdio: 'pipe' });
      return true;
    } catch {
      return false;
    }
  })();

  it.skipIf(!hasLibreOffice)(
    'produces a .docx file that LibreOffice opens and converts cleanly',
    async () => {
    const cv = normalizeCV(createLongSyntheticDraft());
    const docxBytes = await generateDocxBytes(cv);
    const dir = mkdtempSync(join(process.cwd(), '.lo-check-'));
    try {
      const docxPath = join(dir, 'synthetic.docx');
      writeFileSync(docxPath, docxBytes);
      execFileSync(
        'libreoffice',
        ['--headless', '--convert-to', 'pdf', '--outdir', dir, docxPath],
        { stdio: 'pipe', timeout: 30000 },
      );
      const convertedText = execFileSync('pdftotext', [join(dir, 'synthetic.pdf'), '-'], {
        encoding: 'utf8',
      });
      expect(convertedText).toContain('José García-López');
      expect(convertedText).toContain('UPM Open Source Student Society');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
    },
    35000,
  );
});
