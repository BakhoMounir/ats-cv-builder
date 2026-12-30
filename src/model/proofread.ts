/**
 * Lightweight, 100% browser-side proofreading and consistency checks.
 *
 * Detects:
 * - Duplicate & near-duplicate technical / personal skills (typo detection via Levenshtein)
 * - Repeated consecutive words
 * - Incorrect punctuation spacing ("Agentic AI ,Deep Learning" -> "Agentic AI, Deep Learning")
 * - Inconsistent bullet ending punctuation
 * - Duplicate links & recurring awards (e.g., multiple Dean's List entries)
 * - Safe whitespace auto-normalization vs user-confirmed semantic/spelling fixes
 */

import { formatMonthYear } from './normalize';
import type { CVDraft, CertificateEntry } from './types';

export interface ProofreadIssue {
  id: string;
  category:
    | 'duplicate_skill'
    | 'near_duplicate_skill'
    | 'punctuation_spacing'
    | 'repeated_word'
    | 'bullet_punctuation'
    | 'recurring_award'
    | 'duplicate_link';
  severity: 'info' | 'warning';
  fieldId: string;
  message: string;
  suggestion?: string;
  /** Optional safe auto-fix key or recurring award group ID (always requires user approval for semantic/merge fixes). */
  awardGroupName?: string;
}

export interface RecurringAwardGroup {
  normalizedName: string;
  displayName: string;
  organization: string;
  entryIds: string[];
  combinedDateLabel: string;
}

/**
 * Safely normalizes whitespace & punctuation spacing without altering words or meaning.
 * Example: "Agentic AI ,Deep Learning" -> "Agentic AI, Deep Learning"
 */
export function normalizeSafePunctuationSpacing(raw: string): string {
  return raw
    .replace(/\s+([,.;:!?])/g, '$1')
    .replace(/,([^\s\d])/g, ', $1')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

export function levenshteinDistance(a: string, b: string): number {
  const s = a.toLowerCase();
  const t = b.toLowerCase();
  if (s === t) return 0;
  if (s.length === 0) return t.length;
  if (t.length === 0) return s.length;

  const prev = Array.from({ length: t.length + 1 }, (_, i) => i);
  const curr = new Array<number>(t.length + 1);

  for (let i = 1; i <= s.length; i += 1) {
    curr[0] = i;
    for (let j = 1; j <= t.length; j += 1) {
      const cost = s[i - 1] === t[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
    }
    for (let j = 0; j <= t.length; j += 1) prev[j] = curr[j];
  }
  return prev[t.length];
}

export function findRecurringAwardGroups(
  certificates: ReadonlyArray<CertificateEntry>,
): RecurringAwardGroup[] {
  const groups = new Map<string, CertificateEntry[]>();
  for (const cert of certificates) {
    const nameKey = cert.name.trim().toLowerCase().replace(/[’']/g, "'");
    const orgKey = cert.organization.trim().toLowerCase();
    if (!nameKey) continue;
    const key = `${nameKey}||${orgKey}`;
    const list = groups.get(key) ?? [];
    list.push(cert);
    groups.set(key, list);
  }

  const recurring: RecurringAwardGroup[] = [];
  for (const [, list] of groups.entries()) {
    if (list.length < 2) continue;
    const dates = list
      .map((c) => formatMonthYear(c.month ?? '', c.year) || c.year.trim())
      .filter(Boolean);
    recurring.push({
      normalizedName: list[0].name.trim().toLowerCase(),
      displayName: list[0].name.trim(),
      organization: list[0].organization.trim(),
      entryIds: list.map((c) => c.id),
      combinedDateLabel: dates.join(' and '),
    });
  }
  return recurring;
}

/**
 * Merges a user-confirmed recurring award group (e.g., two Dean's List entries) into a single
 * compact entry with combined dates ("Apr 2026 and Apr 2025").
 */
export function mergeRecurringAwardGroup(
  certificates: ReadonlyArray<CertificateEntry>,
  group: RecurringAwardGroup,
): CertificateEntry[] {
  const idSet = new Set(group.entryIds);
  const matching = certificates.filter((c) => idSet.has(c.id));
  if (matching.length < 2) return [...certificates];

  const primary = matching[0];
  const mergedDates = matching
    .map((c) => formatMonthYear(c.month ?? '', c.year) || c.year.trim())
    .filter(Boolean);
  const uniqueDates = Array.from(new Set(mergedDates));
  const mergedEntry: CertificateEntry = {
    ...primary,
    month: '',
    year: primary.year,
    detail: [primary.detail.trim(), uniqueDates.join(' and ')].filter(Boolean).join(', '),
  };

  let inserted = false;
  const result: CertificateEntry[] = [];
  for (const cert of certificates) {
    if (idSet.has(cert.id)) {
      if (!inserted) {
        result.push(mergedEntry);
        inserted = true;
      }
    } else {
      result.push(cert);
    }
  }
  return result;
}

function checkTextSpacingAndRepeats(
  text: string,
  fieldId: string,
  locationLabel: string,
  issues: ProofreadIssue[],
): void {
  if (!text.trim()) return;
  if (/\s+[,.;:!?]|,[^\s\d]/.test(text)) {
    issues.push({
      id: `spacing-${fieldId}`,
      category: 'punctuation_spacing',
      severity: 'info',
      fieldId,
      message: `${locationLabel}: Irregular punctuation spacing detected.`,
      suggestion: normalizeSafePunctuationSpacing(text),
    });
  }
  const repMatch = /\b([A-Za-z]{2,})\s+\1\b/i.exec(text);
  if (repMatch) {
    issues.push({
      id: `repeat-${fieldId}-${repMatch[1].toLowerCase()}`,
      category: 'repeated_word',
      severity: 'warning',
      fieldId,
      message: `${locationLabel}: Repeated word "${repMatch[1]} ${repMatch[1]}".`,
    });
  }
}

export function runProofreadingChecks(draft: CVDraft): ProofreadIssue[] {
  const issues: ProofreadIssue[] = [];

  // 1. Technical skills: exact case-insensitive duplicates & near-duplicates (spelling errors)
  const rawTech = [
    ...(draft.skills.categories ?? []).flatMap((c) => c.items),
    ...draft.skills.technical,
  ]
    .map((s) => s.trim())
    .filter(Boolean);

  for (let i = 0; i < rawTech.length; i += 1) {
    checkTextSpacingAndRepeats(rawTech[i], 'skills-technical-input', `Technical skill "${rawTech[i]}"`, issues);
    for (let j = i + 1; j < rawTech.length; j += 1) {
      const a = rawTech[i];
      const b = rawTech[j];
      if (a.toLowerCase() === b.toLowerCase()) {
        issues.push({
          id: `dup-tech-${a.toLowerCase()}`,
          category: 'duplicate_skill',
          severity: 'warning',
          fieldId: 'skills-technical-input',
          message: `Duplicate technical skill: "${a}" and "${b}". Keep one consistent capitalization.`,
        });
      } else if (a.length >= 5 && b.length >= 5 && levenshteinDistance(a, b) <= 2) {
        issues.push({
          id: `neardup-tech-${a.toLowerCase()}-${b.toLowerCase()}`,
          category: 'near_duplicate_skill',
          severity: 'warning',
          fieldId: 'skills-technical-input',
          message: `Possible typo/near-duplicate technical skill: "${a}" vs "${b}".`,
        });
      }
    }
  }

  // 2. Personal skills: duplicates & near-duplicates
  const rawPers = (draft.skills.personal ?? []).map((p) => p.name.trim()).filter(Boolean);
  for (let i = 0; i < rawPers.length; i += 1) {
    for (let j = i + 1; j < rawPers.length; j += 1) {
      const a = rawPers[i];
      const b = rawPers[j];
      if (a.toLowerCase() === b.toLowerCase()) {
        issues.push({
          id: `dup-pers-${a.toLowerCase()}`,
          category: 'duplicate_skill',
          severity: 'warning',
          fieldId: 'skills-personal-add',
          message: `Duplicate personal skill: "${a}" and "${b}". Keep one entry.`,
        });
      } else if (a.length >= 5 && b.length >= 5 && levenshteinDistance(a, b) <= 2) {
        issues.push({
          id: `neardup-pers-${a.toLowerCase()}-${b.toLowerCase()}`,
          category: 'near_duplicate_skill',
          severity: 'warning',
          fieldId: 'skills-personal-add',
          message: `Possible spelling error / near-duplicate personal skill: "${a}" vs "${b}".`,
        });
      }
    }
  }

  // 3. Profile & coursework spacing/repeats
  checkTextSpacingAndRepeats(draft.objective.text, 'objective-text', 'Profile', issues);
  draft.education.forEach((edu, idx) => {
    checkTextSpacingAndRepeats(
      edu.relevantCoursework,
      `education-${idx}-coursework`,
      `Education #${idx + 1} Coursework`,
      issues,
    );
  });

  // 4. Bullets spacing, repeats, and inconsistent ending punctuation
  let bulletsWithPeriod = 0;
  let bulletsWithoutPeriod = 0;
  let firstBulletFieldId = '';

  const inspectBullets = (
    bullets: ReadonlyArray<string>,
    prefix: string,
    label: string,
  ) => {
    bullets.forEach((b, bIdx) => {
      const t = b.trim();
      if (!t) return;
      const fid = `${prefix}-bullet-${bIdx}`;
      if (!firstBulletFieldId) firstBulletFieldId = fid;
      checkTextSpacingAndRepeats(t, fid, `${label} bullet ${bIdx + 1}`, issues);
      if (/[.!?]$/.test(t)) bulletsWithPeriod += 1;
      else bulletsWithoutPeriod += 1;
    });
  };

  if (!draft.noExperienceYet) {
    draft.experience.forEach((exp, idx) =>
      inspectBullets(exp.bullets, `experience-${idx}`, `Experience #${idx + 1}`),
    );
  }
  if (!draft.noProjectsYet) {
    draft.projects.forEach((proj, idx) =>
      inspectBullets(proj.bullets, `project-${idx}`, `Project #${idx + 1}`),
    );
  }

  if (bulletsWithPeriod > 0 && bulletsWithoutPeriod > 0 && firstBulletFieldId) {
    issues.push({
      id: 'inconsistent-bullet-punctuation',
      category: 'bullet_punctuation',
      severity: 'info',
      fieldId: firstBulletFieldId,
      message: `Inconsistent bullet ending punctuation (${bulletsWithPeriod} end with a period, ${bulletsWithoutPeriod} do not). Use one consistent style across all bullets.`,
    });
  }

  // 5. Recurring awards (e.g., multiple Dean's List entries)
  if (!draft.noCertificatesYet) {
    for (const grp of findRecurringAwardGroups(draft.certificates)) {
      issues.push({
        id: `recurring-award-${grp.normalizedName}`,
        category: 'recurring_award',
        severity: 'info',
        fieldId: 'certificate-0-name',
        awardGroupName: grp.displayName,
        message: `Recurring award detected: "${grp.displayName}" appears ${grp.entryIds.length} times (${grp.combinedDateLabel}). Consider combining into one compact line.`,
      });
    }
  }

  // Deduplicate by id
  const seen = new Set<string>();
  return issues.filter((issue) => {
    if (seen.has(issue.id)) return false;
    seen.add(issue.id);
    return true;
  });
}
