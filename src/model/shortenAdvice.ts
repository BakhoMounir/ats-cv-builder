import { MAX_CV_PAGES, type PdfLayoutItem } from '../exporters/pdf';
import { OBJECTIVE_RECOMMENDED_MAX_WORDS } from './constants';
import { countWords } from './guidance';
import { formatShortVisibleUrl } from './links';
import { findRecurringAwardGroups } from './proofread';
import type { CVDraft, NormalizedCV } from './types';
import { countNonEmptyBullets } from './validation';

export interface ShortenSuggestion {
  id: string;
  locationLabel: string;
  fieldId: string;
  excerpt: string;
  advice: string;
  onOverflowPage: boolean;
  score: number;
}

const SECTION_NAMES: Record<PdfLayoutItem['section'], string> = {
  objective: 'Career Objective',
  education: 'Education',
  experience: 'Experience',
  projects: 'Projects',
  publications: 'Publications',
  certificates: 'Certificates and Awards',
  skills: 'Skills',
  languages: 'Languages',
  extracurriculars: 'Extracurricular Activities',
  custom: 'Custom Section',
};

/**
 * Estimates the exact number of rendered PDF lines that spill past targetPages
 * directly from pdf-lib's actual layout items.
 */
export function estimateOverflowLines(
  layoutItems: ReadonlyArray<PdfLayoutItem>,
  targetPages: 1 | 2,
): number {
  let lines = 0;
  for (const item of layoutItems) {
    if (item.kind === 'entry' && item.section !== 'education' && item.section !== 'publications') {
      continue;
    }
    if (item.startPage > targetPages) {
      lines += item.lineCount;
    } else if (item.endPage > targetPages) {
      lines += Math.max(1, Math.ceil(item.lineCount / 2));
    }
  }
  return Math.max(1, lines);
}

/**
 * Resolves the exact DOM bullet textarea ID in the editor even when the draft contains blank bullets.
 */
function resolveDraftBulletFieldId(
  sectionPrefix: 'experience' | 'project' | 'extracurricular',
  draftEntries: ReadonlyArray<{ id: string; bullets: string[] }>,
  entryId: string | undefined,
  normalizedBulletIndex: number | undefined,
  fallbackFieldId: string,
): string {
  if (!entryId || normalizedBulletIndex === undefined) return fallbackFieldId;
  const draftIdx = draftEntries.findIndex((e) => e.id === entryId);
  if (draftIdx < 0) return fallbackFieldId;
  const bullets = draftEntries[draftIdx].bullets;
  let seenNonEmpty = 0;
  for (let i = 0; i < bullets.length; i += 1) {
    if (bullets[i].trim().length > 0) {
      if (seenNonEmpty === normalizedBulletIndex) {
        return `${sectionPrefix}-${draftIdx}-bullet-${i}`;
      }
      seenNonEmpty += 1;
    }
  }
  return `${sectionPrefix}-${draftIdx}-bullet-0`;
}

function hasMetric(text: string): boolean {
  return /\d+(?:\.\d+)?\s*(?:%|×|x\b|ms\b|s\b|gb\b|mb\b|f1\b|fps\b)/i.test(text);
}

/**
 * Deterministic "What to shorten" suggestion engine.
 * Surfaces 3–5 specific, prioritized suggestions when pageCount > MAX_CV_PAGES (2),
 * respecting all bullet minimums and mandatory section rules.
 */
export function buildShortenSuggestions(
  draft: CVDraft,
  normalizedCv: NormalizedCV,
  layoutItems: ReadonlyArray<PdfLayoutItem>,
  pageCount: number,
  targetPages: 1 | 2 = MAX_CV_PAGES,
): ShortenSuggestion[] {
  if (pageCount <= targetPages) return [];

  const candidates: ShortenSuggestion[] = [];
  const usedIds = new Set<string>();

  const addCandidate = (suggestion: ShortenSuggestion) => {
    if (usedIds.has(suggestion.id)) return;
    usedIds.add(suggestion.id);
    candidates.push(suggestion);
  };

  // Helper to check if an entry spans from page <= 2 onto page >= 3
  const entrySpanMap = new Map<string, PdfLayoutItem>();
  for (const item of layoutItems) {
    if (item.kind === 'entry' && item.entryId) {
      entrySpanMap.set(item.entryId, item);
    }
  }

  // 0. Link-specific overflow suggestions (header links > 3, multi-link projects, long visible URLs)
  const visibleHeaderLinks = (draft.contact.professionalLinks ?? []).filter(
    (l) => l.visible !== false && l.url.trim().length > 0,
  );
  if (visibleHeaderLinks.length > 3) {
    addCandidate({
      id: 'links-header-count',
      locationLabel: 'Contact & Header → Professional Links',
      fieldId: 'header-link-0-url',
      excerpt: `${visibleHeaderLinks.length} links in header`,
      advice:
        'Keep your 3 most relevant links in the header and move secondary profiles (such as Google Scholar or ORCID) to their related section (~1 line saved).',
      onOverflowPage: false,
      score: 72,
    });
  }

  draft.projects.forEach((proj, idx) => {
    const visibleProjLinks = (proj.links ?? []).filter(
      (l) => l.visible !== false && l.url.trim().length > 0,
    );
    const hasLongVisibleUrl = visibleProjLinks.some(
      (l) =>
        (l.displayMode === 'full-url' || l.displayMode === 'short-url') &&
        formatShortVisibleUrl(l.url).length > 48,
    );
    if (visibleProjLinks.length > 3 || hasLongVisibleUrl) {
      addCandidate({
        id: `links-proj-${proj.id}`,
        locationLabel: `Projects → ${proj.title || `Project #${idx + 1}`}`,
        fieldId: `project-${idx}-link-0-url`,
        excerpt: `${visibleProjLinks.length} project links`,
        advice: hasLongVisibleUrl
          ? 'Switch long project URLs to "Platform label" or "Hyperlinked title" to reclaim 1–2 wrapped lines.'
          : 'Hyperlink the primary repository on the project title or keep the 2–3 most useful links.',
        onOverflowPage: false,
        score: 76,
      });
    }
  });

  // 0b. Publication descriptions that can be condensed to save lines
  (draft.publications ?? []).forEach((pub, idx) => {
    if (pub.visible === false) return;
    if (pub.description.trim().length > 90) {
      addCandidate({
        id: `pub-desc-${pub.id}`,
        locationLabel: `Publications → ${pub.title || `Publication #${idx + 1}`}`,
        fieldId: `publication-${idx}-description`,
        excerpt: pub.description.trim().slice(0, 72),
        advice:
          'Condense the publication description to one short clause (or omit it if the key result already appears in your Profile) to save 1–2 lines.',
        onOverflowPage: layoutItems.some(
          (li) => li.section === 'publications' && li.entryId === pub.id && li.endPage > targetPages,
        ),
        score: 78,
      });
    }
  });

  // 0c. Recurring awards (e.g. multiple Dean's List entries) that can be combined cleanly
  if (!draft.noCertificatesYet) {
    for (const grp of findRecurringAwardGroups(draft.certificates)) {
      const savedLines = grp.entryIds.length - 1;
      addCandidate({
        id: `merge-award-${grp.normalizedName}`,
        locationLabel: `Certificates and Awards → ${grp.displayName}`,
        fieldId: 'certificate-0-name',
        excerpt: `${grp.entryIds.length} separate entries (${grp.combinedDateLabel})`,
        advice: `Combine the ${grp.entryIds.length} "${grp.displayName}" entries into one compact line (${grp.combinedDateLabel}) to save ~${savedLines} ${savedLines === 1 ? 'line' : 'lines'}.`,
        onOverflowPage: false,
        score: 86,
      });
    }
  }

  // 1. Specific overflow bullets of entries that start on page <= targetPages and spill past targetPages
  for (const item of layoutItems) {
    if (item.kind !== 'bullet' || item.endPage <= targetPages) continue;
    const parentEntry = item.entryId ? entrySpanMap.get(item.entryId) : undefined;
    const spansBoundary = Boolean(parentEntry && parentEntry.startPage <= targetPages);
    const bulletNum = (item.bulletIndex ?? 0) + 1;
    const entryName = item.entryTitle || 'Entry';

    let fieldId = item.fieldId;
    let canRemove = false;
    let minHint = '';

    if (item.section === 'experience') {
      fieldId = resolveDraftBulletFieldId(
        'experience',
        draft.experience,
        item.entryId,
        item.bulletIndex,
        item.fieldId,
      );
      const exp = draft.experience.find((e) => e.id === item.entryId);
      if (exp) {
        const count = countNonEmptyBullets(exp.bullets);
        const min = exp.priority === 'key' ? 3 : 1;
        canRemove = count > min;
        minHint =
          exp.priority === 'key'
            ? 'Key entries still need at least 3 bullets.'
            : 'Supporting entries still need at least 1 bullet.';
      }
    } else if (item.section === 'projects') {
      fieldId = resolveDraftBulletFieldId(
        'project',
        draft.projects,
        item.entryId,
        item.bulletIndex,
        item.fieldId,
      );
      const proj = draft.projects.find((p) => p.id === item.entryId);
      if (proj) {
        canRemove = countNonEmptyBullets(proj.bullets) > 1;
        minHint = 'Keep at least 1 contribution bullet for this project.';
      }
    } else if (item.section === 'extracurriculars') {
      fieldId = resolveDraftBulletFieldId(
        'extracurricular',
        draft.extracurriculars,
        item.entryId,
        item.bulletIndex,
        item.fieldId,
      );
      const extra = draft.extracurriculars.find((e) => e.id === item.entryId);
      if (extra) {
        const count = countNonEmptyBullets(extra.bullets);
        const min = extra.priority === 'key' ? 3 : 1;
        canRemove = count > min;
        minHint =
          extra.priority === 'key'
            ? 'Key entries still need at least 3 bullets.'
            : 'Supporting entries still need at least 1 bullet.';
      }
    }

    const wrapInfo =
      item.lineCount >= 3
        ? `wraps to ${item.lineCount} lines and spills onto page ${item.endPage}`
        : `spills onto page ${item.endPage}`;

    const metricGuidance = hasMetric(item.excerpt)
      ? 'Keep the baseline, metric, and test condition; trim secondary setup details.'
      : canRemove
        ? `Shorten it to 1–2 lines or remove it if another bullet already proves this skill. ${minHint}`
        : `Shorten it to 1–2 lines by keeping only what you personally changed and the clearest outcome. ${minHint}`;

    addCandidate({
      id: `overflow-${item.id}`,
      locationLabel: `${SECTION_NAMES[item.section]} → ${entryName} → Bullet ${bulletNum}`,
      fieldId,
      excerpt: item.excerpt,
      advice: `This bullet ${wrapInfo}. ${metricGuidance}`,
      onOverflowPage: true,
      score: (spansBoundary ? 98 : 82) + item.lineCount * 3,
    });
  }

  // 2. Long wrapping bullets (3+ lines) anywhere in the CV (high space savings)
  for (const item of layoutItems) {
    if (item.kind !== 'bullet' || item.lineCount < 3) continue;
    const bulletNum = (item.bulletIndex ?? 0) + 1;
    const entryName = item.entryTitle || 'Entry';

    let fieldId = item.fieldId;
    if (item.section === 'experience') {
      fieldId = resolveDraftBulletFieldId(
        'experience',
        draft.experience,
        item.entryId,
        item.bulletIndex,
        item.fieldId,
      );
    } else if (item.section === 'projects') {
      fieldId = resolveDraftBulletFieldId(
        'project',
        draft.projects,
        item.entryId,
        item.bulletIndex,
        item.fieldId,
      );
    } else if (item.section === 'extracurriculars') {
      fieldId = resolveDraftBulletFieldId(
        'extracurricular',
        draft.extracurriculars,
        item.entryId,
        item.bulletIndex,
        item.fieldId,
      );
    }

    const specificHint = hasMetric(item.excerpt)
      ? 'Keep what you tested, the baseline, and the measured result; remove setup details already covered elsewhere.'
      : 'Keep what you personally built or changed and the concrete outcome; trim routine context.';

    addCandidate({
      id: `wrap-${item.id}`,
      locationLabel: `${SECTION_NAMES[item.section]} → ${entryName} → Bullet ${bulletNum}`,
      fieldId,
      excerpt: item.excerpt,
      advice: `Wraps to ${item.lineCount} lines. ${specificHint}`,
      onOverflowPage: item.endPage > MAX_CV_PAGES,
      score: 76 + item.lineCount * 5 + (item.endPage > MAX_CV_PAGES ? 10 : 0),
    });
  }

  // 3. Experience & Extracurricular entries with removable bullet headroom (respecting 3–5 / 1–2 minimums)
  draft.experience.forEach((exp, idx) => {
    if (draft.noExperienceYet) return;
    const count = countNonEmptyBullets(exp.bullets);
    const title = exp.role.trim() || exp.organization.trim() || `Experience #${idx + 1}`;
    const entryLayout = entrySpanMap.get(exp.id);
    const overflows = Boolean(entryLayout && entryLayout.endPage > MAX_CV_PAGES);

    if (exp.priority === 'supporting' && count === 2) {
      addCandidate({
        id: `exp-supporting-${exp.id}`,
        locationLabel: `Experience → ${title}`,
        fieldId: `experience-${idx}-bullet-1`,
        excerpt: `Supporting entry with ${count} bullets`,
        advice:
          'This is a Supporting entry with 2 bullets. If both describe routine duties, keep the one with the clearest outcome (Supporting entries still need at least 1 bullet).',
        onOverflowPage: overflows,
        score: 88 + (overflows ? 6 : 0),
      });
    } else if (exp.priority === 'key' && count >= 4) {
      addCandidate({
        id: `exp-key-${exp.id}`,
        locationLabel: `Experience → ${title}`,
        fieldId: `experience-${idx}-bullet-${count - 1}`,
        excerpt: `Key entry with ${count} bullets`,
        advice: `This is a Key entry with ${count} bullets. Consider removing a bullet that repeats a contribution or tightening overlapping details (Key entries still need at least 3 bullets).`,
        onOverflowPage: overflows,
        score: 84 + (count - 3) * 4 + (overflows ? 6 : 0),
      });
    }
  });

  draft.extracurriculars.forEach((extra, idx) => {
    const count = countNonEmptyBullets(extra.bullets);
    const title = extra.role.trim() || extra.organization.trim() || `Activity #${idx + 1}`;
    const entryLayout = entrySpanMap.get(extra.id);
    const overflows = Boolean(entryLayout && entryLayout.endPage > MAX_CV_PAGES);

    if (extra.priority === 'supporting' && count === 2) {
      addCandidate({
        id: `extra-supporting-${extra.id}`,
        locationLabel: `Extracurricular Activities → ${title}`,
        fieldId: `extracurricular-${idx}-bullet-1`,
        excerpt: `Supporting activity with ${count} bullets`,
        advice:
          'This is a Supporting activity with 2 bullets. Keep the single bullet with the clearest responsibility or outcome, or omit this optional section if it adds less evidence than your projects.',
        onOverflowPage: overflows,
        score: 86 + (overflows ? 6 : 0),
      });
    } else if (extra.priority === 'key' && count >= 4) {
      addCandidate({
        id: `extra-key-${extra.id}`,
        locationLabel: `Extracurricular Activities → ${title}`,
        fieldId: `extracurricular-${idx}-bullet-${count - 1}`,
        excerpt: `Key activity with ${count} bullets`,
        advice: `This is a Key activity with ${count} bullets. Consider removing a bullet that overlaps with another contribution (Key entries still need at least 3 bullets).`,
        onOverflowPage: overflows,
        score: 80 + (overflows ? 6 : 0),
      });
    }
  });

  // 4. Long Career Objective (> 70 words or >= 5 PDF lines)
  const objWords = countWords(normalizedCv.objective);
  const objLayout = layoutItems.find((i) => i.id === 'objective');
  if (objWords > OBJECTIVE_RECOMMENDED_MAX_WORDS || (objLayout && objLayout.lineCount >= 5)) {
    addCandidate({
      id: 'shorten-objective',
      locationLabel: 'Career Objective',
      fieldId: 'objective-text',
      excerpt: `${objWords} words (${objLayout?.lineCount ?? 0} lines)`,
      advice:
        'Keep your target role and strongest example, and shorten background details that already appear under Education (45–70 words recommended).',
      onOverflowPage: Boolean(objLayout && objLayout.endPage > MAX_CV_PAGES),
      score: 85 + Math.min(10, Math.max(0, objWords - OBJECTIVE_RECOMMENDED_MAX_WORDS) / 3),
    });
  }

  // 5. Optional Education coursework / academic activities
  for (const item of layoutItems) {
    if (item.kind === 'coursework' && item.lineCount >= 2) {
      addCandidate({
        id: `shorten-${item.id}`,
        locationLabel: `Education → ${item.entryTitle || 'Degree'} → Relevant Coursework`,
        fieldId: item.fieldId,
        excerpt: item.excerpt,
        advice: `Spans ${item.lineCount} lines. Keep only courses directly relevant to your target role, or omit coursework already proven by your projects.`,
        onOverflowPage: item.endPage > MAX_CV_PAGES,
        score: 78 + item.lineCount * 2,
      });
    } else if (item.kind === 'activities') {
      addCandidate({
        id: `shorten-${item.id}`,
        locationLabel: `Education → ${item.entryTitle || 'Degree'} → Academic Activities`,
        fieldId: item.fieldId,
        excerpt: item.excerpt,
        advice:
          'Optional field. Consider removing it if it repeats details already shown in Projects or Extracurricular Activities.',
        onOverflowPage: item.endPage > MAX_CV_PAGES,
        score: 74,
      });
    }
  }

  // 6. Certificates and Awards (when >= 2 credentials, suggest reviewing less-relevant ones first)
  if (!draft.noCertificatesYet && draft.certificates.length >= 2) {
    const certItems = layoutItems.filter((i) => i.kind === 'certificate');
    const lastCert = certItems[certItems.length - 1];
    if (lastCert) {
      addCandidate({
        id: `shorten-${lastCert.id}`,
        locationLabel: `Certificates and Awards → ${lastCert.entryTitle || 'Credential'}`,
        fieldId: lastCert.fieldId,
        excerpt: lastCert.excerpt,
        advice:
          'If this credential has little relevance to your target role, consider omitting it before cutting a project result.',
        onOverflowPage: lastCert.endPage > MAX_CV_PAGES,
        score: 79 + (lastCert.endPage > MAX_CV_PAGES ? 5 : 0),
      });
    }
  }

  // 7. Secondary projects (ONLY when > 1 project exists — always keep at least 1 project)
  if (draft.projects.length > 1) {
    draft.projects.forEach((proj, idx) => {
      const count = countNonEmptyBullets(proj.bullets);
      if (count >= 3) {
        const title = proj.title.trim() || `Project #${idx + 1}`;
        const entryLayout = entrySpanMap.get(proj.id);
        addCandidate({
          id: `proj-trim-${proj.id}`,
          locationLabel: `Projects → ${title}`,
          fieldId: `project-${idx}-bullet-${count - 1}`,
          excerpt: `${count} bullets`,
          advice: `This project has ${count} bullets. Keep the strongest implementation and evaluation bullets, and consider trimming secondary details (projects need at least 1 bullet).`,
          onOverflowPage: Boolean(entryLayout && entryLayout.endPage > MAX_CV_PAGES),
          score: 77 + (entryLayout && entryLayout.endPage > MAX_CV_PAGES ? 7 : 0),
        });
      }
    });
  }

  // 8. Fallback: if fewer than 3 suggestions, pick highest-line entries and ask which contribution matters most
  if (candidates.length < 3) {
    const entriesByLines = layoutItems
      .filter((i) => i.kind === 'entry' && i.section !== 'education')
      .sort((a, b) => b.lineCount - a.lineCount);

    for (const item of entriesByLines) {
      if (candidates.length >= 3) break;
      addCandidate({
        id: `fallback-${item.id}`,
        locationLabel: `${SECTION_NAMES[item.section]} → ${item.entryTitle || 'Entry'}`,
        fieldId: item.fieldId,
        excerpt: `${item.lineCount} lines on page ${item.startPage}${item.endPage !== item.startPage ? `–${item.endPage}` : ''}`,
        advice:
          'Ask which contribution in this entry best supports your target role, and tighten secondary wording to recover 1–2 lines.',
        onOverflowPage: item.endPage > MAX_CV_PAGES,
        score: 60 + item.lineCount,
      });
    }
  }

  // Sort deterministically by score descending, then stable ID ascending, and return top 3–5
  candidates.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.id.localeCompare(b.id);
  });

  // Avoid duplicate fieldId suggestions so every suggestion jumps to a distinct editable target
  const distinct: ShortenSuggestion[] = [];
  const seenFields = new Set<string>();
  for (const c of candidates) {
    if (seenFields.has(c.fieldId)) continue;
    seenFields.add(c.fieldId);
    distinct.push(c);
    if (distinct.length >= 5) break;
  }

  return distinct;
}
