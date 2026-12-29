import { MONTHS } from './constants';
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

export function deduplicateSkills(skills: ReadonlyArray<string>): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of skills) {
    const trimmed = sanitizeRenderableText(raw);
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
  const typography = {
    bodyFontSizePt: draft.typography?.bodyFontSizePt ?? 11,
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
  const linkedin = normalizeUrlText(draft.contact.linkedinUrl);
  if (linkedin) {
    links.push({ label: 'LinkedIn', text: linkedin, url: linkedin });
  }
  const github = normalizeUrlText(draft.contact.githubUrl);
  if (github) {
    links.push({ label: 'GitHub', text: github, url: github });
  }
  const portfolio = normalizeUrlText(draft.contact.portfolioUrl);
  if (portfolio) {
    links.push({ label: 'Portfolio', text: portfolio, url: portfolio });
  }
  const behance = normalizeUrlText(draft.contact.behanceUrl ?? '');
  if (behance) {
    links.push({ label: 'Behance', text: behance, url: behance });
  }
  for (const extraLink of draft.contact.otherLinks ?? []) {
    const url = normalizeUrlText(extraLink.url);
    const label = extraLink.label.trim();
    if (url && label) {
      links.push({ label, text: url, url });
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

  const education = sortedEducation.map((e) => {
    const baseDate = formatMonthYear(e.graduationMonth, e.graduationYear);
    const dateLabel = baseDate
      ? e.isExpectedGraduation
        ? `Expected ${baseDate}`
        : baseDate
      : '';
    return {
      id: e.id,
      degreeName: sanitizeRenderableText(e.degreeName),
      programme: sanitizeRenderableText(e.programme ?? ''),
      universityName: sanitizeRenderableText(e.universityName),
      dateLabel,
      gpaText: formatGpaIfEligible(e, cvMode),
      relevantCoursework: sanitizeRenderableText(e.relevantCoursework) || null,
      academicActivities: sanitizeRenderableText(e.academicActivities) || null,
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
    };
  });

  const projects = draft.noProjectsYet
    ? []
    : draft.projects
        .filter((p) => p.title.trim() || cleanBullets(p.bullets).length > 0)
        .map((p) => {
          const title = sanitizeRenderableText(p.title);
          const projectType = sanitizeRenderableText(p.projectType) || null;
          const titleLine = projectType ? `${title} (${projectType})` : title;
          const dateLabel = p.isInProgress
            ? 'In progress'
            : formatMonthYear(p.completionMonth, p.completionYear);
          const url = normalizeUrlText(p.url) || null;
          const portfolioUrl = normalizeUrlText(p.portfolioUrl ?? '') || null;
          return {
            id: p.id,
            title,
            projectType,
            titleLine,
            dateLabel,
            technologies: sanitizeRenderableText(p.technologies) || null,
            url,
            portfolioUrl,
            bullets: cleanBullets(p.bullets),
          };
        });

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
    .map((ex) => ({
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
    }));

  const customSections: NormalizedCustomSection[] = (draft.customSections ?? [])
    .map((sec) => ({
      id: sec.id,
      title: sec.title.trim(),
      entries: sec.entries
        .map((entry) => ({
          id: entry.id,
          heading: entry.heading.trim(),
          subheading: entry.subheading.trim(),
          date: entry.date.trim(),
          bullets: cleanBullets(entry.bullets),
        }))
        .filter(
          (entry) =>
            entry.heading || entry.subheading || entry.date || entry.bullets.length > 0,
        ),
    }))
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
    certificates,
    skills,
    languages,
    extracurriculars,
    customSections,
    sectionOrder,
    customFilenameStem: (draft.customFilenameStem ?? '').trim(),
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
  const progPart = cv.programme ? sanitizeFilenameStem(cv.programme) : '';
  const stem = progPart
    ? `${sanitizeFilenameStem(namePart)}_${progPart}_CV`
    : `${sanitizeFilenameStem(namePart)}_CV`;
  return `${stem}.${ext}`;
}
