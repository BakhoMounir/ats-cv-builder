import fontkit from '@pdf-lib/fontkit';
import { PDFDocument, PDFName, PDFString, rgb, type PDFFont, type PDFPage } from 'pdf-lib';
import regularFontUrl from '../assets/fonts/LiberationSans-Regular.ttf?url';
import boldFontUrl from '../assets/fonts/LiberationSans-Bold.ttf?url';
import italicFontUrl from '../assets/fonts/LiberationSans-Italic.ttf?url';
import { formatCertificateBulletLine, formatPublicationCitation } from '../model/normalize';
import type { LinkLayout, NormalizedCV, NormalizedLink } from '../model/types';

export const MAX_CV_PAGES = 2;

export interface PdfFontBytes {
  regular: Uint8Array;
  bold: Uint8Array;
  italic: Uint8Array;
}

export interface PdfLayoutItem {
  id: string;
  fieldId: string;
  section:
    | 'objective'
    | 'education'
    | 'experience'
    | 'projects'
    | 'publications'
    | 'certificates'
    | 'skills'
    | 'languages'
    | 'extracurriculars'
    | 'custom';
  entryId?: string;
  entryIndex?: number;
  entryTitle?: string;
  bulletIndex?: number;
  kind:
    | 'objective'
    | 'entry'
    | 'bullet'
    | 'coursework'
    | 'activities'
    | 'certificate'
    | 'skills'
    | 'languages';
  startPage: number;
  endPage: number;
  lineCount: number;
  excerpt: string;
}

export interface PdfGenerationResult {
  bytes: Uint8Array;
  pageCount: number;
  layoutItems: PdfLayoutItem[];
}

export class PdfGlyphError extends Error {
  readonly unsupportedChars: string[];

  constructor(unsupportedChars: string[]) {
    const formatted = unsupportedChars
      .slice(0, 6)
      .map((ch) => {
        const cp = ch.codePointAt(0);
        const hex = cp !== undefined ? `U+${cp.toString(16).toUpperCase().padStart(4, '0')}` : '';
        return `"${ch}" (${hex})`;
      })
      .join(', ');
    super(
      `PDF export failed because the bundled font cannot represent character(s): ${formatted}. Remove or replace those characters and try again.`,
    );
    this.name = 'PdfGlyphError';
    this.unsupportedChars = unsupportedChars;
  }
}

// A4 portrait dimensions in PDF points (210mm x 297mm)
const PAGE_WIDTH = 595.28;
const PAGE_HEIGHT = 841.89;
const MARGIN_X = 42;
const MARGIN_TOP = 38;
const MARGIN_BOTTOM = 40;

const COLOR_HEADING_INK = rgb(0.063, 0.141, 0.2); // #102433 deep navy-slate
const COLOR_TEXT = rgb(0.122, 0.161, 0.216); // #1F2937 crisp dark slate
const COLOR_MUTED = rgb(0.322, 0.392, 0.451); // #526473 muted slate for dates/meta
const COLOR_ACCENT = rgb(0.059, 0.431, 0.4); // #0F6E66 deep teal accent
const COLOR_RULE = rgb(0.659, 0.788, 0.776); // #A8C9C6 soft teal-slate rule
const COLOR_LINK = COLOR_ACCENT;

const NAME_SIZE = 20.5;
const ROLE_SIZE = 10.6;
const CONTACT_SIZE = 9.2;
const HEADING_SIZE = 9.8;
const BODY_SIZE = 9.6;
const LINE_HEIGHT_BODY = 13.4;
const LINE_HEIGHT_CONTACT = 12.8;
const BULLET_INDENT = 12;

let cachedBrowserFonts: PdfFontBytes | null = null;

async function fetchFontBytes(url: string): Promise<Uint8Array> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Failed to load bundled font asset (${response.status}).`);
  }
  const buffer = await response.arrayBuffer();
  return new Uint8Array(buffer);
}

export async function loadBrowserPdfFonts(): Promise<PdfFontBytes> {
  if (cachedBrowserFonts) return cachedBrowserFonts;
  const [regular, bold, italic] = await Promise.all([
    fetchFontBytes(regularFontUrl),
    fetchFontBytes(boldFontUrl),
    fetchFontBytes(italicFontUrl),
  ]);
  cachedBrowserFonts = { regular, bold, italic };
  return cachedBrowserFonts;
}

function collectAllStrings(cv: NormalizedCV): string[] {
  const strings: string[] = [
    cv.contact.fullName,
    cv.contact.targetRole,
    cv.contact.location,
    cv.contact.email,
    cv.contact.phone,
    ...cv.contact.links.flatMap((l) => [l.label, l.text]),
    cv.objective,
    ...cv.education.flatMap((e) => [
      e.degreeName,
      e.universityName,
      e.dateLabel,
      e.gpaText ?? '',
      e.relevantCoursework ?? '',
      e.academicActivities ?? '',
    ]),
    ...cv.experience.flatMap((e) => [
      e.role,
      e.organizationLine,
      e.dateLabel,
      ...e.bullets,
    ]),
    ...cv.projects.flatMap((p) => [
      p.titleLine,
      p.dateLabel,
      p.technologies ?? '',
      p.url ?? '',
      p.portfolioUrl ?? '',
      ...p.bullets,
    ]),
    ...cv.publications.flatMap((pub) => [
      pub.authors,
      pub.title,
      pub.venue,
      pub.date,
      pub.description ?? '',
      ...(pub.links ?? []).map((l) => l.text),
    ]),
    ...cv.publicationLinks.map((l) => l.text),
    ...cv.certificates.flatMap((c) => [
      c.titleLine,
      c.organization,
      c.dateLabel,
      c.year,
      c.detail ?? '',
      c.competitiveScale ?? '',
      c.credentialUrl ?? '',
    ]),
    ...cv.skills.categories.flatMap((c) => [c.name, ...c.items]),
    ...cv.skills.technical,
    ...cv.skills.personal.map((p) => p.name),
    ...cv.languages.flatMap((l) => [l.language, l.proficiency]),
    ...cv.extracurriculars.flatMap((ex) => [
      ex.role,
      ex.organization,
      ex.dateLabel,
      ...ex.bullets,
    ]),
    ...cv.customSections.flatMap((sec) => [
      sec.title,
      ...sec.entries.flatMap((e) => [e.heading, e.subheading, e.date, ...e.bullets]),
    ]),
  ];
  return strings.filter(Boolean);
}

export function assertSupportedGlyphs(cv: NormalizedCV, regularBytes: Uint8Array): void {
  const fkFont = fontkit.create(regularBytes);
  const unsupported: string[] = [];
  const seen = new Set<string>();

  for (const str of collectAllStrings(cv)) {
    for (const ch of str) {
      if (ch === '\n' || ch === '\r' || ch === '\t' || ch === ' ') continue;
      if (seen.has(ch)) continue;
      const cp = ch.codePointAt(0);
      if (cp === undefined) continue;
      if (!fkFont.hasGlyphForCodePoint(cp)) {
        seen.add(ch);
        unsupported.push(ch);
      }
    }
  }

  if (unsupported.length > 0) {
    throw new PdfGlyphError(unsupported);
  }
}

function breakLongToken(token: string, font: PDFFont, size: number, maxWidth: number): string[] {
  const parts: string[] = [];
  let current = '';
  for (const ch of token) {
    const candidate = current + ch;
    if (current && font.widthOfTextAtSize(candidate, size) > maxWidth) {
      parts.push(current);
      current = ch;
    } else {
      current = candidate;
    }
  }
  if (current) parts.push(current);
  return parts;
}

function wrapText(text: string, font: PDFFont, size: number, maxWidth: number): string[] {
  const cleaned = text.trim();
  if (!cleaned) return [];
  const words = cleaned.split(/\s+/);
  const lines: string[] = [];
  let currentLine = '';

  for (const word of words) {
    const wordWidth = font.widthOfTextAtSize(word, size);
    if (wordWidth > maxWidth) {
      if (currentLine) {
        lines.push(currentLine);
        currentLine = '';
      }
      const broken = breakLongToken(word, font, size, maxWidth);
      for (let i = 0; i < broken.length; i += 1) {
        if (i < broken.length - 1) {
          lines.push(broken[i]);
        } else {
          currentLine = broken[i];
        }
      }
      continue;
    }

    const candidate = currentLine ? `${currentLine} ${word}` : word;
    if (font.widthOfTextAtSize(candidate, size) <= maxWidth) {
      currentLine = candidate;
    } else {
      if (currentLine) lines.push(currentLine);
      currentLine = word;
    }
  }

  if (currentLine) lines.push(currentLine);
  return lines;
}

function addUriAnnotation(
  doc: PDFDocument,
  page: PDFPage,
  x: number,
  y: number,
  width: number,
  height: number,
  uri: string,
): void {
  const linkAnnot = doc.context.obj({
    Type: 'Annot',
    Subtype: 'Link',
    Rect: [x, y - 2, x + width, y + height],
    Border: [0, 0, 0],
    A: {
      Type: 'Action',
      S: 'URI',
      URI: PDFString.of(uri),
    },
  });
  const ref = doc.context.register(linkAnnot);
  const existing = page.node.Annots();
  if (existing) {
    existing.push(ref);
  } else {
    page.node.set(PDFName.of('Annots'), doc.context.obj([ref]));
  }
}

export async function generatePdf(
  cv: NormalizedCV,
  providedFonts?: PdfFontBytes,
): Promise<PdfGenerationResult> {
  const fontsBytes = providedFonts ?? (await loadBrowserPdfFonts());
  assertSupportedGlyphs(cv, fontsBytes.regular);

  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);

  // Deterministic metadata independent of current time or locale
  doc.setTitle(cv.contact.fullName ? `${cv.contact.fullName} — CV` : 'Student CV');
  doc.setAuthor(cv.contact.fullName || 'Student');
  doc.setCreator('ATS CV Builder');
  doc.setProducer('ATS CV Builder (pdf-lib)');
  doc.setCreationDate(new Date(0));
  doc.setModificationDate(new Date(0));

  const regular = await doc.embedFont(fontsBytes.regular, { subset: true });
  const bold = await doc.embedFont(fontsBytes.bold, { subset: true });

  // Resolve CADS (clean ~14mm margins, 10.5–12pt body, tight ATS single-spacing, black-on-white) vs Custom styling
  const isCads = cv.cvMode === 'cads';
  const marginX = isCads ? 40 : MARGIN_X;
  const marginTop = isCads ? 34 : MARGIN_TOP;
  const marginBottom = isCads ? 34 : MARGIN_BOTTOM;
  const contentWidth = PAGE_WIDTH - marginX * 2;
  const bodySize = isCads
    ? Math.max(10, Math.min(12, cv.typography?.bodyFontSizePt ?? 11))
    : BODY_SIZE;
  const lineHeightBody = isCads ? Number((bodySize * 1.15).toFixed(2)) : LINE_HEIGHT_BODY;
  const headingSize = isCads ? Number((bodySize + 0.25).toFixed(2)) : HEADING_SIZE;
  const nameSize = isCads ? 16.5 : NAME_SIZE;
  const roleSize = isCads ? Number((bodySize + 0.25).toFixed(2)) : ROLE_SIZE;
  const contactSize = isCads ? Number((bodySize - 1.25).toFixed(2)) : CONTACT_SIZE;
  const lineHeightContact = isCads ? Number((contactSize * 1.18).toFixed(2)) : LINE_HEIGHT_CONTACT;
  const entryGap = isCads ? 2.5 : 5;
  const sectionAfterGap = isCads ? 1 : 2;
  const headingInk = isCads ? rgb(0, 0, 0) : COLOR_HEADING_INK;
  const textInk = isCads ? rgb(0.07, 0.07, 0.07) : COLOR_TEXT;
  const mutedInk = isCads ? rgb(0.22, 0.22, 0.22) : COLOR_MUTED;
  const accentInk = isCads ? rgb(0, 0, 0) : COLOR_ACCENT;
  const ruleInk = isCads ? rgb(0.28, 0.28, 0.28) : COLOR_RULE;
  const linkInk = isCads ? rgb(0, 0, 0) : COLOR_LINK;

  let page = doc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
  let currentPageNumber = 1;
  let y = PAGE_HEIGHT - marginTop;
  const layoutItems: PdfLayoutItem[] = [];

  const startNewPage = () => {
    page = doc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
    currentPageNumber += 1;
    y = PAGE_HEIGHT - marginTop;
  };

  const makeExcerpt = (text: string, maxLen = 78): string => {
    const clean = text.trim().replace(/\s+/g, ' ');
    return clean.length > maxLen ? `${clean.slice(0, maxLen - 1)}…` : clean;
  };

  const ensureSpace = (neededHeight: number) => {
    if (y - neededHeight < marginBottom) {
      startNewPage();
    }
  };

  const drawHeaderLines = (
    text: string,
    font: PDFFont,
    size: number,
    lineHeight: number,
    color = textInk,
  ) => {
    const lines = wrapText(text, font, size, contentWidth);
    for (const line of lines) {
      ensureSpace(lineHeight);
      page.drawText(line, { x: marginX, y, size, font, color });
      y -= lineHeight;
    }
  };

  const drawLinkLine = (label: string, urlText: string, href: string, xStart = marginX) => {
    const prefix = `${label}: `;
    const prefixWidth = regular.widthOfTextAtSize(prefix, bodySize);
    const availableForUrl = contentWidth - (xStart - marginX) - prefixWidth;

    if (regular.widthOfTextAtSize(urlText, bodySize) <= availableForUrl) {
      ensureSpace(lineHeightBody);
      page.drawText(prefix, { x: xStart, y, size: bodySize, font: regular, color: textInk });
      const urlX = xStart + prefixWidth;
      const urlWidth = regular.widthOfTextAtSize(urlText, bodySize);
      page.drawText(urlText, { x: urlX, y, size: bodySize, font: regular, color: linkInk });
      addUriAnnotation(doc, page, urlX, y, urlWidth, bodySize, href);
      y -= lineHeightBody;
      return;
    }

    // Wrap URL cleanly across multiple lines while keeping every segment clickable
    const wrapped = wrapText(urlText, regular, bodySize, contentWidth - (xStart - marginX));
    ensureSpace(lineHeightBody * (wrapped.length + 1));
    page.drawText(prefix.trimEnd(), {
      x: xStart,
      y,
      size: bodySize,
      font: regular,
      color: textInk,
    });
    y -= lineHeightBody;
    for (const seg of wrapped) {
      ensureSpace(lineHeightBody);
      const segW = regular.widthOfTextAtSize(seg, bodySize);
      page.drawText(seg, { x: xStart, y, size: bodySize, font: regular, color: linkInk });
      addUriAnnotation(doc, page, xStart, y, segW, bodySize, href);
      y -= lineHeightBody;
    }
  };

  const drawCenteredContactLinks = () => {
    if (cv.contact.links.length === 0) return;

    interface LinkSegment {
      kind: 'sep' | 'label' | 'url';
      text: string;
      href?: string;
    }

    const rows: LinkSegment[][] = [];
    let currentRow: LinkSegment[] = [];
    let currentWidth = 0;

    const sepText = ' | ';
    const sepWidth = regular.widthOfTextAtSize(sepText, contactSize);

    for (const link of cv.contact.links) {
      const showPrefix = !link.id;
      const labelText = showPrefix ? `${link.label}: ` : '';
      const labelW = labelText ? regular.widthOfTextAtSize(labelText, contactSize) : 0;
      const urlW = regular.widthOfTextAtSize(link.text, contactSize);
      const itemW = labelW + urlW;

      if (itemW > contentWidth) {
        if (currentRow.length > 0) {
          rows.push(currentRow);
          currentRow = [];
          currentWidth = 0;
        }
        const wrappedUrl = wrapText(link.text, regular, contactSize, contentWidth);
        if (labelText) {
          rows.push([{ kind: 'label', text: labelText.trimEnd() }]);
        }
        for (const seg of wrappedUrl) {
          rows.push([{ kind: 'url', text: seg, href: link.url }]);
        }
        continue;
      }

      const needed = currentRow.length > 0 ? sepWidth + itemW : itemW;
      if (currentRow.length > 0 && currentWidth + needed > contentWidth) {
        rows.push(currentRow);
        currentRow = [];
        currentWidth = 0;
      }

      if (currentRow.length > 0) {
        currentRow.push({ kind: 'sep', text: sepText });
        currentWidth += sepWidth;
      }
      if (labelText) {
        currentRow.push({ kind: 'label', text: labelText });
      }
      currentRow.push({ kind: 'url', text: link.text, href: link.url });
      currentWidth += itemW;
    }

    if (currentRow.length > 0) {
      rows.push(currentRow);
    }

    for (const row of rows) {
      ensureSpace(lineHeightContact);
      let x = marginX;
      for (const seg of row) {
        const w = regular.widthOfTextAtSize(seg.text, contactSize);
        const color = seg.kind === 'url' ? linkInk : mutedInk;
        page.drawText(seg.text, { x, y, size: contactSize, font: regular, color });
        if (seg.kind === 'url' && seg.href) {
          addUriAnnotation(doc, page, x, y, w, contactSize, seg.href);
        }
        x += w;
      }
      y -= lineHeightContact;
    }
  };

  const drawSectionHeading = (title: string) => {
    ensureSpace(40);
    y -= isCads ? 3.5 : 5;
    const upper = title.toUpperCase();
    page.drawText(upper, {
      x: marginX,
      y,
      size: headingSize,
      font: bold,
      color: accentInk,
    });
    const headingW = bold.widthOfTextAtSize(upper, headingSize);
    const ruleStartX = marginX + headingW + 8;
    if (ruleStartX < PAGE_WIDTH - marginX) {
      const ruleY = y + headingSize * 0.34;
      page.drawLine({
        start: { x: ruleStartX, y: ruleY },
        end: { x: PAGE_WIDTH - marginX, y: ruleY },
        thickness: 0.7,
        color: ruleInk,
      });
    }
    y -= isCads ? Math.max(11.5, Number((lineHeightBody * 0.94).toFixed(2))) : Math.max(13, Math.round(lineHeightBody));
  };

  const drawMultiLinkRow = (
    linkList: ReadonlyArray<NormalizedLink> | undefined,
    xStart = marginX,
  ): number => {
    if (!linkList || linkList.length === 0) return 0;
    const availW = contentWidth - (xStart - marginX);
    const sep = ' | ';
    const sepW = regular.widthOfTextAtSize(sep, bodySize);

    type Seg = { kind: 'sep' | 'url'; text: string; href?: string };
    const rows: Seg[][] = [];
    let curRow: Seg[] = [];
    let curW = 0;

    for (const lnk of linkList) {
      const txt = lnk.text.trim() || lnk.label.trim() || lnk.url;
      const w = regular.widthOfTextAtSize(txt, bodySize);
      if (w > availW) {
        if (curRow.length > 0) {
          rows.push(curRow);
          curRow = [];
          curW = 0;
        }
        for (const part of wrapText(txt, regular, bodySize, availW)) {
          rows.push([{ kind: 'url', text: part, href: lnk.url }]);
        }
        continue;
      }
      const need = curRow.length > 0 ? sepW + w : w;
      if (curRow.length > 0 && curW + need > availW) {
        rows.push(curRow);
        curRow = [];
        curW = 0;
      }
      if (curRow.length > 0) {
        curRow.push({ kind: 'sep', text: sep });
        curW += sepW;
      }
      curRow.push({ kind: 'url', text: txt, href: lnk.url });
      curW += w;
    }
    if (curRow.length > 0) rows.push(curRow);

    for (const row of rows) {
      ensureSpace(lineHeightBody);
      let x = xStart;
      for (const seg of row) {
        const segW = regular.widthOfTextAtSize(seg.text, bodySize);
        page.drawText(seg.text, {
          x,
          y,
          size: bodySize,
          font: regular,
          color: seg.kind === 'url' ? linkInk : mutedInk,
        });
        if (seg.kind === 'url' && seg.href) {
          addUriAnnotation(doc, page, x, y, segW, bodySize, seg.href);
        }
        x += segW;
      }
      y -= lineHeightBody;
    }
    return rows.length;
  };

  const drawEntryHeader = (
    titlePart: string,
    orgPart: string,
    datePart: string,
    minFollowHeight = lineHeightBody,
    titleUrl?: string,
    inlineLinks?: ReadonlyArray<NormalizedLink>,
    linkLayout: LinkLayout = 'auto',
  ): number => {
    const hasInlineLinks = Boolean(inlineLinks && inlineLinks.length > 0);
    ensureSpace(lineHeightBody + minFollowHeight + (hasInlineLinks ? lineHeightBody : 0) + 4);
    const headerStartPage = currentPageNumber;
    const sepOrg = titlePart && orgPart ? ' — ' : '';
    const sepDate = (titlePart || orgPart) && datePart ? ' | ' : '';
    const sepLink = ' | ';

    const titleW = titlePart ? bold.widthOfTextAtSize(titlePart, bodySize) : 0;
    const sepOrgW = sepOrg ? regular.widthOfTextAtSize(sepOrg, bodySize) : 0;
    const orgW = orgPart ? regular.widthOfTextAtSize(orgPart, bodySize) : 0;
    const sepDateW = sepDate ? regular.widthOfTextAtSize(sepDate, bodySize) : 0;
    const dateW = datePart ? regular.widthOfTextAtSize(datePart, bodySize) : 0;
    const sepLinkW = regular.widthOfTextAtSize(sepLink, bodySize);

    let linksInlineW = 0;
    if (hasInlineLinks && linkLayout !== 'below-title' && inlineLinks) {
      for (const lnk of inlineLinks) {
        const txt = lnk.text.trim() || lnk.label.trim() || lnk.url;
        linksInlineW += sepLinkW + regular.widthOfTextAtSize(txt, bodySize);
      }
    }

    const totalW = titleW + sepOrgW + orgW + sepDateW + dateW;
    const fitsWithLinksInline =
      hasInlineLinks && linkLayout !== 'below-title' && totalW + linksInlineW <= contentWidth;

    if (totalW <= contentWidth) {
      let x = marginX;
      if (titlePart) {
        page.drawText(titlePart, {
          x,
          y,
          size: bodySize,
          font: bold,
          color: titleUrl ? linkInk : headingInk,
        });
        if (titleUrl) {
          addUriAnnotation(doc, page, x, y, titleW, bodySize, titleUrl);
        }
        x += titleW;
      }
      if (sepOrg) {
        page.drawText(sepOrg, { x, y, size: bodySize, font: regular, color: textInk });
        x += sepOrgW;
      }
      if (orgPart) {
        page.drawText(orgPart, { x, y, size: bodySize, font: regular, color: textInk });
        x += orgW;
      }
      if (fitsWithLinksInline && inlineLinks) {
        for (const lnk of inlineLinks) {
          const txt = lnk.text.trim() || lnk.label.trim() || lnk.url;
          const lw = regular.widthOfTextAtSize(txt, bodySize);
          page.drawText(sepLink, { x, y, size: bodySize, font: regular, color: mutedInk });
          x += sepLinkW;
          page.drawText(txt, { x, y, size: bodySize, font: regular, color: linkInk });
          addUriAnnotation(doc, page, x, y, lw, bodySize, lnk.url);
          x += lw;
        }
      }
      if (sepDate) {
        page.drawText(sepDate, { x, y, size: bodySize, font: regular, color: mutedInk });
        x += sepDateW;
      }
      if (datePart) {
        page.drawText(datePart, { x, y, size: bodySize, font: regular, color: mutedInk });
      }
      y -= lineHeightBody;
      if (hasInlineLinks && !fitsWithLinksInline) {
        drawMultiLinkRow(inlineLinks);
      }
      return headerStartPage;
    }

    const combinedLeft = [titlePart, orgPart].filter(Boolean).join(' — ');
    const leftLines = wrapText(combinedLeft, bold, bodySize, contentWidth);
    let dateDrawnInline = false;
    leftLines.forEach((line, idx) => {
      ensureSpace(lineHeightBody);
      const isLast = idx === leftLines.length - 1;
      const lineW = bold.widthOfTextAtSize(line, bodySize);
      page.drawText(line, {
        x: marginX,
        y,
        size: bodySize,
        font: bold,
        color: titleUrl ? linkInk : headingInk,
      });
      if (titleUrl) {
        addUriAnnotation(doc, page, marginX, y, lineW, bodySize, titleUrl);
      }
      if (isLast && datePart && lineW + sepDateW + dateW <= contentWidth) {
        page.drawText(`${sepDate}${datePart}`, {
          x: marginX + lineW,
          y,
          size: bodySize,
          font: regular,
          color: mutedInk,
        });
        dateDrawnInline = true;
      }
      y -= lineHeightBody;
    });
    if (datePart && !dateDrawnInline) {
      const dateLines = wrapText(datePart, regular, bodySize, contentWidth);
      for (const line of dateLines) {
        ensureSpace(lineHeightBody);
        page.drawText(line, { x: marginX, y, size: bodySize, font: regular, color: mutedInk });
        y -= lineHeightBody;
      }
    }
    if (hasInlineLinks) {
      drawMultiLinkRow(inlineLinks);
    }
    return headerStartPage;
  };

  const drawJustifiedLine = (
    line: string,
    xStart: number,
    maxWidth: number,
    font: PDFFont,
    size: number,
    color: typeof COLOR_TEXT,
    isLastLine: boolean,
  ) => {
    if (isLastLine) {
      page.drawText(line, { x: xStart, y, size, font, color });
      return;
    }
    const words = line.trim().split(/\s+/).filter(Boolean);
    if (words.length <= 1) {
      page.drawText(line, { x: xStart, y, size, font, color });
      return;
    }
    const wordWidths = words.map((w) => font.widthOfTextAtSize(w, size));
    const wordsWidth = wordWidths.reduce((sum, w) => sum + w, 0);
    const spaceCount = words.length - 1;
    const extraTotal = maxWidth - wordsWidth;
    const baseSpace = font.widthOfTextAtSize(' ', size);

    if (extraTotal <= baseSpace * spaceCount) {
      page.drawText(line, { x: xStart, y, size, font, color });
      return;
    }

    const justifiedSpace = extraTotal / spaceCount;
    let cursorX = xStart;
    for (let i = 0; i < words.length; i += 1) {
      const isFinalWord = i === words.length - 1;
      const drawX = isFinalWord ? xStart + maxWidth - wordWidths[i] : cursorX;
      page.drawText(words[i], { x: drawX, y, size, font, color });
      cursorX += wordWidths[i] + justifiedSpace;
    }
  };

  const drawParagraph = (text: string, font: PDFFont = regular, color = textInk) => {
    const lines = wrapText(text, font, bodySize, contentWidth);
    let startPage = currentPageNumber;
    let started = false;
    lines.forEach((line, idx) => {
      ensureSpace(lineHeightBody);
      if (!started) {
        startPage = currentPageNumber;
        started = true;
      }
      drawJustifiedLine(line, marginX, contentWidth, font, bodySize, color, idx === lines.length - 1);
      y -= lineHeightBody;
    });
    return { startPage, endPage: currentPageNumber, lineCount: lines.length };
  };

  const drawLabeledLine = (label: string, value: string, separator = ': ', extraGap = 0) => {
    const prefix = `${label}${separator}`;
    const prefixW = bold.widthOfTextAtSize(prefix, bodySize) + extraGap;
    const firstLineMaxW = Math.max(40, contentWidth - prefixW);

    const words = value.trim().split(/\s+/).filter(Boolean);
    const lines: string[] = [];
    let currentLine = '';
    let isFirstLine = true;

    for (const word of words) {
      const limit = isFirstLine ? firstLineMaxW : contentWidth;
      const wordW = regular.widthOfTextAtSize(word, bodySize);
      if (wordW > limit) {
        if (currentLine) {
          lines.push(currentLine);
          currentLine = '';
          isFirstLine = false;
        }
        const broken = breakLongToken(word, regular, bodySize, isFirstLine ? firstLineMaxW : contentWidth);
        for (let i = 0; i < broken.length; i += 1) {
          if (i < broken.length - 1) {
            lines.push(broken[i]);
            isFirstLine = false;
          } else {
            currentLine = broken[i];
          }
        }
        continue;
      }

      const candidate = currentLine ? `${currentLine} ${word}` : word;
      if (regular.widthOfTextAtSize(candidate, bodySize) <= limit) {
        currentLine = candidate;
      } else {
        lines.push(currentLine);
        currentLine = word;
        isFirstLine = false;
      }
    }
    if (currentLine || lines.length === 0) {
      lines.push(currentLine);
    }

    let startPage = currentPageNumber;
    let started = false;
    lines.forEach((line, index) => {
      ensureSpace(lineHeightBody);
      if (!started) {
        startPage = currentPageNumber;
        started = true;
      }
      const isLast = index === lines.length - 1;
      if (index === 0) {
        page.drawText(prefix, { x: marginX, y, size: bodySize, font: bold, color: headingInk });
        if (line) {
          drawJustifiedLine(
            line,
            marginX + prefixW,
            contentWidth - prefixW,
            regular,
            bodySize,
            textInk,
            isLast,
          );
        }
      } else {
        drawJustifiedLine(line, marginX, contentWidth, regular, bodySize, textInk, isLast);
      }
      y -= lineHeightBody;
    });
    return { startPage, endPage: currentPageNumber, lineCount: lines.length };
  };

  const drawBullet = (text: string, uri?: string) => {
    const bulletWidth = contentWidth - BULLET_INDENT;
    const lines = wrapText(text, regular, bodySize, bulletWidth);
    let startPage = currentPageNumber;
    let started = false;
    lines.forEach((line, idx) => {
      ensureSpace(lineHeightBody);
      if (!started) {
        startPage = currentPageNumber;
        started = true;
      }
      if (idx === 0) {
        page.drawText('•', { x: marginX + 2, y, size: bodySize, font: bold, color: accentInk });
      }
      drawJustifiedLine(
        line,
        marginX + BULLET_INDENT,
        bulletWidth,
        regular,
        bodySize,
        uri ? linkInk : textInk,
        idx === lines.length - 1,
      );
      if (uri) {
        const lineW =
          idx === lines.length - 1
            ? Math.min(bulletWidth, regular.widthOfTextAtSize(line, bodySize))
            : bulletWidth;
        addUriAnnotation(doc, page, marginX + BULLET_INDENT, y, lineW, bodySize, uri);
      }
      y -= lineHeightBody;
    });
    return { startPage, endPage: currentPageNumber, lineCount: lines.length };
  };

  // 1. Contact Header (in main body)
  if (cv.contact.fullName) {
    drawHeaderLines(cv.contact.fullName, bold, nameSize, nameSize + (isCads ? 2.5 : 4), headingInk);
  }
  if (cv.contact.targetRole) {
    drawHeaderLines(cv.contact.targetRole, bold, roleSize, roleSize + (isCads ? 2.5 : 4), accentInk);
  }
  const contactLine = [cv.contact.location, cv.contact.email, cv.contact.phone]
    .filter(Boolean)
    .join(' | ');
  if (contactLine) {
    drawHeaderLines(contactLine, regular, contactSize, lineHeightContact, textInk);
  }
  drawCenteredContactLinks();
  y -= isCads ? 2.5 : 5;

  const customById = new Map(cv.customSections.map((s) => [s.id, s]));

  for (const sectionKey of cv.sectionOrder) {
  // 2. Profile / Career Objective
  if (sectionKey === 'objective' && cv.objective) {
    drawSectionHeading(isCads ? 'Profile' : 'Career Objective');
    const metrics = drawParagraph(cv.objective);
    layoutItems.push({
      id: 'objective',
      fieldId: 'objective-text',
      section: 'objective',
      kind: 'objective',
      startPage: metrics.startPage,
      endPage: metrics.endPage,
      lineCount: metrics.lineCount,
      excerpt: makeExcerpt(cv.objective),
    });
    y -= sectionAfterGap;
  }

  // 3. Education
  if (sectionKey === 'education' && cv.education.length > 0) {
    drawSectionHeading('Education');
    cv.education.forEach((edu, idx) => {
      if (idx > 0) y -= entryGap;
      let entryStartPage: number;
      let totalLines = 1;
      if (edu.degreeName) {
        entryStartPage = drawEntryHeader(
          edu.degreeName,
          '',
          edu.dateLabel,
          lineHeightBody,
          edu.titleLinkUrl ?? undefined,
          edu.links,
          edu.linkLayout ?? 'auto',
        );
        const subLine = [edu.universityName, edu.gpaText].filter(Boolean).join(' | ');
        if (subLine) {
          const m = drawParagraph(subLine);
          totalLines += m.lineCount;
        }
      } else {
        entryStartPage = drawEntryHeader(
          edu.universityName,
          '',
          edu.dateLabel,
          lineHeightBody,
          edu.titleLinkUrl ?? undefined,
          edu.links,
          edu.linkLayout ?? 'auto',
        );
        if (edu.gpaText) {
          const m = drawParagraph(edu.gpaText);
          totalLines += m.lineCount;
        }
      }
      if (edu.relevantCoursework) {
        const m = drawLabeledLine('Relevant Coursework', edu.relevantCoursework);
        totalLines += m.lineCount;
        layoutItems.push({
          id: `edu-${edu.id}-coursework`,
          fieldId: `education-${idx}-coursework`,
          section: 'education',
          entryId: edu.id,
          entryIndex: idx,
          entryTitle: edu.degreeName || edu.universityName,
          kind: 'coursework',
          startPage: m.startPage,
          endPage: m.endPage,
          lineCount: m.lineCount,
          excerpt: makeExcerpt(edu.relevantCoursework),
        });
      }
      if (edu.academicActivities) {
        const m = drawBullet(edu.academicActivities);
        totalLines += m.lineCount;
        layoutItems.push({
          id: `edu-${edu.id}-activities`,
          fieldId: `education-${idx}-activities`,
          section: 'education',
          entryId: edu.id,
          entryIndex: idx,
          entryTitle: edu.degreeName || edu.universityName,
          kind: 'activities',
          startPage: m.startPage,
          endPage: m.endPage,
          lineCount: m.lineCount,
          excerpt: makeExcerpt(edu.academicActivities),
        });
      }
      layoutItems.push({
        id: `edu-${edu.id}`,
        fieldId: `education-${idx}-degreeName`,
        section: 'education',
        entryId: edu.id,
        entryIndex: idx,
        entryTitle: edu.degreeName || edu.universityName,
        kind: 'entry',
        startPage: entryStartPage,
        endPage: currentPageNumber,
        lineCount: totalLines,
        excerpt: makeExcerpt([edu.degreeName, edu.universityName].filter(Boolean).join(' — ')),
      });
    });
    y -= sectionAfterGap;
  }

  // 4. Experience
  if (sectionKey === 'experience' && cv.experience.length > 0) {
    drawSectionHeading('Experience');
    cv.experience.forEach((exp, idx) => {
      if (idx > 0) y -= entryGap;
      const entryStartPage = drawEntryHeader(
        exp.role,
        exp.organizationLine,
        exp.dateLabel,
        lineHeightBody,
        exp.titleLinkUrl ?? undefined,
        exp.links,
        exp.linkLayout ?? 'auto',
      );
      let totalLines = 1;
      exp.bullets.forEach((bullet, bIdx) => {
        const m = drawBullet(bullet);
        totalLines += m.lineCount;
        layoutItems.push({
          id: `exp-${exp.id}-bullet-${bIdx}`,
          fieldId: `experience-${idx}-bullet-${bIdx}`,
          section: 'experience',
          entryId: exp.id,
          entryIndex: idx,
          entryTitle: exp.role || exp.organization,
          bulletIndex: bIdx,
          kind: 'bullet',
          startPage: m.startPage,
          endPage: m.endPage,
          lineCount: m.lineCount,
          excerpt: makeExcerpt(bullet),
        });
      });
      layoutItems.push({
        id: `exp-${exp.id}`,
        fieldId: `experience-${idx}-role`,
        section: 'experience',
        entryId: exp.id,
        entryIndex: idx,
        entryTitle: exp.role || exp.organization,
        kind: 'entry',
        startPage: entryStartPage,
        endPage: currentPageNumber,
        lineCount: totalLines,
        excerpt: makeExcerpt([exp.role, exp.organization].filter(Boolean).join(' — ')),
      });
    });
    y -= sectionAfterGap;
  }

  // 5. Projects
  if (sectionKey === 'projects' && cv.projects.length > 0) {
    drawSectionHeading('Projects');
    cv.projects.forEach((proj, idx) => {
      if (idx > 0) y -= entryGap;
      const hasStructuredLinks = Boolean(proj.links && proj.links.length > 0);
      const effectiveTitleUrl =
        proj.titleLinkUrl || (isCads && !hasStructuredLinks ? (proj.url ?? undefined) : undefined);
      const entryStartPage = drawEntryHeader(
        proj.titleLine,
        '',
        proj.dateLabel,
        lineHeightBody,
        effectiveTitleUrl,
        proj.links,
        proj.linkLayout ?? 'auto',
      );
      let totalLines = 1;
      if (proj.technologies) {
        const m = drawLabeledLine('Technologies', proj.technologies);
        totalLines += m.lineCount;
      }
      if (!isCads && !hasStructuredLinks && proj.url) {
        drawLinkLine('Link', proj.url, proj.url);
        totalLines += 1;
      }
      if (!hasStructuredLinks && proj.portfolioUrl && proj.portfolioUrl !== proj.url) {
        drawLinkLine('Repository / Portfolio', proj.portfolioUrl, proj.portfolioUrl);
        totalLines += 1;
      }
      proj.bullets.forEach((bullet, bIdx) => {
        const m = drawBullet(bullet);
        totalLines += m.lineCount;
        layoutItems.push({
          id: `proj-${proj.id}-bullet-${bIdx}`,
          fieldId: `project-${idx}-bullet-${bIdx}`,
          section: 'projects',
          entryId: proj.id,
          entryIndex: idx,
          entryTitle: proj.title,
          bulletIndex: bIdx,
          kind: 'bullet',
          startPage: m.startPage,
          endPage: m.endPage,
          lineCount: m.lineCount,
          excerpt: makeExcerpt(bullet),
        });
      });
      layoutItems.push({
        id: `proj-${proj.id}`,
        fieldId: `project-${idx}-title`,
        section: 'projects',
        entryId: proj.id,
        entryIndex: idx,
        entryTitle: proj.title,
        kind: 'entry',
        startPage: entryStartPage,
        endPage: currentPageNumber,
        lineCount: totalLines,
        excerpt: makeExcerpt(proj.titleLine),
      });
    });
    y -= sectionAfterGap;
  }

  // 5b. Publications (compact citation bullet + optional description + links)
  if (sectionKey === 'publications' && cv.publications.length > 0) {
    drawSectionHeading('Publications');
    if (cv.publicationLinks.length > 0) {
      drawMultiLinkRow(cv.publicationLinks);
    }
    cv.publications.forEach((pub, idx) => {
      const citation = formatPublicationCitation(pub);
      const fullBullet = pub.description ? `${citation} ${pub.description}` : citation;
      const m = drawBullet(fullBullet, pub.titleLinkUrl ?? undefined);
      let totalLines = m.lineCount;
      if (pub.links && pub.links.length > 0) {
        totalLines += drawMultiLinkRow(pub.links, marginX + BULLET_INDENT);
      }
      layoutItems.push({
        id: `pub-${pub.id}`,
        fieldId: `publication-${idx}-title`,
        section: 'publications',
        entryId: pub.id,
        entryIndex: idx,
        entryTitle: pub.title || `Publication #${idx + 1}`,
        kind: 'entry',
        startPage: m.startPage,
        endPage: currentPageNumber,
        lineCount: totalLines,
        excerpt: makeExcerpt(citation),
      });
    });
    y -= sectionAfterGap;
  }

  // 6. Certificates and Awards (compact single-line bullets: "Name, Organization | Detail, Date")
  if (sectionKey === 'certificates' && cv.certificates.length > 0) {
    drawSectionHeading('Certificates and awards');
    cv.certificates.forEach((cert, idx) => {
      const bulletLine = formatCertificateBulletLine(cert);
      const certTitleUrl = cert.titleLinkUrl || (isCads ? (cert.credentialUrl ?? undefined) : undefined);
      const m = drawBullet(bulletLine, certTitleUrl);
      let totalLines = m.lineCount;
      if (!isCads && cert.credentialUrl && (!cert.links || cert.links.length === 0)) {
        drawLinkLine('Credential', cert.credentialUrl, cert.credentialUrl, marginX + BULLET_INDENT);
        totalLines += 1;
      }
      if (cert.links && cert.links.length > 0) {
        totalLines += drawMultiLinkRow(cert.links, marginX + BULLET_INDENT);
      }
      layoutItems.push({
        id: `cert-${cert.id}`,
        fieldId: `certificate-${idx}-name`,
        section: 'certificates',
        entryId: cert.id,
        entryIndex: idx,
        entryTitle: cert.name,
        kind: 'certificate',
        startPage: m.startPage,
        endPage: currentPageNumber,
        lineCount: totalLines,
        excerpt: makeExcerpt(bulletLine),
      });
    });
    y -= sectionAfterGap;
  }

  // 7. Skills (3 lines in CADS mode: Technical, Languages, Personal)
  if (
    sectionKey === 'skills' &&
    (cv.skills.categories.length > 0 ||
      cv.skills.technical.length > 0 ||
      (isCads && (cv.languages.length > 0 || cv.skills.personal.length > 0)))
  ) {
    drawSectionHeading(isCads ? 'Skills' : 'Technical Skills');
    if (isCads) {
      const allTechnical = [
        ...cv.skills.categories.flatMap((c) => c.items),
        ...cv.skills.technical,
      ];
      if (allTechnical.length > 0) {
        const joined = allTechnical.join(', ');
        const m = drawLabeledLine('Technical', joined);
        layoutItems.push({
          id: 'skills-technical',
          fieldId: cv.skills.categories.length > 0 ? 'skills-category-0-items' : 'skills-technical-input',
          section: 'skills',
          kind: 'skills',
          startPage: m.startPage,
          endPage: m.endPage,
          lineCount: m.lineCount,
          excerpt: makeExcerpt(joined),
        });
      }
    } else if (cv.skills.categories.length > 0) {
      cv.skills.categories.forEach((cat, idx) => {
        const joined = cat.items.join(', ');
        const m = cat.name
          ? drawLabeledLine(cat.name, joined, '  ', 3)
          : drawParagraph(joined);
        y -= 1.5;
        layoutItems.push({
          id: `skills-category-${idx}`,
          fieldId: `skills-category-${idx}-items`,
          section: 'skills',
          entryId: cat.id,
          entryIndex: idx,
          entryTitle: cat.name || `Category #${idx + 1}`,
          kind: 'skills',
          startPage: m.startPage,
          endPage: m.endPage,
          lineCount: m.lineCount,
          excerpt: makeExcerpt(cat.name ? `${cat.name}  ${joined}` : joined),
        });
      });
      if (cv.skills.technical.length > 0) {
        const joined = cv.skills.technical.join(', ');
        const m = drawLabeledLine('Additional', joined, '  ', 3);
        y -= 1.5;
        layoutItems.push({
          id: 'skills-technical',
          fieldId: 'skills-technical-input',
          section: 'skills',
          kind: 'skills',
          startPage: m.startPage,
          endPage: m.endPage,
          lineCount: m.lineCount,
          excerpt: makeExcerpt(joined),
        });
      }
    } else if (cv.skills.technical.length > 0) {
      const m = drawLabeledLine('Technical', cv.skills.technical.join(', '));
      layoutItems.push({
        id: 'skills-technical',
        fieldId: 'skills-technical-input',
        section: 'skills',
        kind: 'skills',
        startPage: m.startPage,
        endPage: m.endPage,
        lineCount: m.lineCount,
        excerpt: makeExcerpt(cv.skills.technical.join(', ')),
      });
    }
    if (isCads && cv.languages.length > 0) {
      const langText = cv.languages
        .map((l) => (l.proficiency ? `${l.language} (${l.proficiency})` : l.language))
        .join(', ');
      const m = drawLabeledLine('Languages', langText);
      layoutItems.push({
        id: 'languages',
        fieldId: 'language-0-language',
        section: 'languages',
        kind: 'languages',
        startPage: m.startPage,
        endPage: m.endPage,
        lineCount: m.lineCount,
        excerpt: makeExcerpt(langText),
      });
    }
    if (isCads && cv.skills.personal.length > 0) {
      const pText = cv.skills.personal.map((p) => p.name).join(', ');
      const m = drawLabeledLine('Personal', pText);
      layoutItems.push({
        id: 'skills-personal',
        fieldId: 'skills-personal-add',
        section: 'skills',
        kind: 'skills',
        startPage: m.startPage,
        endPage: m.endPage,
        lineCount: m.lineCount,
        excerpt: makeExcerpt(pText),
      });
    }
    y -= 2;
  }

  // 8. Extracurricular Activities
  if (sectionKey === 'extracurriculars' && cv.extracurriculars.length > 0) {
    drawSectionHeading('Extracurricular Activities');
    cv.extracurriculars.forEach((extra, idx) => {
      if (idx > 0) y -= entryGap;
      const entryStartPage = drawEntryHeader(
        extra.role,
        extra.organization,
        extra.dateLabel,
        lineHeightBody,
        extra.titleLinkUrl ?? undefined,
        extra.links,
        extra.linkLayout ?? 'auto',
      );
      let totalLines = 1;
      extra.bullets.forEach((bullet, bIdx) => {
        const m = drawBullet(bullet);
        totalLines += m.lineCount;
        layoutItems.push({
          id: `extra-${extra.id}-bullet-${bIdx}`,
          fieldId: `extracurricular-${idx}-bullet-${bIdx}`,
          section: 'extracurriculars',
          entryId: extra.id,
          entryIndex: idx,
          entryTitle: extra.role || extra.organization,
          bulletIndex: bIdx,
          kind: 'bullet',
          startPage: m.startPage,
          endPage: m.endPage,
          lineCount: m.lineCount,
          excerpt: makeExcerpt(bullet),
        });
      });
      layoutItems.push({
        id: `extra-${extra.id}`,
        fieldId: `extracurricular-${idx}-role`,
        section: 'extracurriculars',
        entryId: extra.id,
        entryIndex: idx,
        entryTitle: extra.role || extra.organization,
        kind: 'entry',
        startPage: entryStartPage,
        endPage: currentPageNumber,
        lineCount: totalLines,
        excerpt: makeExcerpt([extra.role, extra.organization].filter(Boolean).join(' — ')),
      });
    });
    y -= 2;
  }

  // 9. Languages
  if (sectionKey === 'languages' && cv.languages.length > 0) {
    drawSectionHeading('Languages');
    const langText = cv.languages
      .map((l) => (l.proficiency ? `${l.language} (${l.proficiency})` : l.language))
      .join(' | ');
    const m = drawParagraph(langText);
    layoutItems.push({
      id: 'languages',
      fieldId: 'language-0-language',
      section: 'languages',
      kind: 'languages',
      startPage: m.startPage,
      endPage: m.endPage,
      lineCount: m.lineCount,
      excerpt: makeExcerpt(langText),
    });
    y -= 2;
  }

  // Custom sections
  const custom = customById.get(sectionKey);
  if (custom && custom.entries.length > 0) {
    drawSectionHeading(custom.title);
    if (custom.sectionLinks && custom.sectionLinks.length > 0) {
      drawMultiLinkRow(custom.sectionLinks);
    }
    custom.entries.forEach((entry, idx) => {
      if (idx > 0) y -= entryGap;
      let entryStartPage = currentPageNumber;
      let totalLines = 0;
      if (entry.heading || entry.subheading || entry.date) {
        entryStartPage = drawEntryHeader(
          entry.heading,
          entry.subheading,
          entry.date,
          lineHeightBody,
          entry.titleLinkUrl ?? undefined,
          entry.links,
          entry.linkLayout ?? 'auto',
        );
        totalLines += 1;
      } else if (entry.links && entry.links.length > 0) {
        totalLines += drawMultiLinkRow(entry.links);
      }
      entry.bullets.forEach((bullet, bIdx) => {
        const m = drawBullet(bullet);
        totalLines += m.lineCount;
        layoutItems.push({
          id: `custom-${custom.id}-${entry.id}-bullet-${bIdx}`,
          fieldId: `custom-${custom.id}-entry-${idx}-bullet-${bIdx}`,
          section: 'custom',
          entryId: entry.id,
          entryIndex: idx,
          entryTitle: entry.heading || custom.title,
          bulletIndex: bIdx,
          kind: 'bullet',
          startPage: m.startPage,
          endPage: m.endPage,
          lineCount: m.lineCount,
          excerpt: makeExcerpt(bullet),
        });
      });
      layoutItems.push({
        id: `custom-${custom.id}-${entry.id}`,
        fieldId: `custom-${custom.id}-entry-${idx}-heading`,
        section: 'custom',
        entryId: entry.id,
        entryIndex: idx,
        entryTitle: entry.heading || custom.title,
        kind: 'entry',
        startPage: entryStartPage,
        endPage: currentPageNumber,
        lineCount: Math.max(1, totalLines),
        excerpt: makeExcerpt([entry.heading, entry.subheading].filter(Boolean).join(' — ') || custom.title),
      });
    });
    y -= 2;
  }
  }

  const bytes = await doc.save();
  return {
    bytes,
    pageCount: doc.getPageCount(),
    layoutItems,
  };
}
