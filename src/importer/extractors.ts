import {
  ImportExtractionError,
  MAX_IMPORT_FILE_BYTES,
  MAX_IMPORT_FILE_LABEL,
  type ExtractedDocument,
  type ImportedLine,
  type ImportedRichLink,
} from './types';

const BULLET_PREFIX_RE = /^(?:[\uE000-\uF8FF•●▪▫◦‣⁃·∙]\s*|[-–—*]\s+)/;
const URL_IN_TEXT_RE = /https?:\/\/[^\s<>)"'\]|]+/gi;
const BARE_PROFILE_OR_REPO_URL_RE =
  /(?<![/@\w])(?:www\.)?(?:github\.com\/[A-Za-z0-9_.-]+(?:\/[A-Za-z0-9_.-]+)?|linkedin\.com\/in\/[A-Za-z0-9%_.-]+\/?|behance\.net\/[A-Za-z0-9_.-]+)(?![A-Za-z0-9_./-])/gi;

function normalizeExtractedUrl(raw: string): string {
  const cleaned = raw.trim().replace(/[.,;:]+$/, '');
  if (/^http:\/\//i.test(cleaned)) {
    return cleaned.replace(/^http:\/\//i, 'https://');
  }
  if (/^https:\/\//i.test(cleaned)) {
    return cleaned;
  }
  return `https://${cleaned}`;
}

function sanitizeExtractedLineText(raw: string): string {
  return raw
    .replace(/[\u00A0\u2000-\u200A\u202F\u205F\u3000]/g, ' ')
    .replace(/[\u200B-\u200F\u2028\u2029\uFEFF\u00AD\u2060]/g, '')
    .replace(/[\uE000-\uF8FF]+/g, '')
    .trim();
}

function extractHttpsUrlsFromString(text: string): string[] {
  const found = new Set<string>();
  const explicit = text.match(URL_IN_TEXT_RE) ?? [];
  for (const u of explicit) {
    found.add(normalizeExtractedUrl(u));
  }
  const bare = text.match(BARE_PROFILE_OR_REPO_URL_RE) ?? [];
  for (const u of bare) {
    found.add(normalizeExtractedUrl(u));
  }
  return [...found];
}

const MD_HEADING_RE = /^(#{1,6})\s+(.+)$/;

/**
 * Parses Markdown links `[label](url)` with balanced parenthesis support in URLs,
 * preserving display labels, URLs, and detecting link-only lines.
 */
function normalizeMarkdownLine(
  raw: string,
  urlSet: Set<string>,
  isHeading = false,
): {
  text: string;
  urls: string[];
  richLinks: ImportedRichLink[];
  isLinkOnlyLine: boolean;
} {
  const lineUrls: string[] = [];
  const richLinks: ImportedRichLink[] = [];
  let result = '';
  let nonLinkResidual = '';
  let i = 0;

  while (i < raw.length) {
    if (raw[i] === '[') {
      const closeBracket = raw.indexOf(']', i + 1);
      if (closeBracket > i + 1 && raw[closeBracket + 1] === '(') {
        let depth = 1;
        let j = closeBracket + 2;
        while (j < raw.length && depth > 0) {
          if (raw[j] === '(') depth += 1;
          else if (raw[j] === ')') depth -= 1;
          j += 1;
        }
        if (depth === 0) {
          const label = raw.slice(i + 1, closeBracket).trim();
          const href = raw.slice(closeBracket + 2, j - 1).trim();
          if (/^mailto:/i.test(href)) {
            const mail = href.replace(/^mailto:/i, '').trim() || label;
            result += mail;
            nonLinkResidual += mail;
          } else if (/^https?:\/\//i.test(href)) {
            const cleanHref = normalizeExtractedUrl(href);
            urlSet.add(cleanHref);
            lineUrls.push(cleanHref);
            const isLinkedTitle = isHeading && i === 0;
            richLinks.push({ label, url: cleanHref, isLinkedTitle });
            if (!isLinkedTitle && label.length <= 28 && label.split(/\s+/).length <= 3) {
              result += `${label}: ${cleanHref}`;
            } else {
              result += label;
            }
          } else {
            result += label;
            nonLinkResidual += label;
          }
          i = j;
          continue;
        }
      }
    }
    result += raw[i];
    nonLinkResidual += raw[i];
    i += 1;
  }

  // Strip bold/italic markdown markers while keeping text intact
  const text = result.replace(/\*\*([^*]+)\*\*/g, '$1').replace(/__([^_]+)__/g, '$1');
  const residualClean = nonLinkResidual.replace(/[|•·,\s\-–—]+/g, '').trim();
  const isLinkOnlyLine = !isHeading && richLinks.length > 0 && residualClean.length === 0;
  return { text, urls: lineUrls, richLinks, isLinkOnlyLine };
}

export function extractFromPlainText(
  rawText: string,
  sourceKind: 'txt' | 'md' | 'paste' = 'paste',
): ExtractedDocument {
  const normalized = rawText.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  if (!normalized.trim()) {
    throw new ImportExtractionError(
      'EMPTY_FILE',
      sourceKind === 'paste'
        ? 'Paste your CV text before running extraction.'
        : 'The selected text file is empty.',
    );
  }

  const lines: ImportedLine[] = [];
  const urlSet = new Set<string>();

  for (const rawLine of normalized.split('\n')) {
    const trimmed = rawLine.trim();
    if (!trimmed) {
      lines.push({ text: '' });
      continue;
    }

    let isHeading = false;
    let headingLevel: number | undefined;
    let working = trimmed;

    const mdHeading = trimmed.match(MD_HEADING_RE);
    if (mdHeading) {
      isHeading = true;
      headingLevel = mdHeading[1].length;
      working = mdHeading[2].trim();
    }

    const isBullet = !isHeading && BULLET_PREFIX_RE.test(working);
    if (isBullet) {
      working = working.replace(BULLET_PREFIX_RE, '').trim();
    }
    working = sanitizeExtractedLineText(working);

    const { text: cleaned, urls: mdUrls, richLinks, isLinkOnlyLine } = normalizeMarkdownLine(
      working,
      urlSet,
      isHeading,
    );
    const allLineUrls = new Set<string>(mdUrls);
    for (const u of extractHttpsUrlsFromString(cleaned)) {
      urlSet.add(u);
      allLineUrls.add(u);
    }

    lines.push({
      text: cleaned.trim(),
      isHeading,
      headingLevel,
      isBullet,
      urls: allLineUrls.size > 0 ? [...allLineUrls] : undefined,
      richLinks: richLinks.length > 0 ? richLinks : undefined,
      isLinkOnlyLine,
    });
  }

  return {
    sourceKind,
    lines,
    urls: [...urlSet],
    warnings: [],
    ambiguousLayout: false,
  };
}

function getElementsByLocalName(parent: Document | Element, localName: string): Element[] {
  const results: Element[] = [];
  const walker = parent.getElementsByTagName('*');
  for (let i = 0; i < walker.length; i += 1) {
    const el = walker[i];
    if (el.localName === localName) {
      results.push(el);
    }
  }
  return results;
}

function getDirectChildrenByLocalName(parent: Element, localName: string): Element[] {
  const results: Element[] = [];
  for (let i = 0; i < parent.childNodes.length; i += 1) {
    const node = parent.childNodes[i];
    if (node.nodeType === 1) {
      const el = node as Element;
      if (el.localName === localName) results.push(el);
    }
  }
  return results;
}

function getAttrLocal(el: Element, localName: string): string | null {
  for (let i = 0; i < el.attributes.length; i += 1) {
    const attr = el.attributes[i];
    if (attr.localName === localName) return attr.value;
  }
  return null;
}

function extractParagraphText(
  p: Element,
  relsMap: Map<string, string>,
  urlSet: Set<string>,
  lineUrls?: Set<string>,
): string {
  const parts: string[] = [];

  const visit = (node: Node) => {
    if (node.nodeType !== 1) return;
    const el = node as Element;
    const local = el.localName;

    if (local === 't') {
      parts.push(el.textContent ?? '');
      return;
    }
    if (local === 'tab') {
      parts.push(' | ');
      return;
    }
    if (local === 'br') {
      parts.push('\n');
      return;
    }
    if (local === 'hyperlink') {
      const rId = getAttrLocal(el, 'id');
      const target = rId ? relsMap.get(rId) : undefined;
      if (target && /^https?:\/\//i.test(target)) {
        const norm = normalizeExtractedUrl(target);
        urlSet.add(norm);
        lineUrls?.add(norm);
      }
      for (let i = 0; i < el.childNodes.length; i += 1) {
        visit(el.childNodes[i]);
      }
      return;
    }
    for (let i = 0; i < el.childNodes.length; i += 1) {
      visit(el.childNodes[i]);
    }
  };

  for (let i = 0; i < p.childNodes.length; i += 1) {
    visit(p.childNodes[i]);
  }

  return parts.join('');
}

export async function extractFromDocxBytes(bytes: Uint8Array): Promise<ExtractedDocument> {
  if (bytes.byteLength === 0) {
    throw new ImportExtractionError('EMPTY_FILE', 'The selected Word file is empty.');
  }

  const { default: JSZip } = await import('jszip');
  let zip: InstanceType<typeof JSZip>;
  try {
    zip = await JSZip.loadAsync(bytes);
  } catch {
    throw new ImportExtractionError(
      'MALFORMED_FILE',
      'Could not open this Word (.docx) file. It may be corrupted, password-protected, or not a valid .docx archive.',
    );
  }

  const docEntry = zip.file('word/document.xml');
  if (!docEntry) {
    throw new ImportExtractionError(
      'MALFORMED_FILE',
      'This file is missing word/document.xml and does not appear to be a valid Word (.docx) document.',
    );
  }

  const parser = new DOMParser();
  const relsMap = new Map<string, string>();
  const relsEntry = zip.file('word/_rels/document.xml.rels');
  if (relsEntry) {
    const relsXml = await relsEntry.async('string');
    const relsDoc = parser.parseFromString(relsXml, 'application/xml');
    for (const rel of getElementsByLocalName(relsDoc, 'Relationship')) {
      const id = rel.getAttribute('Id');
      const target = rel.getAttribute('Target');
      if (id && target) {
        relsMap.set(id, target);
      }
    }
  }

  const docXml = await docEntry.async('string');
  const xmlDoc = parser.parseFromString(docXml, 'application/xml');
  if (getElementsByLocalName(xmlDoc, 'parsererror').length > 0) {
    throw new ImportExtractionError(
      'MALFORMED_FILE',
      'The Word document XML could not be parsed cleanly.',
    );
  }

  const body = getElementsByLocalName(xmlDoc, 'body')[0];
  if (!body) {
    throw new ImportExtractionError(
      'MALFORMED_FILE',
      'No document body was found inside this Word (.docx) file.',
    );
  }

  const lines: ImportedLine[] = [];
  const urlSet = new Set<string>();
  const warnings: string[] = [];
  let ambiguousLayout = false;

  const pushParagraph = (p: Element) => {
    const pPr = getDirectChildrenByLocalName(p, 'pPr')[0];
    let isHeading = false;
    let isBullet = false;

    if (pPr) {
      const pStyle = getDirectChildrenByLocalName(pPr, 'pStyle')[0];
      const styleVal = pStyle ? getAttrLocal(pStyle, 'val') ?? '' : '';
      if (/^(heading|title)/i.test(styleVal)) {
        isHeading = true;
      }
      if (getDirectChildrenByLocalName(pPr, 'numPr').length > 0) {
        isBullet = true;
      }
    }

    const paraUrls = new Set<string>();
    const rawText = extractParagraphText(p, relsMap, urlSet, paraUrls);
    for (const subLine of rawText.split('\n')) {
      const trimmed = subLine.replace(/\s+/g, ' ').trim();
      if (!trimmed) continue;
      const subUrls = new Set<string>(paraUrls);
      for (const u of extractHttpsUrlsFromString(trimmed)) {
        urlSet.add(u);
        subUrls.add(u);
      }
      const hasBulletChar = BULLET_PREFIX_RE.test(trimmed);
      const cleaned = sanitizeExtractedLineText(
        hasBulletChar ? trimmed.replace(BULLET_PREFIX_RE, '').trim() : trimmed,
      );
      lines.push({
        text: cleaned,
        isHeading,
        isBullet: isBullet || hasBulletChar,
        urls: subUrls.size > 0 ? [...subUrls] : undefined,
      });
    }
  };

  for (let i = 0; i < body.childNodes.length; i += 1) {
    const node = body.childNodes[i];
    if (node.nodeType !== 1) continue;
    const el = node as Element;
    if (el.localName === 'p') {
      pushParagraph(el);
    } else if (el.localName === 'tbl') {
      ambiguousLayout = true;
      const cellParagraphs = getElementsByLocalName(el, 'p');
      for (const p of cellParagraphs) {
        pushParagraph(p);
      }
    }
  }

  if (ambiguousLayout) {
    warnings.push(
      'This Word document contains tables. Reading order may be ambiguous—please review each extracted section carefully.',
    );
  }

  if (lines.length === 0) {
    throw new ImportExtractionError(
      'EMPTY_FILE',
      'No readable text was found in this Word document.',
    );
  }

  return {
    sourceKind: 'docx',
    lines,
    urls: [...urlSet],
    warnings,
    ambiguousLayout,
  };
}

interface PositionedTextItem {
  str: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

let pdfWorkerConfigured = false;

export async function extractFromPdfBytes(bytes: Uint8Array): Promise<ExtractedDocument> {
  if (bytes.byteLength === 0) {
    throw new ImportExtractionError('EMPTY_FILE', 'The selected PDF file is empty.');
  }

  const isBrowserWithWorker = typeof window !== 'undefined' && typeof Worker !== 'undefined';
  const pdfjs = isBrowserWithWorker
    ? await import('pdfjs-dist')
    : await import('pdfjs-dist/legacy/build/pdf.mjs');

  if (isBrowserWithWorker && !pdfWorkerConfigured) {
    const workerModule = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
    pdfjs.GlobalWorkerOptions.workerSrc = workerModule.default;
    pdfWorkerConfigured = true;
  }

  const loadingTask = pdfjs.getDocument({
    data: bytes.slice(),
    useWorkerFetch: false,
    disableFontFace: true,
    // Disable worker cleanly in non-browser/jsdom test runtimes
    ...(isBrowserWithWorker ? {} : { useSystemFonts: true }),
  });

  let pdfDoc: Awaited<typeof loadingTask.promise>;
  try {
    pdfDoc = await loadingTask.promise;
  } catch (err: unknown) {
    const name = err instanceof Error ? err.name : '';
    const msg = err instanceof Error ? err.message : '';
    if (name === 'PasswordException' || /password/i.test(msg)) {
      throw new ImportExtractionError(
        'PASSWORD_PROTECTED',
        'This PDF is password-protected. Remove the password or paste your CV text instead.',
      );
    }
    throw new ImportExtractionError(
      'MALFORMED_FILE',
      'Could not parse this PDF file. It may be corrupted or not a valid PDF document.',
    );
  }

  const lines: ImportedLine[] = [];
  const urlSet = new Set<string>();
  const warnings: string[] = [];
  let totalNonSpaceChars = 0;
  let wideGapLineCount = 0;
  let totalMultiItemLines = 0;

  try {
    for (let pageNum = 1; pageNum <= pdfDoc.numPages; pageNum += 1) {
      const page = await pdfDoc.getPage(pageNum);
      const textContent = await page.getTextContent();

      // Extract clickable HTTP/HTTPS link annotations with their bounding boxes
      const pageLinkAnnots: Array<{ url: string; yMin: number; yMax: number }> = [];
      try {
        const annotations = await page.getAnnotations();
        for (const annot of annotations) {
          const maybeUrl = (annot as { url?: unknown }).url;
          const maybeRect = (annot as { rect?: unknown }).rect;
          if (typeof maybeUrl === 'string' && /^https?:\/\//i.test(maybeUrl.trim())) {
            const normUrl = normalizeExtractedUrl(maybeUrl);
            urlSet.add(normUrl);
            if (Array.isArray(maybeRect) && maybeRect.length === 4) {
              const y1 = Number(maybeRect[1]);
              const y2 = Number(maybeRect[3]);
              if (Number.isFinite(y1) && Number.isFinite(y2)) {
                pageLinkAnnots.push({
                  url: normUrl,
                  yMin: Math.min(y1, y2),
                  yMax: Math.max(y1, y2),
                });
              }
            }
          }
        }
      } catch {
        // Ignore annotation extraction errors on unusual PDFs
      }

      const items: PositionedTextItem[] = [];
      for (const raw of textContent.items) {
        if (!('str' in raw)) continue;
        const text = raw.str;
        if (!text || !text.trim()) continue;
        const transform = raw.transform as number[];
        items.push({
          str: text,
          x: transform[4] ?? 0,
          y: transform[5] ?? 0,
          width: raw.width ?? 0,
          height: raw.height ?? Math.abs(transform[3] ?? 10),
        });
      }

      // Group items into visual lines by baseline y coordinate
      items.sort((a, b) => {
        if (Math.abs(b.y - a.y) > 3.5) return b.y - a.y;
        return a.x - b.x;
      });

      const lineClusters: PositionedTextItem[][] = [];
      for (const item of items) {
        const lastCluster = lineClusters[lineClusters.length - 1];
        if (lastCluster && Math.abs(lastCluster[0].y - item.y) <= 3.5) {
          lastCluster.push(item);
        } else {
          lineClusters.push([item]);
        }
      }

      // Pre-assign each PDF link annotation to the single best-matching visual line
      // (prevents adjacent 12pt lines from bleeding their link annotations into neighboring entries)
      const clusterUrls: Array<Set<string>> = lineClusters.map(() => new Set<string>());
      for (const annot of pageLinkAnnots) {
        const annotMidY = (annot.yMin + annot.yMax) / 2;
        let bestIdx = -1;
        let bestDist = Infinity;
        for (let idx = 0; idx < lineClusters.length; idx += 1) {
          const c = lineClusters[idx];
          const baseY = c[0]?.y ?? 0;
          const maxH = Math.max(...c.map((it) => it.height || 10));
          const lineBottom = baseY - 2;
          const lineTop = baseY + maxH + 1.5;
          // Require vertical overlap between annotation rect and line text band
          const overlap = Math.min(annot.yMax, lineTop) - Math.max(annot.yMin, lineBottom);
          if (overlap > 0) {
            const lineMidY = (lineBottom + lineTop) / 2;
            const dist = Math.abs(annotMidY - lineMidY);
            if (dist < bestDist) {
              bestDist = dist;
              bestIdx = idx;
            }
          }
        }
        if (bestIdx >= 0) {
          clusterUrls[bestIdx].add(annot.url);
        }
      }

      for (let clusterIdx = 0; clusterIdx < lineClusters.length; clusterIdx += 1) {
        const cluster = lineClusters[clusterIdx];
        cluster.sort((a, b) => a.x - b.x);
        if (cluster.length >= 2) {
          totalMultiItemLines += 1;
          for (let i = 1; i < cluster.length; i += 1) {
            const prev = cluster[i - 1];
            const curr = cluster[i];
            const gap = curr.x - (prev.x + prev.width);
            if (gap > 95) {
              wideGapLineCount += 1;
              break;
            }
          }
        }

        // Join tokens on the same line, preserving spaces between horizontally separated spans
        let lineText = '';
        for (let i = 0; i < cluster.length; i += 1) {
          const curr = cluster[i];
          if (i === 0) {
            lineText = curr.str;
          } else {
            const prev = cluster[i - 1];
            const gap = curr.x - (prev.x + prev.width);
            const needsSpace =
              gap > 2.2 && !lineText.endsWith(' ') && !curr.str.startsWith(' ');
            lineText += needsSpace ? ` ${curr.str}` : curr.str;
          }
        }

        const trimmed = lineText.replace(/\s+/g, ' ').trim();
        if (!trimmed) continue;

        totalNonSpaceChars += trimmed.replace(/\s+/g, '').length;
        const lineUrls = new Set<string>(clusterUrls[clusterIdx]);
        for (const u of extractHttpsUrlsFromString(trimmed)) {
          urlSet.add(u);
          lineUrls.add(u);
        }

        const isBullet = BULLET_PREFIX_RE.test(trimmed);
        const cleaned = sanitizeExtractedLineText(
          isBullet ? trimmed.replace(BULLET_PREFIX_RE, '').trim() : trimmed,
        );
        if (!cleaned) continue;
        lines.push({
          text: cleaned,
          isBullet,
          page: pageNum,
          urls: lineUrls.size > 0 ? [...lineUrls] : undefined,
        });
      }
    }
  } finally {
    await pdfDoc.destroy();
  }

  if (totalNonSpaceChars < 20) {
    throw new ImportExtractionError(
      'SCANNED_PDF',
      'This PDF appears to be a scanned image with no selectable text. Use “Paste CV text” after running OCR elsewhere, or upload a text-based PDF/Word (.docx) version.',
    );
  }

  const ambiguousLayout =
    totalMultiItemLines >= 6 && wideGapLineCount / totalMultiItemLines >= 0.35;
  if (ambiguousLayout) {
    warnings.push(
      'Multi-column PDF layout detected. Reading order across columns may be ambiguous—please review every section and check unmapped text carefully.',
    );
  }

  return {
    sourceKind: 'pdf',
    lines,
    urls: [...urlSet],
    warnings,
    ambiguousLayout,
  };
}

export async function extractFromFile(file: File): Promise<ExtractedDocument> {
  if (file.size === 0) {
    throw new ImportExtractionError('EMPTY_FILE', 'The selected file is empty.');
  }
  if (file.size > MAX_IMPORT_FILE_BYTES) {
    throw new ImportExtractionError(
      'FILE_TOO_LARGE',
      `File exceeds the ${MAX_IMPORT_FILE_LABEL} local import limit. Please choose a smaller file.`,
    );
  }

  const lowerName = file.name.toLowerCase();
  const mime = file.type.toLowerCase();

  if (lowerName.endsWith('.txt') || mime === 'text/plain') {
    const text = await file.text();
    return extractFromPlainText(text, 'txt');
  }

  if (lowerName.endsWith('.md') || lowerName.endsWith('.markdown') || mime === 'text/markdown') {
    const text = await file.text();
    return extractFromPlainText(text, 'md');
  }

  if (
    lowerName.endsWith('.docx') ||
    mime === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ) {
    const buffer = await file.arrayBuffer();
    return extractFromDocxBytes(new Uint8Array(buffer));
  }

  if (lowerName.endsWith('.pdf') || mime === 'application/pdf') {
    const buffer = await file.arrayBuffer();
    return extractFromPdfBytes(new Uint8Array(buffer));
  }

  throw new ImportExtractionError(
    'UNSUPPORTED_TYPE',
    'Unsupported file type. Upload a PDF (.pdf), Word (.docx), Markdown (.md), or plain-text (.txt) file, or use “Paste CV text”.',
  );
}
