/**
 * Shared typography, color, and spacing tokens used across:
 * - A4 live preview (CvPreview / preview.css)
 * - PDF export (pdf-lib)
 * - Standard & ATS Word (.docx) exports
 *
 * Keeps visual rhythm, margins, hierarchy, and navy accent (#1F3A5F) consistent
 * with the SUTech CADS Word template across every output format.
 */

import type { CVMode, DocumentTypography } from './types';

export const CADS_SUPPORTED_BODY_SIZES = [10.5, 11, 11.5, 12] as const;
export type CadsBodySizePt = (typeof CADS_SUPPORTED_BODY_SIZES)[number];

export const A4_WIDTH_MM = 210;
export const A4_HEIGHT_MM = 297;
export const A4_WIDTH_PT = 595.28;
export const A4_HEIGHT_PT = 841.89;

export const MM_TO_PT = 72 / 25.4;

export interface ResolvedLayoutTokens {
  isCads: boolean;
  fontFamily: 'Arial' | 'Calibri';
  /** Body font size in points (clamped to 10.5–12 pt in CADS mode). */
  bodyPt: number;
  namePt: number;
  rolePt: number;
  sectionHeadingPt: number;
  contactPt: number;
  /** Single / near-single line height in pt for body text. */
  lineHeightBodyPt: number;
  lineHeightContactPt: number;
  /** Vertical page margin in mm (~15 mm) and pt. */
  marginVerticalMm: number;
  marginHorizontalMm: number;
  marginVerticalPt: number;
  marginHorizontalPt: number;
  contentWidthPt: number;
  /** Spacing tokens in pt (shared across PDF & DOCX). */
  sectionBeforePt: number;
  sectionAfterPt: number;
  entryGapPt: number;
  bulletGapPt: number;
  bulletIndentPt: number;
  /** Hex colors without leading #. */
  colors: {
    accentHex: string;
    headingHex: string;
    bodyHex: string;
    mutedHex: string;
    ruleHex: string;
    linkHex: string;
  };
  /** RGB 0..1 tuples for pdf-lib. */
  rgb: {
    accent: [number, number, number];
    heading: [number, number, number];
    body: [number, number, number];
    muted: [number, number, number];
    rule: [number, number, number];
    link: [number, number, number];
  };
}

function hexToRgb01(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const r = Number.parseInt(clean.slice(0, 2), 16) / 255;
  const g = Number.parseInt(clean.slice(2, 4), 16) / 255;
  const b = Number.parseInt(clean.slice(4, 6), 16) / 255;
  return [r, g, b];
}

export function clampCadsBodySize(rawPt: number | undefined): CadsBodySizePt {
  if (rawPt === 10.5 || rawPt === 11 || rawPt === 11.5 || rawPt === 12) {
    return rawPt;
  }
  if (rawPt !== undefined && rawPt < 10.5) return 10.5;
  if (rawPt !== undefined && rawPt > 12) return 12;
  return 11;
}

export function resolveLayoutTokens(
  cvMode: CVMode,
  typography?: DocumentTypography,
  options?: { atsPlainDocx?: boolean },
): ResolvedLayoutTokens {
  const isCads = cvMode === 'cads';
  const fontFamily: 'Arial' | 'Calibri' = typography?.fontFamily === 'Calibri' ? 'Calibri' : 'Arial';

  const bodyPt = isCads
    ? clampCadsBodySize(typography?.bodyFontSizePt)
    : Math.max(9.5, Math.min(12, typography?.bodyFontSizePt ?? 10.5));

  const isCompact = bodyPt <= 10.5;
  const isDefaultDense = bodyPt <= 11;
  const namePt = isCads ? (isDefaultDense ? 18 : 19) : 20;
  const rolePt = isCads ? (isDefaultDense ? 11.5 : 12) : 11;
  const sectionHeadingPt = isCads ? (isCompact ? 10.75 : isDefaultDense ? 11 : 11.5) : 10.5;
  const contactPt = isCads ? (isDefaultDense ? 10 : 10.5) : 9.5;

  // Tight single-spacing in CADS 10.5–11pt recovers 1-page efficiency without ever shrinking font size
  const lineHeightBodyPt = Number(
    (bodyPt * (isCads ? (isCompact ? 1.13 : isDefaultDense ? 1.125 : 1.16) : 1.18)).toFixed(2),
  );
  const lineHeightContactPt = Number((contactPt * 1.14).toFixed(2));

  // Efficient CADS margins at 10.5–11pt (11.5–12mm vertical, 12.7mm horizontal — matching 0.5in reference PDF),
  // roomier 14mm × 15mm at 11.5–12pt
  const marginVerticalMm = isCads ? (isCompact ? 11.2 : isDefaultDense ? 11.8 : 14) : 14;
  const marginHorizontalMm = isCads ? (isDefaultDense ? 12.7 : 15) : 15;
  const marginVerticalPt = Number((marginVerticalMm * MM_TO_PT).toFixed(2));
  const marginHorizontalPt = Number((marginHorizontalMm * MM_TO_PT).toFixed(2));
  const contentWidthPt = Number((A4_WIDTH_PT - marginHorizontalPt * 2).toFixed(2));

  const sectionBeforePt = isCads ? (isCompact ? 3.2 : isDefaultDense ? 3.5 : 5.5) : 6;
  const sectionAfterPt = isCads ? (isDefaultDense ? 0.8 : 2) : 2.5;
  const entryGapPt = isCads ? (isDefaultDense ? 1.4 : 2.8) : 4.5;
  const bulletGapPt = isCads ? (isDefaultDense ? 0.2 : 0.8) : 1.5;
  const bulletIndentPt = 12;

  const atsPlain = Boolean(options?.atsPlainDocx);
  const accentHex = atsPlain ? '000000' : isCads ? '1F3A5F' : '0F6E66';
  const headingHex = atsPlain ? '000000' : isCads ? '1F3A5F' : '102433';
  const bodyHex = '000000';
  const mutedHex = atsPlain ? '222222' : '1F2937';
  const ruleHex = atsPlain ? '333333' : isCads ? '1F3A5F' : 'A8C9C6';
  const linkHex = atsPlain ? '000000' : isCads ? '1F3A5F' : '0F6E66';

  return {
    isCads,
    fontFamily,
    bodyPt,
    namePt,
    rolePt,
    sectionHeadingPt,
    contactPt,
    lineHeightBodyPt,
    lineHeightContactPt,
    marginVerticalMm,
    marginHorizontalMm,
    marginVerticalPt,
    marginHorizontalPt,
    contentWidthPt,
    sectionBeforePt,
    sectionAfterPt,
    entryGapPt,
    bulletGapPt,
    bulletIndentPt,
    colors: {
      accentHex,
      headingHex,
      bodyHex,
      mutedHex,
      ruleHex,
      linkHex,
    },
    rgb: {
      accent: hexToRgb01(accentHex),
      heading: hexToRgb01(headingHex),
      body: hexToRgb01(bodyHex),
      muted: hexToRgb01(mutedHex),
      rule: hexToRgb01(ruleHex),
      link: hexToRgb01(linkHex),
    },
  };
}
