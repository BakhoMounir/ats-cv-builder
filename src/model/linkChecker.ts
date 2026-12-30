import {
  formatShortVisibleUrl,
  isPlaceholderOrLocalUrl,
  isSafeHttpUrl,
  isUnsafeUrlScheme,
} from './links';
import type { CVDraft, CVLink, ValidationError } from './types';

export type LinkIssueSeverity = 'error' | 'warning' | 'suggestion';

export interface LinkReadabilityIssue {
  id: string;
  severity: LinkIssueSeverity;
  section: string;
  entryName: string;
  linkLabel: string;
  reason: string;
  suggestion: string;
  fieldId: string;
}

interface CollectedLink {
  link: CVLink;
  section: string;
  entryName: string;
  fieldId: string;
  context: 'header' | 'project' | 'section' | 'entry';
}

function collectAllDraftLinks(draft: CVDraft): CollectedLink[] {
  const out: CollectedLink[] = [];

  (draft.contact.professionalLinks ?? []).forEach((link, idx) => {
    out.push({
      link,
      section: 'Contact & Header',
      entryName: 'Professional Links',
      fieldId: `header-link-${idx}-url`,
      context: 'header',
    });
  });

  draft.education.forEach((edu, idx) => {
    (edu.links ?? []).forEach((link, lIdx) => {
      out.push({
        link,
        section: 'Education',
        entryName: edu.degreeName || edu.universityName || `Education #${idx + 1}`,
        fieldId: `education-${idx}-link-${lIdx}-url`,
        context: 'entry',
      });
    });
  });

  draft.experience.forEach((exp, idx) => {
    (exp.links ?? []).forEach((link, lIdx) => {
      out.push({
        link,
        section: 'Experience',
        entryName: exp.role || exp.organization || `Experience #${idx + 1}`,
        fieldId: `experience-${idx}-link-${lIdx}-url`,
        context: 'entry',
      });
    });
  });

  draft.projects.forEach((proj, idx) => {
    (proj.links ?? []).forEach((link, lIdx) => {
      out.push({
        link,
        section: 'Projects',
        entryName: proj.title || `Project #${idx + 1}`,
        fieldId: `project-${idx}-link-${lIdx}-url`,
        context: 'project',
      });
    });
  });

  (draft.publicationLinks ?? []).forEach((link, lIdx) => {
    out.push({
      link,
      section: 'Publications',
      entryName: 'Publications (Section Links)',
      fieldId: `publications-seclink-link-${lIdx}-url`,
      context: 'section',
    });
  });

  (draft.publications ?? []).forEach((pub, idx) => {
    if (pub.visible === false) return;
    (pub.links ?? []).forEach((link, lIdx) => {
      out.push({
        link,
        section: 'Publications',
        entryName: pub.title || `Publication #${idx + 1}`,
        fieldId: `publication-${idx}-link-${lIdx}-url`,
        context: 'entry',
      });
    });
  });

  draft.certificates.forEach((cert, idx) => {
    (cert.links ?? []).forEach((link, lIdx) => {
      out.push({
        link,
        section: 'Certificates and Awards',
        entryName: cert.name || `Certificate #${idx + 1}`,
        fieldId: `certificate-${idx}-link-${lIdx}-url`,
        context: 'entry',
      });
    });
  });

  draft.extracurriculars.forEach((ex, idx) => {
    (ex.links ?? []).forEach((link, lIdx) => {
      out.push({
        link,
        section: 'Extracurricular Activities',
        entryName: ex.role || ex.organization || `Activity #${idx + 1}`,
        fieldId: `extracurricular-${idx}-link-${lIdx}-url`,
        context: 'entry',
      });
    });
  });

  (draft.customSections ?? []).forEach((sec) => {
    (sec.sectionLinks ?? []).forEach((link, lIdx) => {
      out.push({
        link,
        section: sec.title || 'Custom Section',
        entryName: `${sec.title || 'Custom Section'} (Section Links)`,
        fieldId: `custom-${sec.id}-seclink-${lIdx}-url`,
        context: 'section',
      });
    });
    sec.entries.forEach((entry, eIdx) => {
      (entry.links ?? []).forEach((link, lIdx) => {
        out.push({
          link,
          section: sec.title || 'Custom Section',
          entryName: entry.heading || `Entry #${eIdx + 1}`,
          fieldId: `custom-${sec.id}-entry-${eIdx}-link-${lIdx}-url`,
          context: 'entry',
        });
      });
    });
  });

  return out;
}

/**
 * Runs the Links and Contact Information Readability Checker locally in the browser.
 * Never mutates user data or makes network requests.
 */
export function runLinkReadabilityChecker(draft: CVDraft): LinkReadabilityIssue[] {
  const issues: LinkReadabilityIssue[] = [];
  const collected = collectAllDraftLinks(draft);
  const seenDestinations = new Map<string, CollectedLink>();

  // 1. Header count recommendation (> 3 visible links)
  const visibleHeaderLinks = (draft.contact.professionalLinks ?? []).filter(
    (l) => l.visible !== false && l.url.trim().length > 0,
  );
  if (visibleHeaderLinks.length > 3) {
    issues.push({
      id: 'header-too-many-links',
      severity: 'warning',
      section: 'Contact & Header',
      entryName: 'Professional Links',
      linkLabel: `${visibleHeaderLinks.length} header links`,
      reason: 'More than three links in the header can reduce visual clarity.',
      suggestion:
        'Consider keeping your three most relevant professional links in the header and moving additional links to related sections.',
      fieldId: 'header-link-0-url',
    });
  }

  // 2. Per-project link count recommendation (> 3 visible links)
  draft.projects.forEach((proj, idx) => {
    const visibleProjLinks = (proj.links ?? []).filter(
      (l) => l.visible !== false && l.url.trim().length > 0,
    );
    if (visibleProjLinks.length > 3) {
      issues.push({
        id: `project-${proj.id}-many-links`,
        severity: 'warning',
        section: 'Projects',
        entryName: proj.title || `Project #${idx + 1}`,
        linkLabel: `${visibleProjLinks.length} project links`,
        reason: 'More than three links on one project may clutter the entry or cause extra wrapping.',
        suggestion:
          'Prioritize the 2–3 most useful resources (for example, Source Code + Live Demo) or hyperlink the project title.',
        fieldId: `project-${idx}-link-0-url`,
      });
    }
  });

  // 3. Individual link checks
  for (const item of collected) {
    const { link, section, entryName, fieldId, context } = item;
    if (link.visible === false) continue;

    const url = link.url.trim();
    const label = (link.label ?? '').trim();
    const linkLabel = label || link.type || formatShortVisibleUrl(url) || 'Unnamed link';

    // Errors
    if (!url) {
      issues.push({
        id: `${link.id}-missing-url`,
        severity: 'error',
        section,
        entryName,
        linkLabel,
        reason: 'Enabled link entry is missing a URL.',
        suggestion: 'Enter a valid https:// URL, hide this link, or remove it.',
        fieldId,
      });
      continue;
    }

    if (isUnsafeUrlScheme(url)) {
      issues.push({
        id: `${link.id}-unsafe-scheme`,
        severity: 'error',
        section,
        entryName,
        linkLabel,
        reason: 'Unsupported or unsafe URL scheme detected (javascript:, data:, file:, or vbscript:).',
        suggestion: 'Replace with a standard public https:// web URL.',
        fieldId,
      });
      continue;
    }

    if (!isSafeHttpUrl(url)) {
      issues.push({
        id: `${link.id}-invalid-url`,
        severity: 'error',
        section,
        entryName,
        linkLabel,
        reason: 'URL is not a valid HTTP/HTTPS web address.',
        suggestion: 'Include the full https:// prefix and a valid domain name.',
        fieldId,
      });
      continue;
    }

    if (link.displayMode === 'custom-label' && !label) {
      issues.push({
        id: `${link.id}-empty-custom-label`,
        severity: 'error',
        section,
        entryName,
        linkLabel,
        reason: 'Display mode is set to "Custom label" but the custom display text is empty.',
        suggestion: 'Enter a concise label (for example, "Live Demo" or "Source Code") or choose another display mode.',
        fieldId: fieldId.replace(/-url$/, '-label'),
      });
    }

    // Duplicate destination check
    const normDest = url.toLowerCase().replace(/\/+$/, '');
    const existing = seenDestinations.get(normDest);
    if (existing) {
      issues.push({
        id: `${link.id}-duplicate`,
        severity: 'warning',
        section,
        entryName,
        linkLabel,
        reason: `Duplicate destination URL (also used in ${existing.section} → ${existing.entryName}).`,
        suggestion: 'Remove the duplicate link or point it to a distinct resource.',
        fieldId,
      });
    } else {
      seenDestinations.set(normDest, item);
    }

    // Placeholder / localhost / private link check
    const suspicious = isPlaceholderOrLocalUrl(url);
    if (suspicious === 'placeholder') {
      issues.push({
        id: `${link.id}-placeholder`,
        severity: 'warning',
        section,
        entryName,
        linkLabel,
        reason: 'This looks like a placeholder URL (example.com or sample handle).',
        suggestion: 'Replace it with your real public profile or project link before exporting.',
        fieldId,
      });
    } else if (suspicious === 'localhost') {
      issues.push({
        id: `${link.id}-localhost`,
        severity: 'warning',
        section,
        entryName,
        linkLabel,
        reason: 'Localhost URLs cannot be opened by recruiters.',
        suggestion: 'Deploy the project publicly or link to the source repository instead.',
        fieldId,
      });
    } else if (suspicious === 'private') {
      issues.push({
        id: `${link.id}-private`,
        severity: 'warning',
        section,
        entryName,
        linkLabel,
        reason: 'This link looks like a private or temporary share URL that may require login.',
        suggestion: 'Verify public read access or use a permanent public link.',
        fieldId,
      });
    }

    // Very long visible URL warning
    if (
      (link.displayMode === 'full-url' || link.displayMode === 'short-url') &&
      formatShortVisibleUrl(url).length > 52
    ) {
      issues.push({
        id: `${link.id}-long-visible-url`,
        severity: 'warning',
        section,
        entryName,
        linkLabel,
        reason: 'Very long visible URL may wrap across lines or cause unnecessary page overflow.',
        suggestion:
          context === 'project'
            ? 'Switch to "Platform label", "Custom label", or "Hyperlinked title" to save space.'
            : 'Remove unnecessary query parameters or switch to a shorter display label.',
        fieldId,
      });
    }

    // Header important URL hidden behind generic label
    if (
      context === 'header' &&
      (link.type === 'LinkedIn' || link.type === 'GitHub') &&
      link.displayMode === 'custom-label' &&
      /^(?:click\s+here|link|website|profile)$/i.test(label)
    ) {
      issues.push({
        id: `${link.id}-generic-header-label`,
        severity: 'warning',
        section,
        entryName,
        linkLabel,
        reason: 'Important professional profile is hidden behind a generic label.',
        suggestion: 'Use "Short visible URL" (e.g., linkedin.com/in/your-name) so the URL stays readable even when printed.',
        fieldId,
      });
    }

    // LinkedIn custom handle suggestion
    if (
      /linkedin\.com\/in\/.+-[0-9a-f]{6,}/i.test(url)
    ) {
      issues.push({
        id: `${link.id}-linkedin-custom-url`,
        severity: 'suggestion',
        section,
        entryName,
        linkLabel,
        reason: 'Your LinkedIn URL contains an auto-generated random suffix.',
        suggestion: 'Consider setting a shorter customized LinkedIn URL in your LinkedIn profile settings.',
        fieldId,
      });
    }

    // Tracking query parameters suggestion
    if (/[?&](?:utm_|fbclid=|gclid=|trk=)/i.test(url)) {
      issues.push({
        id: `${link.id}-tracking-params`,
        severity: 'suggestion',
        section,
        entryName,
        linkLabel,
        reason: 'URL contains tracking query parameters (utm_*, trk, etc.).',
        suggestion: 'Remove unnecessary tracking parameters for a cleaner, shorter URL.',
        fieldId,
      });
    }
  }

  return issues;
}

export function validateStructuredLinks(draft: CVDraft): ValidationError[] {
  const issues = runLinkReadabilityChecker(draft);
  return issues
    .filter((i) => i.severity === 'error')
    .map((i) => ({
      fieldId: i.fieldId,
      section:
        i.section === 'Contact & Header'
          ? 'contact'
          : i.section === 'Education'
            ? 'education'
            : i.section === 'Experience'
              ? 'experience'
              : i.section === 'Projects'
                ? 'projects'
                : i.section === 'Certificates and Awards'
                  ? 'certificates'
                  : i.section === 'Extracurricular Activities'
                    ? 'extracurriculars'
                    : 'custom',
      message: `${i.section} (${i.entryName}): ${i.reason}`,
    }));
}
