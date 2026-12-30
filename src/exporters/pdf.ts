import fontkit from '@pdf-lib/fontkit';
import { PDFDocument, PDFName, PDFString, rgb, type PDFFont, type PDFPage } from 'pdf-lib';
import liberationRegularUrl from '../assets/fonts/LiberationSans-Regular.ttf?url';
import liberationBoldUrl from '../assets/fonts/LiberationSans-Bold.ttf?url';
import liberationItalicUrl from '../assets/fonts/LiberationSans-Italic.ttf?url';
import carlitoRegularUrl from '../assets/fonts/Carlito-Regular.ttf?url';
import carlitoBoldUrl from '../assets/fonts/Carlito-Bold.ttf?url';
import carlitoItalicUrl from '../assets/fonts/Carlito-Italic.ttf?url';
import { A4_HEIGHT_PT, A4_WIDTH_PT, resolveLayoutTokens } from '../model/layoutTokens';
import {
  formatCertificateBulletLine,
  formatPublicationCitation,
  splitAuthorsWithCandidateBold,
} from '../model/normalize';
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

const cachedFontsByFamily: Partial<Record<'Arial' | 'Calibri', PdfFontBytes>> = {};

async function fetchFontBytes(url: string): Promise<Uint8Array> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Failed to load bundled font asset (${response.status}).`);
  }
  const buffer = await response.arrayBuffer();
  return new Uint8Array(buffer);
}

export async function loadBrowserPdfFonts(
  fontFamily: 'Arial' | 'Calibri' = 'Arial',
): Promise<PdfFontBytes> {
  const cached = cachedFontsByFamily[fontFamily];
  if (cached) return cached;
  const urls =
    fontFamily === 'Calibri'
      ? [carlitoRegularUrl, carlitoBoldUrl, carlitoItalicUrl]
      : [liberationRegularUrl, liberationBoldUrl, liberationItalicUrl];
  const [regular, bold, italic] = await Promise.all(urls.map(fetchFontBytes));
  const bundle = { regular, bold, italic };
  cachedFontsByFamily[fontFamily] = bundle;
  return bundle;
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
      pub.displayTitle || pub.title,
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
  const tokens = resolveLayoutTokens(cv.cvMode, cv.typography);
  const fontsBytes = providedFonts ?? (await loadBrowserPdfFonts(tokens.fontFamily));
  assertSupportedGlyphs(cv, fontsBytes.regular);

  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);

  doc.setTitle(cv.contact.fullName ? `${cv.contact.fullName} — CV` : 'Student CV');
  doc.setAuthor(cv.contact.fullName || 'Student');
  doc.setCreator('ATS CV Builder');
  doc.setProducer('ATS CV Builder (pdf-lib)');
  doc.setCreationDate(new Date(0));
  doc.setModificationDate(new Date(0));

  // Embed full TrueType fonts (subset: false) and disable OpenType ligature substitution
  // so Carlito (Calibri) and Liberation Sans (Arial) never suffer pdf-lib/fontkit ti/fi ligature
  // spacing or missing-glyph corruption across PDF viewers.
  const fontOpts = {
    subset: false,
    features: { liga: false, clig: false, dlig: false, calt: false },
  };
  const regular = await doc.embedFont(fontsBytes.regular, fontOpts);
  const bold = await doc.embedFont(fontsBytes.bold, fontOpts);
  const italic = await doc.embedFont(fontsBytes.italic, fontOpts);

  const {
    isCads,
    marginHorizontalPt: marginX,
    marginVerticalPt: marginTop,
    marginVerticalPt: marginBottom,
    contentWidthPt: contentWidth,
    bodyPt: bodySize,
    namePt: nameSize,
    rolePt: roleSize,
    sectionHeadingPt: headingSize,
    contactPt: contactSize,
    lineHeightBodyPt: lineHeightBody,
    lineHeightContactPt: lineHeightContact,
    sectionBeforePt,
    sectionAfterPt,
    entryGapPt: entryGap,
    bulletGapPt: bulletGap,
    bulletIndentPt: BULLET_INDENT,
  } = tokens;

  const headingInk = rgb(...tokens.rgb.heading);
  const textInk = rgb(...tokens.rgb.body);
  const mutedInk = rgb(...tokens.rgb.muted);
  const accentInk = rgb(...tokens.rgb.accent);
  const ruleInk = rgb(...tokens.rgb.rule);
  const linkInk = rgb(...tokens.rgb.link);

  let page = doc.addPage([A4_WIDTH_PT, A4_HEIGHT_PT]);
  let currentPageNumber = 1;
  let y = A4_HEIGHT_PT - marginTop;
  const layoutItems: PdfLayoutItem[] = [];

  const startNewPage = () => {
    page = doc.addPage([A4_WIDTH_PT, A4_HEIGHT_PT]);
    currentPageNumber += 1;
    y = A4_HEIGHT_PT - marginTop;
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
    centered = isCads,
  ) => {
    const lines = wrapText(text, font, size, contentWidth);
    for (const line of lines) {
      ensureSpace(lineHeight);
      const lineW = font.widthOfTextAtSize(line, size);
      const x = centered ? marginX + Math.max(0, (contentWidth - lineW) / 2) : marginX;
      page.drawText(line, { x, y, size, font, color });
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

  const drawContactLinksRow = () => {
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
      const urlW = regular.widthOfTextAtSize(link.text, contactSize);
      if (urlW > contentWidth) {
        if (currentRow.length > 0) {
          rows.push(currentRow);
          currentRow = [];
          currentWidth = 0;
        }
        for (const seg of wrapText(link.text, regular, contactSize, contentWidth)) {
          rows.push([{ kind: 'url', text: seg, href: link.url }]);
        }
        continue;
      }

      const needed = currentRow.length > 0 ? sepWidth + urlW : urlW;
      if (currentRow.length > 0 && currentWidth + needed > contentWidth) {
        rows.push(currentRow);
        currentRow = [];
        currentWidth = 0;
      }

      if (currentRow.length > 0) {
        currentRow.push({ kind: 'sep', text: sepText });
        currentWidth += sepWidth;
      }
      currentRow.push({ kind: 'url', text: link.text, href: link.url });
      currentWidth += urlW;
    }

    if (currentRow.length > 0) rows.push(currentRow);

    for (const row of rows) {
      ensureSpace(lineHeightContact);
      const rowWidth = row.reduce((sum, seg) => sum + regular.widthOfTextAtSize(seg.text, contactSize), 0);
      let x = isCads ? marginX + Math.max(0, (contentWidth - rowWidth) / 2) : marginX;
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

  /**
   * Left-aligned uppercase navy heading with a thin full-width horizontal rule directly beneath.
   */
  const drawSectionHeading = (title: string) => {
    ensureSpace(34);
    y -= sectionBeforePt;
    const upper = title.toUpperCase();
    page.drawText(upper, {
      x: marginX,
      y,
      size: headingSize,
      font: bold,
      color: accentInk,
    });
    const ruleY = y - 2.2;
    page.drawLine({
      start: { x: marginX, y: ruleY },
      end: { x: A4_WIDTH_PT - marginX, y: ruleY },
      thickness: 0.75,
      color: ruleInk,
    });
    y = ruleY - Math.max(9.5, lineHeightBody * 0.84);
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

  /**
   * Draws an entry title line with left-aligned bold title and right-aligned date on the same line.
   * Wraps cleanly without overlap when space is tight.
   */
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
    ensureSpace(lineHeightBody + minFollowHeight + (hasInlineLinks ? lineHeightBody : 0) + 3);
    const headerStartPage = currentPageNumber;

    const sepOrg = titlePart && orgPart ? ' — ' : '';
    const sepLink = ' | ';
    const dateGap = 12;

    const titleW = titlePart ? bold.widthOfTextAtSize(titlePart, bodySize) : 0;
    const sepOrgW = sepOrg ? regular.widthOfTextAtSize(sepOrg, bodySize) : 0;
    const orgW = orgPart ? regular.widthOfTextAtSize(orgPart, bodySize) : 0;
    const dateW = datePart ? regular.widthOfTextAtSize(datePart, bodySize) : 0;
    const sepLinkW = regular.widthOfTextAtSize(sepLink, bodySize);

    let linksInlineW = 0;
    if (hasInlineLinks && linkLayout !== 'below-title' && inlineLinks) {
      for (const lnk of inlineLinks) {
        const txt = lnk.text.trim() || lnk.label.trim() || lnk.url;
        linksInlineW += sepLinkW + regular.widthOfTextAtSize(txt, bodySize);
      }
    }

    const leftBaseW = titleW + sepOrgW + orgW;
    const maxLeftWithDate = datePart ? contentWidth - dateW - dateGap : contentWidth;
    const fitsSameLine = leftBaseW <= maxLeftWithDate;
    const fitsWithLinksInline =
      fitsSameLine &&
      hasInlineLinks &&
      linkLayout !== 'below-title' &&
      leftBaseW + linksInlineW <= maxLeftWithDate;

    if (fitsSameLine) {
      let x = marginX;
      if (titlePart) {
        page.drawText(titlePart, {
          x,
          y,
          size: bodySize,
          font: bold,
          color: titleUrl ? linkInk : textInk,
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
      if (datePart) {
        page.drawText(datePart, {
          x: A4_WIDTH_PT - marginX - dateW,
          y,
          size: bodySize,
          font: regular,
          color: textInk,
        });
      }
      y -= lineHeightBody;
      if (hasInlineLinks && !fitsWithLinksInline) {
        drawMultiLinkRow(inlineLinks);
      }
      return headerStartPage;
    }

    // Wrap left text cleanly while reserving right-aligned date on first line if room exists
    const combinedLeft = [titlePart, orgPart].filter(Boolean).join(' — ');
    const wrapW = datePart && maxLeftWithDate > contentWidth * 0.55 ? maxLeftWithDate : contentWidth;
    const leftLines = wrapText(combinedLeft, bold, bodySize, wrapW);
    let dateDrawn = false;

    leftLines.forEach((line, idx) => {
      ensureSpace(lineHeightBody);
      const lineW = bold.widthOfTextAtSize(line, bodySize);
      page.drawText(line, {
        x: marginX,
        y,
        size: bodySize,
        font: bold,
        color: titleUrl ? linkInk : textInk,
      });
      if (titleUrl) {
        addUriAnnotation(doc, page, marginX, y, lineW, bodySize, titleUrl);
      }
      if (idx === leftLines.length - 1 && datePart && lineW + dateGap + dateW <= contentWidth) {
        page.drawText(datePart, {
          x: A4_WIDTH_PT - marginX - dateW,
          y,
          size: bodySize,
          font: regular,
          color: textInk,
        });
        dateDrawn = true;
      }
      y -= lineHeightBody;
    });

    if (datePart && !dateDrawn) {
      ensureSpace(lineHeightBody);
      page.drawText(datePart, {
        x: A4_WIDTH_PT - marginX - dateW,
        y,
        size: bodySize,
        font: regular,
        color: textInk,
      });
      y -= lineHeightBody;
    }

    if (hasInlineLinks) {
      drawMultiLinkRow(inlineLinks);
    }
    return headerStartPage;
  };

  const drawItalicSubLine = (
    italicPart: string,
    regularSuffix = '',
  ): { startPage: number; endPage: number; lineCount: number } => {
    const startPage = currentPageNumber;
    const sep = italicPart && regularSuffix ? ' | ' : '';
    const italicW = italicPart ? italic.widthOfTextAtSize(italicPart, bodySize) : 0;
    const sepW = sep ? regular.widthOfTextAtSize(sep, bodySize) : 0;
    const suffixW = regularSuffix ? regular.widthOfTextAtSize(regularSuffix, bodySize) : 0;

    if (italicW + sepW + suffixW <= contentWidth) {
      ensureSpace(lineHeightBody);
      let x = marginX;
      if (italicPart) {
        page.drawText(italicPart, { x, y, size: bodySize, font: italic, color: textInk });
        x += italicW;
      }
      if (sep) {
        page.drawText(sep, { x, y, size: bodySize, font: regular, color: textInk });
        x += sepW;
      }
      if (regularSuffix) {
        page.drawText(regularSuffix, { x, y, size: bodySize, font: regular, color: textInk });
      }
      y -= lineHeightBody;
      return { startPage, endPage: currentPageNumber, lineCount: 1 };
    }

    const lines = wrapText([italicPart, regularSuffix].filter(Boolean).join(' | '), italic, bodySize, contentWidth);
    for (const line of lines) {
      ensureSpace(lineHeightBody);
      page.drawText(line, { x: marginX, y, size: bodySize, font: italic, color: textInk });
      y -= lineHeightBody;
    }
    return { startPage, endPage: currentPageNumber, lineCount: lines.length };
  };

  const drawParagraph = (text: string, font: PDFFont = regular, color = textInk) => {
    const lines = wrapText(text, font, bodySize, contentWidth);
    let startPage = currentPageNumber;
    let started = false;
    lines.forEach((line) => {
      ensureSpace(lineHeightBody);
      if (!started) {
        startPage = currentPageNumber;
        started = true;
      }
      page.drawText(line, { x: marginX, y, size: bodySize, font, color });
      y -= lineHeightBody;
    });
    return { startPage, endPage: currentPageNumber, lineCount: lines.length };
  };

  const drawLabeledLine = (
    label: string,
    value: string,
    separator = ': ',
    extraGap = 0,
    asBullet = false,
  ) => {
    const xBase = asBullet ? marginX + BULLET_INDENT : marginX;
    const availW = asBullet ? contentWidth - BULLET_INDENT : contentWidth;
    const prefix = `${label}${separator}`;
    const prefixW = bold.widthOfTextAtSize(prefix, bodySize) + extraGap;
    const firstLineMaxW = Math.max(40, availW - prefixW);

    const words = value.trim().split(/\s+/).filter(Boolean);
    const lines: string[] = [];
    let currentLine = '';
    let isFirstLine = true;

    for (const word of words) {
      const limit = isFirstLine ? firstLineMaxW : availW;
      const wordW = regular.widthOfTextAtSize(word, bodySize);
      if (wordW > limit) {
        if (currentLine) {
          lines.push(currentLine);
          currentLine = '';
          isFirstLine = false;
        }
        const broken = breakLongToken(word, regular, bodySize, isFirstLine ? firstLineMaxW : availW);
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
    if (currentLine || lines.length === 0) lines.push(currentLine);

    let startPage = currentPageNumber;
    let started = false;
    lines.forEach((line, index) => {
      ensureSpace(lineHeightBody);
      if (!started) {
        startPage = currentPageNumber;
        started = true;
      }
      if (index === 0) {
        if (asBullet) {
          page.drawText('•', { x: marginX + 2, y, size: bodySize, font: bold, color: textInk });
        }
        page.drawText(prefix, { x: xBase, y, size: bodySize, font: bold, color: textInk });
        if (line) {
          page.drawText(line, { x: xBase + prefixW, y, size: bodySize, font: regular, color: textInk });
        }
      } else {
        page.drawText(line, { x: xBase, y, size: bodySize, font: regular, color: textInk });
      }
      y -= lineHeightBody;
    });
    if (asBullet && bulletGap > 0) y -= bulletGap;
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
        page.drawText('•', { x: marginX + 2, y, size: bodySize, font: bold, color: textInk });
      }
      const lineW = regular.widthOfTextAtSize(line, bodySize);
      page.drawText(line, {
        x: marginX + BULLET_INDENT,
        y,
        size: bodySize,
        font: regular,
        color: uri ? linkInk : textInk,
      });
      if (uri) {
        addUriAnnotation(doc, page, marginX + BULLET_INDENT, y, lineW, bodySize, uri);
      }
      y -= lineHeightBody;
    });
    if (bulletGap > 0) y -= bulletGap;
    return { startPage, endPage: currentPageNumber, lineCount: lines.length };
  };

  /**
   * Draws a rich publication bullet with selective bold candidate name and hyperlinked title.
   */
  const drawPublicationBullet = (pub: NormalizedCV['publications'][number]) => {
    type RunToken = { text: string; font: PDFFont; color: typeof textInk; uri?: string };
    const runs: RunToken[] = [];

    if (pub.authors) {
      const authText = pub.authors.endsWith('.') ? pub.authors : `${pub.authors}.`;
      const segs = splitAuthorsWithCandidateBold(authText, cv.contact.fullName);
      for (const seg of segs) {
        runs.push({ text: seg.text, font: seg.bold ? bold : regular, color: textInk });
      }
      runs.push({ text: ' ', font: regular, color: textInk });
    }
    const titleText = pub.displayTitle || pub.title;
    if (titleText) {
      const formattedTitle = titleText.endsWith('.') ? `${titleText} ` : `${titleText}. `;
      runs.push({
        text: formattedTitle,
        font: regular,
        color: pub.titleLinkUrl ? linkInk : textInk,
        uri: pub.titleLinkUrl ?? undefined,
      });
    }
    const venueDate = [pub.venue, pub.date && !pub.venue.includes(pub.date) ? pub.date : '']
      .filter(Boolean)
      .join(', ');
    if (venueDate) {
      runs.push({
        text: venueDate.endsWith('.') ? venueDate : `${venueDate}.`,
        font: regular,
        color: textInk,
      });
    }
    if (pub.description) {
      runs.push({ text: ` ${pub.description}`, font: regular, color: textInk });
    }

    // Word-wrap rich runs cleanly across bullet width
    const bulletWidth = contentWidth - BULLET_INDENT;
    const words: RunToken[] = [];
    for (const r of runs) {
      const parts = r.text.split(/(\s+)/).filter((p) => p.length > 0);
      for (const p of parts) {
        words.push({ ...r, text: p });
      }
    }

    const lines: RunToken[][] = [];
    let curLine: RunToken[] = [];
    let curW = 0;

    for (const tok of words) {
      if (/^\s+$/.test(tok.text) && curLine.length === 0) continue;
      const w = tok.font.widthOfTextAtSize(tok.text, bodySize);
      if (curLine.length > 0 && curW + w > bulletWidth && !/^\s+$/.test(tok.text)) {
        lines.push(curLine);
        curLine = [tok];
        curW = w;
      } else {
        curLine.push(tok);
        curW += w;
      }
    }
    if (curLine.length > 0) lines.push(curLine);

    let startPage = currentPageNumber;
    let started = false;
    lines.forEach((lineTokens, idx) => {
      ensureSpace(lineHeightBody);
      if (!started) {
        startPage = currentPageNumber;
        started = true;
      }
      if (idx === 0) {
        page.drawText('•', { x: marginX + 2, y, size: bodySize, font: bold, color: textInk });
      }
      let x = marginX + BULLET_INDENT;
      for (const tok of lineTokens) {
        const w = tok.font.widthOfTextAtSize(tok.text, bodySize);
        page.drawText(tok.text, { x, y, size: bodySize, font: tok.font, color: tok.color });
        if (tok.uri && tok.text.trim().length > 0) {
          addUriAnnotation(doc, page, x, y, w, bodySize, tok.uri);
        }
        x += w;
      }
      y -= lineHeightBody;
    });
    if (bulletGap > 0) y -= bulletGap;
    return { startPage, endPage: currentPageNumber, lineCount: Math.max(1, lines.length) };
  };

  // =========================================================================
  // 1. CONTACT HEADER (Centered in CADS mode, in main document body)
  // =========================================================================
  if (cv.contact.fullName) {
    const displayName = isCads ? cv.contact.fullName.toUpperCase() : cv.contact.fullName;
    drawHeaderLines(displayName, bold, nameSize, nameSize + 1.5, headingInk, isCads);
  }
  if (cv.contact.targetRole) {
    drawHeaderLines(cv.contact.targetRole, bold, roleSize, roleSize + 1.5, textInk, isCads);
  }
  const contactLine = [cv.contact.location, cv.contact.phone, cv.contact.email]
    .filter(Boolean)
    .join(' | ');
  if (contactLine) {
    drawHeaderLines(contactLine, regular, contactSize, lineHeightContact, textInk, isCads);
  }
  drawContactLinksRow();
  y -= 2;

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
      y -= sectionAfterPt;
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
          if (edu.universityName || edu.gpaText) {
            const m = drawItalicSubLine(edu.universityName, edu.gpaText ?? '');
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
          const m = drawLabeledLine('Coursework', edu.relevantCoursework, ': ', 0, isCads);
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
          const isActivitiesLabeled =
            isCads && !/^completed\b/i.test(edu.academicActivities) && idx === 0;
          const m = isActivitiesLabeled
            ? drawLabeledLine('Activities', edu.academicActivities, ': ', 0, true)
            : drawBullet(edu.academicActivities);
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
      y -= sectionAfterPt;
    }

    // 4. Experience
    if (sectionKey === 'experience' && cv.experience.length > 0) {
      drawSectionHeading('Experience');
      cv.experience.forEach((exp, idx) => {
        if (idx > 0) y -= entryGap;
        const inlineRemote = isCads && !exp.organization && exp.location;
        const headerTitle = inlineRemote ? `${exp.role} | ${exp.location}` : exp.role;
        const entryStartPage = drawEntryHeader(
          headerTitle,
          isCads ? '' : exp.organizationLine,
          exp.dateLabel,
          lineHeightBody,
          exp.titleLinkUrl ?? undefined,
          exp.links,
          exp.linkLayout ?? 'auto',
        );
        let totalLines = 1;
        if (isCads && !inlineRemote && exp.organizationLine) {
          const m = drawItalicSubLine(exp.organizationLine);
          totalLines += m.lineCount;
        }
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
      y -= sectionAfterPt;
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
        if (!isCads && proj.technologies) {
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
      y -= sectionAfterPt;
    }

    // 5b. Publications
    if (sectionKey === 'publications' && cv.publications.length > 0) {
      drawSectionHeading('Publications');
      if (cv.publicationLinks.length > 0) {
        drawMultiLinkRow(cv.publicationLinks);
      }
      cv.publications.forEach((pub, idx) => {
        const m = drawPublicationBullet(pub);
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
          entryTitle: pub.displayTitle || pub.title || `Publication #${idx + 1}`,
          kind: 'entry',
          startPage: m.startPage,
          endPage: currentPageNumber,
          lineCount: totalLines,
          excerpt: makeExcerpt(formatPublicationCitation(pub)),
        });
      });
      y -= sectionAfterPt;
    }

    // 6. Certificates and Awards
    if (sectionKey === 'certificates' && cv.certificates.length > 0) {
      drawSectionHeading('Certificates and awards');
      cv.certificates.forEach((cert, idx) => {
        const bulletLine = formatCertificateBulletLine(cert);
        const certTitleUrl =
          cert.titleLinkUrl || (isCads ? (cert.credentialUrl ?? undefined) : undefined);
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
      y -= sectionAfterPt;
    }

    // 7. Skills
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
            fieldId:
              cv.skills.categories.length > 0
                ? 'skills-category-0-items'
                : 'skills-technical-input',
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
          const m = cat.name ? drawLabeledLine(cat.name, joined, '  ', 3) : drawParagraph(joined);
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
      y -= sectionAfterPt;
    }

    // 8. Extracurricular Activities (Custom mode)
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
      y -= sectionAfterPt;
    }

    // 9. Languages (Custom mode)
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
      y -= sectionAfterPt;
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
      y -= sectionAfterPt;
    }
  }

  const bytes = await doc.save();
  return {
    bytes,
    pageCount: doc.getPageCount(),
    layoutItems,
  };
}
