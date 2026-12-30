import type { CVLink, LinkDisplayMode, LinkLayout, NormalizedLink } from './types';

export type LinkContext =
  | 'header'
  | 'project'
  | 'publication'
  | 'publication-section'
  | 'education'
  | 'experience'
  | 'certificate'
  | 'extracurricular'
  | 'custom';

export const HEADER_LINK_PLATFORMS = [
  'LinkedIn',
  'GitHub',
  'Personal Website',
  'Portfolio',
  'Google Scholar',
  'ORCID',
  'ResearchGate',
  'Hugging Face',
  'Kaggle',
  'GitLab',
  'Behance',
  'Dribbble',
  'Stack Overflow',
  'Medium',
  'Custom Link',
] as const;

export const PROJECT_LINK_PLATFORMS = [
  'GitHub',
  'GitLab',
  'Source Code',
  'Live Demo',
  'Project Website',
  'Documentation',
  'Research Paper',
  'Technical Report',
  'Hugging Face',
  'Model Weights',
  'Dataset',
  'Kaggle Notebook',
  'Google Colab',
  'Video Demo',
  'Presentation',
  'API Documentation',
  'Docker Hub',
  'Custom Link',
] as const;

export const PUBLICATION_LINK_PLATFORMS = [
  'DOI',
  'Publisher',
  'Research Paper',
  'ACL Anthology',
  'IEEE Xplore',
  'Springer',
  'ACM Digital Library',
  'arXiv',
  'Proceedings',
  'GitHub',
  'Dataset',
  'Supplementary Material',
  'Poster',
  'Presentation',
  'Google Scholar',
  'ORCID',
  'ResearchGate',
  'Custom Link',
] as const;

export const EDUCATION_LINK_PLATFORMS = [
  'University Website',
  'Program Website',
  'Academic Portfolio',
  'Thesis',
  'Graduation Project',
  'Custom Link',
] as const;

export const EXPERIENCE_LINK_PLATFORMS = [
  'Company Website',
  'Project Website',
  'Public Portfolio',
  'Work Sample',
  'Reference',
  'Custom Link',
] as const;

export const CERTIFICATE_LINK_PLATFORMS = [
  'Credential URL',
  'Verification URL',
  'Certificate PDF',
  'Issuing Organization',
  'Award Announcement',
  'Competition Results',
  'Custom Link',
] as const;

export const ACTIVITY_LINK_PLATFORMS = [
  'Organization Website',
  'Event Page',
  'GitHub Repository',
  'Delivered Workshop',
  'Public Contribution',
  'Custom Link',
] as const;

export const LINK_DISPLAY_MODE_OPTIONS: ReadonlyArray<{
  value: LinkDisplayMode;
  label: string;
}> = [
  { value: 'short-url', label: 'Short visible URL' },
  { value: 'full-url', label: 'Full URL' },
  { value: 'platform-label', label: 'Platform label' },
  { value: 'custom-label', label: 'Custom label' },
  { value: 'linked-title', label: 'Hyperlinked title' },
];

export const LINK_LAYOUT_OPTIONS: ReadonlyArray<{
  value: LinkLayout;
  label: string;
}> = [
  { value: 'auto', label: 'Auto (Recommended)' },
  { value: 'inline', label: 'Inline beside title' },
  { value: 'below-title', label: 'Below title' },
];

export function getPlatformsForContext(context: LinkContext): readonly string[] {
  switch (context) {
    case 'header':
      return HEADER_LINK_PLATFORMS;
    case 'project':
      return PROJECT_LINK_PLATFORMS;
    case 'publication':
    case 'publication-section':
      return PUBLICATION_LINK_PLATFORMS;
    case 'education':
      return EDUCATION_LINK_PLATFORMS;
    case 'experience':
      return EXPERIENCE_LINK_PLATFORMS;
    case 'certificate':
      return CERTIFICATE_LINK_PLATFORMS;
    case 'extracurricular':
      return ACTIVITY_LINK_PLATFORMS;
    default:
      return PROJECT_LINK_PLATFORMS;
  }
}

export function getDefaultDisplayMode(type: string, context: LinkContext): LinkDisplayMode {
  const lower = type.trim().toLowerCase();
  if (context === 'header') {
    if (
      lower === 'google scholar' ||
      lower === 'orcid' ||
      lower === 'researchgate'
    ) {
      return 'platform-label';
    }
    return 'short-url';
  }
  if (context === 'publication-section') {
    return 'platform-label';
  }
  if (context === 'publication' || context === 'certificate') {
    return 'linked-title';
  }
  if (context === 'project') {
    if (
      lower === 'github' ||
      lower === 'gitlab' ||
      lower === 'hugging face' ||
      lower === 'kaggle notebook' ||
      lower === 'google colab' ||
      lower === 'docker hub'
    ) {
      return 'platform-label';
    }
    return 'custom-label';
  }
  return 'platform-label';
}

export function detectPlatformFromUrl(rawUrl: string, context: LinkContext = 'header'): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) return context === 'header' ? 'Custom Link' : getPlatformsForContext(context)[0];

  let host = '';
  let path = '';
  try {
    const withProto = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    const parsed = new URL(withProto);
    host = parsed.hostname.toLowerCase().replace(/^www\./, '');
    path = parsed.pathname.toLowerCase();
  } catch {
    return 'Custom Link';
  }

  if (host === 'linkedin.com' || host.endsWith('.linkedin.com')) return 'LinkedIn';
  if (host === 'github.com' || host.endsWith('.github.io')) return 'GitHub';
  if (host === 'gitlab.com') return 'GitLab';
  if (host === 'scholar.google.com' || host.startsWith('scholar.google.')) return 'Google Scholar';
  if (host === 'orcid.org') return 'ORCID';
  if (host === 'researchgate.net') return 'ResearchGate';
  if (host === 'huggingface.co') return 'Hugging Face';
  if (host === 'kaggle.com') return context === 'project' ? 'Kaggle Notebook' : 'Kaggle';
  if (host === 'behance.net') return 'Behance';
  if (host === 'dribbble.com') return 'Dribbble';
  if (host === 'stackoverflow.com') return 'Stack Overflow';
  if (host === 'medium.com' || host.endsWith('.medium.com')) return 'Medium';
  if (host === 'colab.research.google.com') return 'Google Colab';
  if (host === 'hub.docker.com') return 'Docker Hub';
  if (host === 'arxiv.org') return 'arXiv';
  if (host === 'doi.org' || host === 'dx.doi.org') return 'DOI';
  if (host === 'aclanthology.org') return 'ACL Anthology';
  if (host === 'ieeexplore.ieee.org') return 'IEEE Xplore';
  if (host === 'link.springer.com' || host === 'springer.com') return 'Springer';
  if (host === 'dl.acm.org') return 'ACM Digital Library';
  if (host === 'youtube.com' || host === 'youtu.be' || host === 'vimeo.com') return 'Video Demo';
  if (host === 'docs.google.com' && path.includes('/presentation')) return 'Presentation';
  if (context === 'certificate' && path.endsWith('.pdf')) return 'Certificate PDF';
  if (context === 'header') return 'Personal Website';
  if (context === 'project') return 'Live Demo';
  return 'Custom Link';
}

export function isUnsafeUrlScheme(raw: string): boolean {
  const trimmed = raw.trim().toLowerCase();
  return /^(?:javascript|data|file|vbscript):/i.test(trimmed);
}

export function isSafeHttpUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed || isUnsafeUrlScheme(trimmed)) return false;
  try {
    const parsed = new URL(trimmed);
    return (parsed.protocol === 'https:' || parsed.protocol === 'http:') && Boolean(parsed.hostname);
  } catch {
    return false;
  }
}

/**
 * Formats a URL for Mode A (Short Visible URL):
 * removes http(s)://, leading www., and trailing slash, while preserving
 * meaningful paths, query parameters, fragments, and original casing.
 */
export function formatShortVisibleUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(/^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`);
    const host = parsed.hostname.replace(/^www\./i, '');
    const port = parsed.port ? `:${parsed.port}` : '';
    const pathname = parsed.pathname === '/' ? '' : parsed.pathname.replace(/\/+$/, '');
    const search = parsed.search || '';
    const hash = parsed.hash || '';
    return `${host}${port}${pathname}${search}${hash}`;
  } catch {
    return trimmed
      .replace(/^https?:\/\//i, '')
      .replace(/^www\./i, '')
      .replace(/\/+$/, '');
  }
}

export function formatLinkDisplayText(link: Pick<CVLink, 'type' | 'url' | 'label' | 'displayMode'>): string {
  const customLabel = (link.label ?? '').trim();
  const typeLabel = link.type.trim() || 'Link';
  switch (link.displayMode) {
    case 'short-url':
      return formatShortVisibleUrl(link.url) || customLabel || typeLabel;
    case 'full-url':
      return link.url.trim();
    case 'platform-label':
      return typeLabel === 'Custom Link' ? (customLabel || formatShortVisibleUrl(link.url)) : typeLabel;
    case 'custom-label':
      return customLabel || (typeLabel !== 'Custom Link' ? typeLabel : formatShortVisibleUrl(link.url));
    case 'linked-title':
      return customLabel || typeLabel;
    default:
      return formatShortVisibleUrl(link.url) || link.url.trim();
  }
}

/**
 * Formats a normalized link for Plain Text (.txt) export so destinations are never lost
 * and URLs are never duplicated.
 */
export function formatLinkForPlainText(link: NormalizedLink): string {
  const text = link.text.trim();
  const url = link.url.trim();
  if (!url) return text;
  // If display text already looks like the URL (short-url or full-url), keep it without duplication
  const shortUrl = formatShortVisibleUrl(url).toLowerCase();
  const textLower = text.toLowerCase();
  if (
    link.displayMode === 'short-url' ||
    link.displayMode === 'full-url' ||
    textLower === url.toLowerCase() ||
    textLower === shortUrl
  ) {
    return text;
  }
  const label = link.label.trim() || text;
  return `${label}: ${url}`;
}

export function createNewCVLink(
  context: LinkContext,
  order: number,
  overrides?: Partial<CVLink>,
): CVLink {
  const type = overrides?.type ?? getPlatformsForContext(context)[0];
  const displayMode = overrides?.displayMode ?? getDefaultDisplayMode(type, context);
  return {
    id: overrides?.id ?? `lnk-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
    type,
    url: overrides?.url ?? '',
    label: overrides?.label ?? '',
    displayMode,
    visible: overrides?.visible ?? true,
    order,
  };
}

/**
 * Canonicalizes a URL for deduplication within an entry:
 * - Normalizes http/https and lowercases host
 * - Strips leading "www."
 * - Strips trailing slash on paths (preserving root)
 * - Preserves meaningful query parameters and fragments (such as #page=180)
 */
export function canonicalizeLinkDestination(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
    const port = parsed.port ? `:${parsed.port}` : '';
    const pathname = parsed.pathname.replace(/\/+$/, '') || '';
    const search = parsed.search || '';
    const hash = parsed.hash || '';
    return `${host}${port}${pathname}${search}${hash}`;
  } catch {
    return trimmed
      .replace(/^https?:\/\//i, '')
      .replace(/^www\./i, '')
      .replace(/\/+$/, '')
      .toLowerCase();
  }
}

export function normalizeLinkList(
  links: ReadonlyArray<CVLink> | undefined,
  legacyPrimaryUrl?: string,
  legacySecondaryUrl?: string,
  context: LinkContext = 'project',
): {
  titleLinkUrl: string | null;
  links: NormalizedLink[];
} {
  const sorted = [...(links ?? [])]
    .filter((l) => l.visible !== false && l.url.trim().length > 0 && isSafeHttpUrl(l.url))
    .sort((a, b) => a.order - b.order);

  let titleLinkUrl: string | null = null;
  const rendered: NormalizedLink[] = [];
  const seenCanonical = new Set<string>();

  for (const item of sorted) {
    const cleanUrl = item.url.trim();
    const canon = canonicalizeLinkDestination(cleanUrl);
    if (seenCanonical.has(canon)) continue;
    if (item.displayMode === 'linked-title' && !titleLinkUrl) {
      titleLinkUrl = cleanUrl;
      seenCanonical.add(canon);
      continue;
    }
    const effectiveMode: LinkDisplayMode =
      item.displayMode === 'linked-title' ? 'platform-label' : item.displayMode;
    const text = formatLinkDisplayText({ ...item, displayMode: effectiveMode });
    const label =
      (item.label ?? '').trim() ||
      (item.type !== 'Custom Link' ? item.type : text);
    rendered.push({
      id: item.id,
      type: item.type,
      label,
      text,
      url: cleanUrl,
      displayMode: effectiveMode,
    });
    seenCanonical.add(canon);
  }

  // Backward compatibility with legacy single-URL fields if not already in links[]
  const legacyPrimary = (legacyPrimaryUrl ?? '').trim();
  const legacyPrimaryCanon = canonicalizeLinkDestination(legacyPrimary);
  if (legacyPrimary && isSafeHttpUrl(legacyPrimary) && !seenCanonical.has(legacyPrimaryCanon)) {
    if (context === 'certificate' || context === 'publication') {
      if (!titleLinkUrl) {
        titleLinkUrl = legacyPrimary;
        seenCanonical.add(legacyPrimaryCanon);
      }
    } else if (sorted.length === 0) {
      // Preserve legacy project.url behavior cleanly
      seenCanonical.add(legacyPrimaryCanon);
    }
  }

  const legacySecondary = (legacySecondaryUrl ?? '').trim();
  const legacySecondaryCanon = canonicalizeLinkDestination(legacySecondary);
  if (
    legacySecondary &&
    isSafeHttpUrl(legacySecondary) &&
    !seenCanonical.has(legacySecondaryCanon) &&
    sorted.length === 0
  ) {
    seenCanonical.add(legacySecondaryCanon);
  }

  return { titleLinkUrl, links: rendered };
}

export function isPlaceholderOrLocalUrl(rawUrl: string): 'placeholder' | 'localhost' | 'private' | null {
  const trimmed = rawUrl.trim().toLowerCase();
  if (!trimmed) return null;
  if (
    trimmed.includes('example.com') ||
    trimmed.includes('your-username') ||
    trimmed.includes('your-handle') ||
    trimmed.includes('placeholder')
  ) {
    return 'placeholder';
  }
  if (/^https?:\/\/(?:localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\])(?::\d+)?/i.test(trimmed)) {
    return 'localhost';
  }
  if (
    /drive\.google\.com\/file\/.*usp=sharing|docs\.google\.com\/.*\/edit|notion\.so\/.*pvs=4/i.test(
      trimmed,
    )
  ) {
    return 'private';
  }
  return null;
}

export function getPlatformIconText(type: string): string {
  const lower = type.toLowerCase();
  if (lower.includes('linkedin')) return 'in';
  if (lower.includes('github')) return 'GH';
  if (lower.includes('gitlab')) return 'GL';
  if (lower.includes('scholar')) return 'GS';
  if (lower.includes('orcid')) return 'iD';
  if (lower.includes('hugging')) return 'HF';
  if (lower.includes('kaggle')) return 'KG';
  if (lower.includes('behance')) return 'Bē';
  if (lower.includes('demo') || lower.includes('video')) return '▶';
  if (lower.includes('doc') || lower.includes('paper') || lower.includes('report') || lower.includes('arxiv') || lower.includes('doi')) return '📄';
  if (lower.includes('data')) return 'DB';
  return '🔗';
}
