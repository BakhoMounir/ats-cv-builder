import { MONTHS } from './constants';
import { clampCadsBodySize } from './layoutTokens';
import {
  formatLinkDisplayText,
  formatShortVisibleUrl,
  isSafeHttpUrl,
  normalizeLinkList,
} from './links';
import { normalizeSafePunctuationSpacing } from './proofread';
import {
  CADS_SECTION_ORDER,
  DEFAULT_SECTION_ORDER,
  type CVDraft,
  type CVMode,
  type EducationEntry,
  type NormalizedCV,
  type NormalizedCustomSection,
  type NormalizedLink,
} from './types';
import { isValidMonth, isValidYear, parseFiniteDecimal } from './validation';

export function resolveSectionOrder(
  rawOrder: ReadonlyArray<string> | undefined,
  customSectionIds: ReadonlyArray<string>,
): string[] {
  const validIds = new Set<string>([...DEFAULT_SECTION_ORDER, ...customSectionIds]);
  const result: string[] = [];
  const seen = new Set<string>();

  if (Array.isArray(rawOrder)) {
    for (const id of rawOrder) {
      if (validIds.has(id) && !seen.has(id)) {
        seen.add(id);
        result.push(id);
      }
    }
  }

  for (const id of DEFAULT_SECTION_ORDER) {
    if (!seen.has(id)) {
      seen.add(id);
      result.push(id);
    }
  }

  for (const id of customSectionIds) {
    if (!seen.has(id)) {
      seen.add(id);
      result.push(id);
    }
  }

  return result;
}

const MONTH_SHORT_MAP: Record<string, string> = Object.fromEntries(
  MONTHS.map((m) => [m.value, m.short]),
);

export function formatMonthYear(month: string, year: string): string {
  const m = month.trim();
  const y = year.trim();
  const monthShort = isValidMonth(m) ? MONTH_SHORT_MAP[m] : '';
  const yearClean = isValidYear(y) ? y : y;
  if (monthShort && yearClean) return `${monthShort} ${yearClean}`;
  if (yearClean) return yearClean;
  if (monthShort) return monthShort;
  return '';
}

export function formatDateRange(
  startMonth: string,
  startYear: string,
  endMonth: string,
  endYear: string,
  isPresent: boolean,
): string {
  const start = formatMonthYear(startMonth, startYear);
  if (isPresent) {
    return start ? `${start} – Present` : 'Present';
  }
  const end = formatMonthYear(endMonth, endYear);
  if (start && end) {
    if (start === end) return start;
    return `${start} – ${end}`;
  }
  return start || end;
}

export function formatGpaIfEligible(
  entry: EducationEntry,
  cvMode: CVMode = 'cads',
): string | null {
  if (entry.gpaStatus === 'unavailable') return null;
  const earned = parseFiniteDecimal(entry.gpaEarned);
  const scale = parseFiniteDecimal(entry.gpaScale);
  if (earned === null || scale === null) return null;
  if (scale <= 0 || earned < 0 || earned > scale) return null;
  // In CADS mode (or when explicitly 'include'), display official registrar CGPA without hiding < 3.00
  if (cvMode === 'cads' || entry.gpaStatus === 'include') {
    return `CGPA ${earned.toFixed(2)}/${scale.toFixed(2)}`;
  }
  if (entry.gpaStatus !== 'above_or_equal_3') return null;
  if (earned < 3.0) return null;
  return `GPA ${earned.toFixed(2)}/${scale.toFixed(2)}`;
}

export function countCourseworkItems(raw: string): number {
  return raw
    .split(/[,;\n]+/)
    .map((s) => s.trim())
    .filter(Boolean).length;
}

/**
 * Sanitizes copied/imported text so Word Symbol / Private Use Area bullet glyphs
 * (such as U+F0B7 "") and invisible zero-width/control characters never break PDF rendering.
 * Preserves genuinely unsupported non-PUA glyphs (e.g., emojis) so PdfGlyphError still reports them.
 */
export function sanitizeRenderableText(raw: string): string {
  return raw
    .replace(/[\u00A0\u2000-\u200A\u202F\u205F\u3000]/g, ' ')
    .replace(/[\u200B-\u200F\u2028\u2029\uFEFF\u00AD\u2060]/g, '')
    .replace(/[\uE000-\uF8FF]+/g, '')
    .trim();
}

export function formatCertificateBulletLine(cert: {
  name: string;
  organization: string;
  detail: string | null;
  competitiveScale: string | null;
  dateLabel: string;
  year: string;
}): string {
  const left = [cert.name, cert.organization].filter(Boolean).join(', ');
  const datePart = cert.dateLabel || cert.year;
  const right = [cert.detail, cert.competitiveScale, datePart].filter(Boolean).join(', ');
  return [left, right].filter(Boolean).join(' | ');
}

export function formatPublicationCitation(pub: {
  authors: string;
  title: string;
  displayTitle?: string;
  venue: string;
  date: string;
}): string {
  const parts: string[] = [];
  if (pub.authors) {
    parts.push(pub.authors.endsWith('.') ? pub.authors : `${pub.authors}.`);
  }
  const titleText = (pub.displayTitle || pub.title || '').trim();
  if (titleText) {
    parts.push(titleText.endsWith('.') ? titleText : `${titleText}.`);
  }
  const venueDate = [pub.venue, pub.date && !pub.venue.includes(pub.date) ? pub.date : '']
    .filter(Boolean)
    .join(', ');
  if (venueDate) {
    parts.push(venueDate.endsWith('.') ? venueDate : `${venueDate}.`);
  }
  return parts.join(' ').trim();
}

export interface AuthorTextSegment {
  text: string;
  bold: boolean;
}

/**
 * Splits a publication authors string so the candidate's own name (e.g. "B. Ramzy" or "Ramzy")
 * can be selectively bolded across Preview, PDF, and Word exports without modifying authorship.
 */
export function splitAuthorsWithCandidateBold(
  authors: string,
  candidateFullName: string,
): AuthorTextSegment[] {
  const cleanAuthors = authors.trim();
  if (!cleanAuthors) return [];
  const nameTokens = candidateFullName
    .trim()
    .split(/\s+/)
    .filter((t) => t.length >= 2);
  if (nameTokens.length === 0) return [{ text: cleanAuthors, bold: false }];

  const first = nameTokens[0];
  const last = nameTokens[nameTokens.length - 1];
  const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const candidates: string[] = [];
  if (first && last && first !== last) {
    candidates.push(`${escapeRe(first)}\\s+${escapeRe(last)}`);
    candidates.push(`${escapeRe(first[0])}\\.\\s*${escapeRe(last)}`);
    candidates.push(`${escapeRe(last)},\\s*${escapeRe(first[0])}\\.`);
    candidates.push(`${escapeRe(last)},\\s*${escapeRe(first)}`);
  }
  if (last) {
    candidates.push(`\\b${escapeRe(last)}\\b`);
  }

  const pattern = new RegExp(`(${candidates.join('|')})`, 'gi');
  const parts = cleanAuthors.split(pattern).filter((p) => p.length > 0);
  if (parts.length <= 1) return [{ text: cleanAuthors, bold: false }];

  return parts.map((part) => {
    const isMatch = new RegExp(`^(?:${candidates.join('|')})$`, 'i').test(part);
    return { text: part, bold: isMatch };
  });
}

export function deduplicateSkills(skills: ReadonlyArray<string>): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of skills) {
    const trimmed = normalizeSafePunctuationSpacing(sanitizeRenderableText(raw));
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(trimmed);
  }
  return result;
}

export function cleanBullets(bullets: ReadonlyArray<string>): string[] {
  return bullets
    .map((b) => sanitizeRenderableText(b).replace(/^[•●▪▫◦‣⁃·∙]\s*/, '').trim())
    .filter((b) => b.length > 0);
}

function yearMonthSortValue(year: string, month: string, isOngoing = false): number {
  if (isOngoing) return 999999;
  const y = Number.parseInt(year.trim(), 10);
  const m = Number.parseInt(month.trim(), 10);
  if (!Number.isFinite(y)) return 0;
  return y * 100 + (Number.isFinite(m) && m >= 1 && m <= 12 ? m : 0);
}

export function normalizeUrlText(raw: string): string {
  return raw.trim();
}

export function normalizeCV(draft: CVDraft): NormalizedCV {
  const cvMode: CVMode = draft.cvMode ?? 'cads';
  const rawFontSize = draft.typography?.bodyFontSizePt ?? 11;
  const typography = {
    bodyFontSizePt: cvMode === 'cads' ? clampCadsBodySize(rawFontSize) : rawFontSize,
    fontFamily: draft.typography?.fontFamily ?? 'Arial',
  } as const;
  const fullName = sanitizeRenderableText(draft.contact.fullName);
  const preferredFirstName = sanitizeRenderableText(draft.contact.preferredFirstName ?? '');
  const preferredLastName = sanitizeRenderableText(draft.contact.preferredLastName ?? '');
  const targetRole = sanitizeRenderableText(draft.contact.targetRole);
  const city = sanitizeRenderableText(draft.contact.city);
  const country = sanitizeRenderableText(draft.contact.country);
  const location = [city, country].filter(Boolean).join(', ');
  const email = sanitizeRenderableText(draft.contact.email);
  const phone = sanitizeRenderableText(draft.contact.phone);

  const links: NormalizedLink[] = [];
  const hasStructuredHeaderLinks =
    Array.isArray(draft.contact.professionalLinks) && draft.contact.professionalLinks.length > 0;

  if (hasStructuredHeaderLinks) {
    const sortedHeader = [...(draft.contact.professionalLinks ?? [])]
      .filter((l) => l.visible !== false && l.url.trim().length > 0 && isSafeHttpUrl(l.url))
      .sort((a, b) => a.order - b.order);
    const seenHeaderUrls = new Set<string>();
    for (const item of sortedHeader) {
      const cleanUrl = normalizeUrlText(item.url);
      if (seenHeaderUrls.has(cleanUrl.toLowerCase())) continue;
      seenHeaderUrls.add(cleanUrl.toLowerCase());
      const effectiveMode = item.displayMode === 'linked-title' ? 'short-url' : item.displayMode;
      const text = formatLinkDisplayText({ ...item, displayMode: effectiveMode });
      const label =
        (item.label ?? '').trim() ||
        (item.type !== 'Custom Link' ? item.type : text);
      links.push({
        id: item.id,
        type: item.type,
        label,
        text,
        url: cleanUrl,
        displayMode: effectiveMode,
      });
    }
  } else {
    const linkedin = normalizeUrlText(draft.contact.linkedinUrl);
    if (linkedin) {
      links.push({
        id: 'legacy-linkedin',
        label: 'LinkedIn',
        text: formatShortVisibleUrl(linkedin),
        url: linkedin,
        displayMode: 'short-url',
        type: 'LinkedIn',
      });
    }
    const github = normalizeUrlText(draft.contact.githubUrl);
    if (github) {
      links.push({
        id: 'legacy-github',
        label: 'GitHub',
        text: formatShortVisibleUrl(github),
        url: github,
        displayMode: 'short-url',
        type: 'GitHub',
      });
    }
    const portfolio = normalizeUrlText(draft.contact.portfolioUrl);
    if (portfolio) {
      links.push({
        id: 'legacy-portfolio',
        label: 'Portfolio',
        text: formatShortVisibleUrl(portfolio),
        url: portfolio,
        displayMode: 'short-url',
        type: 'Portfolio',
      });
    }
    const behance = normalizeUrlText(draft.contact.behanceUrl ?? '');
    if (behance) {
      links.push({
        id: 'legacy-behance',
        label: 'Behance',
        text: formatShortVisibleUrl(behance),
        url: behance,
        displayMode: 'short-url',
        type: 'Behance',
      });
    }
    for (const extraLink of draft.contact.otherLinks ?? []) {
      const url = normalizeUrlText(extraLink.url);
      const label = extraLink.label.trim();
      if (url && label) {
        links.push({
          id: `legacy-other-${extraLink.id}`,
          label,
          text: formatShortVisibleUrl(url),
          url,
          displayMode: 'short-url',
          type: label,
        });
      }
    }
  }

  const objective = sanitizeRenderableText(draft.objective.text).replace(/\s+/g, ' ');

  const rawEducation = draft.education.filter(
    (e) =>
      e.degreeName.trim() ||
      e.universityName.trim() ||
      e.graduationYear.trim(),
  );
  const sortedEducation =
    cvMode === 'cads'
      ? [...rawEducation].sort(
          (a, b) =>
            yearMonthSortValue(b.graduationYear, b.graduationMonth, false) -
            yearMonthSortValue(a.graduationYear, a.graduationMonth, false),
        )
      : rawEducation;

  const education = sortedEducation.map((e, eduIdx) => {
    const hasStart = Boolean((e.startYear ?? '').trim() || (e.startMonth ?? '').trim());
    let dateLabel = '';
    if (hasStart) {
      const sMonth = (e.startMonth ?? '').trim();
      const sYear = (e.startYear ?? '').trim();
      const eMonth = e.graduationMonth.trim();
      const eYear = e.graduationYear.trim();
      if (sYear && eYear && sYear === eYear && isValidMonth(sMonth) && isValidMonth(eMonth)) {
        dateLabel = `${MONTH_SHORT_MAP[sMonth]} – ${MONTH_SHORT_MAP[eMonth]} ${eYear}`;
      } else {
        dateLabel = formatDateRange(sMonth, sYear, eMonth, eYear, false);
      }
    } else {
      const baseDate = formatMonthYear(e.graduationMonth, e.graduationYear);
      dateLabel = baseDate
        ? e.isExpectedGraduation
          ? `Expected ${baseDate}`
          : baseDate
        : '';
    }
    const eduLinks = normalizeLinkList(e.links, undefined, undefined, 'education');
    let activities = sanitizeRenderableText(e.academicActivities) || null;
    if (cvMode === 'cads' && eduIdx === 0 && draft.extracurriculars.length > 0) {
      const mergedItems = draft.extracurriculars
        .map((ex) => [ex.role.trim(), ex.organization.trim()].filter(Boolean).join(', '))
        .filter((item) => item.length > 0 && !(activities ?? '').toLowerCase().includes(item.toLowerCase()));
      if (mergedItems.length > 0) {
        activities = [activities, ...mergedItems].filter(Boolean).join('; ');
      }
    }
    const rawCoursework = sanitizeRenderableText(e.relevantCoursework);
    const coursework = rawCoursework ? normalizeSafePunctuationSpacing(rawCoursework) : null;
    return {
      id: e.id,
      degreeName: sanitizeRenderableText(e.degreeName),
      programme: sanitizeRenderableText(e.programme ?? ''),
      universityName: sanitizeRenderableText(e.universityName),
      dateLabel,
      gpaText: formatGpaIfEligible(e, cvMode),
      relevantCoursework: coursework,
      academicActivities: activities,
      titleLinkUrl: eduLinks.titleLinkUrl,
      links: eduLinks.links,
      linkLayout: e.linkLayout ?? 'auto',
    };
  });

  const rawExperience = draft.noExperienceYet
    ? []
    : draft.experience.filter(
        (e) =>
          e.role.trim() ||
          e.organization.trim() ||
          cleanBullets(e.bullets).length > 0,
      );
  const sortedExperience =
    cvMode === 'cads'
      ? [...rawExperience].sort((a, b) => {
          const endDiff =
            yearMonthSortValue(b.endYear, b.endMonth, b.isPresent) -
            yearMonthSortValue(a.endYear, a.endMonth, a.isPresent);
          if (endDiff !== 0) return endDiff;
          return (
            yearMonthSortValue(b.startYear, b.startMonth, false) -
            yearMonthSortValue(a.startYear, a.startMonth, false)
          );
        })
      : rawExperience;

  const experience = sortedExperience.map((e) => {
    const organization = sanitizeRenderableText(e.organization);
    const loc = sanitizeRenderableText(e.location);
    const organizationLine = [organization, loc].filter(Boolean).join(', ');
    const expLinks = normalizeLinkList(e.links, undefined, undefined, 'experience');
    return {
      id: e.id,
      role: sanitizeRenderableText(e.role),
      organization,
      location: loc,
      organizationLine,
      dateLabel: formatDateRange(
        e.startMonth,
        e.startYear,
        e.endMonth,
        e.endYear,
        e.isPresent,
      ),
      bullets: cleanBullets(e.bullets),
      titleLinkUrl: expLinks.titleLinkUrl,
      links: expLinks.links,
      linkLayout: e.linkLayout ?? 'auto',
    };
  });

  const projects = draft.noProjectsYet
    ? []
    : draft.projects
        .filter((p) => p.title.trim() || cleanBullets(p.bullets).length > 0)
        .map((p) => {
          const title = sanitizeRenderableText(p.title);
          const projectType = sanitizeRenderableText(p.projectType) || null;
          const technologies = p.technologies.trim()
            ? normalizeSafePunctuationSpacing(sanitizeRenderableText(p.technologies))
            : null;
          const titleLine =
            cvMode === 'cads'
              ? technologies
                ? `${title} | ${technologies}`
                : title
              : projectType
                ? `${title} (${projectType})`
                : title;
          const dateLabel = p.isInProgress
            ? projectType === 'Graduation project'
              ? 'Graduation project, ongoing'
              : 'In progress'
            : formatMonthYear(p.completionMonth, p.completionYear);
          const url = normalizeUrlText(p.url) || null;
          const portfolioUrl = normalizeUrlText(p.portfolioUrl ?? '') || null;
          const projLinkRes = normalizeLinkList(p.links, url ?? undefined, portfolioUrl ?? undefined, 'project');
          return {
            id: p.id,
            title,
            projectType,
            titleLine,
            dateLabel,
            technologies,
            url,
            portfolioUrl,
            bullets: cleanBullets(p.bullets),
            titleLinkUrl: projLinkRes.titleLinkUrl,
            links: projLinkRes.links,
            linkLayout: p.linkLayout ?? 'auto',
          };
        });

  const publications = (draft.publications ?? [])
    .filter(
      (pub) =>
        pub.visible !== false &&
        (pub.title.trim().length > 0 ||
          pub.authors.trim().length > 0 ||
          pub.description.trim().length > 0),
    )
    .map((pub) => {
      const pubLinks = normalizeLinkList(pub.links, undefined, undefined, 'publication');
      const fullTitle = sanitizeRenderableText(pub.title);
      const shortTitle = sanitizeRenderableText(pub.shortTitle ?? '') || null;
      return {
        id: pub.id,
        authors: sanitizeRenderableText(pub.authors),
        title: fullTitle,
        shortTitle,
        displayTitle: shortTitle || fullTitle,
        venue: sanitizeRenderableText(pub.venue),
        date: sanitizeRenderableText(pub.date),
        description: sanitizeRenderableText(pub.description) || null,
        titleLinkUrl: pubLinks.titleLinkUrl,
        links: pubLinks.links,
        linkLayout: pub.linkLayout ?? 'auto',
      };
    });

  const publicationLinks = normalizeLinkList(
    draft.publicationLinks,
    undefined,
    undefined,
    'publication-section',
  ).links;

  const rawCertificates = draft.noCertificatesYet
    ? []
    : draft.certificates.filter((c) => c.name.trim() || c.organization.trim());
  const sortedCertificates =
    cvMode === 'cads'
      ? [...rawCertificates].sort(
          (a, b) =>
            yearMonthSortValue(b.year, b.month ?? '', false) -
            yearMonthSortValue(a.year, a.month ?? '', false),
        )
      : rawCertificates;

  const certificates = sortedCertificates.map((c) => {
    const name = sanitizeRenderableText(c.name);
    const category = sanitizeRenderableText(c.category);
    const titleLine = category ? `${name} (${category})` : name;
    const credentialUrl = normalizeUrlText(c.credentialUrl) || null;
    const dateLabel = formatMonthYear(c.month ?? '', c.year);
    const competitiveScale = sanitizeRenderableText(c.competitiveScale ?? '') || null;
    const detail = sanitizeRenderableText(c.detail) || null;
    const certLinkRes = normalizeLinkList(c.links, credentialUrl ?? undefined, undefined, 'certificate');
    return {
      id: c.id,
      name,
      category,
      titleLine,
      organization: sanitizeRenderableText(c.organization),
      dateLabel,
      year: sanitizeRenderableText(c.year),
      detail,
      competitiveScale,
      credentialUrl,
      titleLinkUrl: certLinkRes.titleLinkUrl,
      links: certLinkRes.links,
      linkLayout: c.linkLayout ?? 'auto',
    };
  });

  const normalizedCategories = (draft.skills.categories ?? [])
    .map((cat) => ({
      id: cat.id,
      name: cat.name.trim(),
      items: deduplicateSkills(cat.items),
    }))
    .filter((cat) => cat.items.length > 0);

  const personalSkills = (draft.skills.personal ?? [])
    .map((p) => ({
      id: p.id,
      name: p.name.trim(),
      evidenceSourceId: (p.evidenceSourceId ?? '').trim() || null,
      evidenceNote: (p.evidenceNote ?? '').trim() || null,
    }))
    .filter((p) => p.name.length > 0);

  const skills = {
    technical: deduplicateSkills(draft.skills.technical),
    categories: normalizedCategories,
    personal: cvMode === 'cads' ? personalSkills.slice(0, 3) : personalSkills,
  };

  const languages = draft.languages
    .filter((l) => l.language.trim() || l.proficiency.trim())
    .map((l) => ({
      id: l.id,
      language: l.language.trim(),
      proficiency: l.proficiency.trim(),
    }));

  const extracurriculars = draft.extracurriculars
    .filter(
      (ex) =>
        ex.role.trim() ||
        ex.organization.trim() ||
        cleanBullets(ex.bullets).length > 0,
    )
    .map((ex) => {
      const exLinks = normalizeLinkList(ex.links, undefined, undefined, 'extracurricular');
      return {
        id: ex.id,
        role: ex.role.trim(),
        organization: ex.organization.trim(),
        dateLabel: formatDateRange(
          ex.startMonth,
          ex.startYear,
          ex.endMonth,
          ex.endYear,
          ex.isPresent,
        ),
        bullets: cleanBullets(ex.bullets),
        titleLinkUrl: exLinks.titleLinkUrl,
        links: exLinks.links,
        linkLayout: ex.linkLayout ?? 'auto',
      };
    });

  const customSections: NormalizedCustomSection[] = (draft.customSections ?? [])
    .map((sec) => {
      const isPub = /publication|paper|research/i.test(sec.title);
      const secLinks = normalizeLinkList(sec.sectionLinks, undefined, undefined, 'publication-section');
      return {
        id: sec.id,
        title: sec.title.trim(),
        sectionLinks: secLinks.links,
        entries: sec.entries
          .map((entry) => {
            const entryLinks = normalizeLinkList(
              entry.links,
              undefined,
              undefined,
              isPub ? 'publication' : 'custom',
            );
            return {
              id: entry.id,
              heading: entry.heading.trim(),
              subheading: entry.subheading.trim(),
              date: entry.date.trim(),
              bullets: cleanBullets(entry.bullets),
              titleLinkUrl: entryLinks.titleLinkUrl,
              links: entryLinks.links,
              linkLayout: entry.linkLayout ?? 'auto',
            };
          })
          .filter(
            (entry) =>
              entry.heading || entry.subheading || entry.date || entry.bullets.length > 0,
          ),
      };
    })
    .filter((sec) => sec.title && sec.entries.length > 0);

  const sectionOrder =
    cvMode === 'cads'
      ? [...CADS_SECTION_ORDER]
      : resolveSectionOrder(
          draft.sectionOrder,
          customSections.map((s) => s.id),
        );

  const programme =
    education[0]?.programme ||
    draft.objective.builder.degreeField.trim() ||
    education[0]?.degreeName
      .replace(/^Bachelor\s+of\s+(?:Engineering\s+)?Technology\s*(?:\([^)]+\))?\s*(?:in\s+)?/i, '')
      .replace(/^B\.?Tech\.?\s*(?:in\s+)?/i, '')
      .replace(/^B\.?Sc\.?\s*(?:in\s+)?/i, '')
      .trim() ||
    '';

  return {
    cvMode,
    targetPageLimit: draft.targetPageLimit === 2 ? 2 : 1,
    programme,
    typography,
    contact: {
      fullName,
      preferredFirstName,
      preferredLastName,
      targetRole,
      location,
      email,
      phone,
      links,
    },
    objective,
    education,
    experience,
    projects,
    publications,
    publicationLinks,
    certificates,
    skills,
    languages,
    extracurriculars,
    customSections,
    sectionOrder,
    customFilenameStem: (draft.customFilenameStem ?? '').trim(),
    filenamePreset: draft.filenamePreset === 'programme' ? 'programme' : 'role',
  };
}

export function sanitizeFilenameStem(fullName: string): string {
  const ascii = fullName
    .trim()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '');
  const cleaned = ascii
    .replace(/[^A-Za-z0-9\s_-]+/g, ' ')
    .trim()
    .replace(/[\s_-]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return cleaned || 'Student';
}

export function buildExportFilename(
  fullName: string,
  ext: 'pdf' | 'docx' | 'txt',
): string {
  return `${sanitizeFilenameStem(fullName)}_CV.${ext}`;
}

export function buildCadsFilename(
  cv: NormalizedCV,
  ext: 'pdf' | 'docx' | 'txt',
): string {
  if (cv.customFilenameStem) {
    const cleanCustom = sanitizeFilenameStem(
      cv.customFilenameStem.replace(/\.(?:pdf|docx|txt)$/i, ''),
    );
    return `${cleanCustom}.${ext}`;
  }
  const nameTokens = cv.contact.fullName.trim().split(/\s+/).filter(Boolean);
  const firstName = cv.contact.preferredFirstName || nameTokens[0] || 'Student';
  const lastName =
    cv.contact.preferredLastName ||
    (nameTokens.length > 1 ? nameTokens[nameTokens.length - 1] : '');
  const namePart = [firstName, lastName].filter(Boolean).join('_');
  const suffixSource =
    cv.filenamePreset === 'programme'
      ? cv.programme || cv.contact.targetRole
      : cv.contact.targetRole || cv.programme;
  const suffixPart = suffixSource ? sanitizeFilenameStem(suffixSource) : '';
  const stem = suffixPart
    ? `${sanitizeFilenameStem(namePart)}_${suffixPart}_CV`
    : `${sanitizeFilenameStem(namePart)}_CV`;
  return `${stem}.${ext}`;
}
