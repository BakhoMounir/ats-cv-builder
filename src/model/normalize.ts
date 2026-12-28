import { MONTHS } from './constants';
import {
  DEFAULT_SECTION_ORDER,
  type CVDraft,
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

export function formatGpaIfEligible(entry: EducationEntry): string | null {
  if (entry.gpaStatus !== 'above_or_equal_3') return null;
  const earned = parseFiniteDecimal(entry.gpaEarned);
  const scale = parseFiniteDecimal(entry.gpaScale);
  if (earned === null || scale === null) return null;
  if (scale <= 0 || earned < 0 || earned > scale) return null;
  // Compare original parsed value to 3.00 BEFORE any rounding
  if (earned < 3.0) return null;
  return `GPA ${earned.toFixed(2)}/${scale.toFixed(2)}`;
}

export function deduplicateSkills(skills: ReadonlyArray<string>): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of skills) {
    const trimmed = raw.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(trimmed);
  }
  return result;
}

function cleanBullets(bullets: ReadonlyArray<string>): string[] {
  return bullets.map((b) => b.trim()).filter((b) => b.length > 0);
}

export function normalizeUrlText(raw: string): string {
  return raw.trim();
}

export function normalizeCV(draft: CVDraft): NormalizedCV {
  const fullName = draft.contact.fullName.trim();
  const targetRole = draft.contact.targetRole.trim();
  const city = draft.contact.city.trim();
  const country = draft.contact.country.trim();
  const location = [city, country].filter(Boolean).join(', ');
  const email = draft.contact.email.trim();
  const phone = draft.contact.phone.trim();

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
  for (const extraLink of draft.contact.otherLinks ?? []) {
    const url = normalizeUrlText(extraLink.url);
    const label = extraLink.label.trim();
    if (url && label) {
      links.push({ label, text: url, url });
    }
  }

  const objective = draft.objective.text.trim().replace(/\s+/g, ' ');

  const education = draft.education
    .filter(
      (e) =>
        e.degreeName.trim() ||
        e.universityName.trim() ||
        e.graduationYear.trim(),
    )
    .map((e) => {
      const baseDate = formatMonthYear(e.graduationMonth, e.graduationYear);
      const dateLabel = baseDate
        ? e.isExpectedGraduation
          ? `Expected ${baseDate}`
          : baseDate
        : '';
      return {
        id: e.id,
        degreeName: e.degreeName.trim(),
        universityName: e.universityName.trim(),
        dateLabel,
        gpaText: formatGpaIfEligible(e),
        relevantCoursework: e.relevantCoursework.trim() || null,
        academicActivities: e.academicActivities.trim() || null,
      };
    });

  const experience = draft.noExperienceYet
    ? []
    : draft.experience
        .filter(
          (e) =>
            e.role.trim() ||
            e.organization.trim() ||
            cleanBullets(e.bullets).length > 0,
        )
        .map((e) => {
          const organization = e.organization.trim();
          const loc = e.location.trim();
          const organizationLine = [organization, loc].filter(Boolean).join(', ');
          return {
            id: e.id,
            role: e.role.trim(),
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

  const projects = draft.projects
    .filter((p) => p.title.trim() || cleanBullets(p.bullets).length > 0)
    .map((p) => {
      const title = p.title.trim();
      const projectType = p.projectType.trim() || null;
      const titleLine = projectType ? `${title} (${projectType})` : title;
      const dateLabel = p.isInProgress
        ? 'In progress'
        : formatMonthYear(p.completionMonth, p.completionYear);
      const url = normalizeUrlText(p.url) || null;
      return {
        id: p.id,
        title,
        projectType,
        titleLine,
        dateLabel,
        technologies: p.technologies.trim() || null,
        url,
        bullets: cleanBullets(p.bullets),
      };
    });

  const certificates = draft.noCertificatesYet
    ? []
    : draft.certificates
        .filter((c) => c.name.trim() || c.organization.trim())
        .map((c) => {
          const name = c.name.trim();
          const category = c.category.trim();
          const titleLine = category ? `${name} (${category})` : name;
          const credentialUrl = normalizeUrlText(c.credentialUrl) || null;
          return {
            id: c.id,
            name,
            category,
            titleLine,
            organization: c.organization.trim(),
            year: c.year.trim(),
            detail: c.detail.trim() || null,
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

  const skills = {
    technical: deduplicateSkills(draft.skills.technical),
    categories: normalizedCategories,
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

  const sectionOrder = resolveSectionOrder(
    draft.sectionOrder,
    customSections.map((s) => s.id),
  );

  return {
    contact: {
      fullName,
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
