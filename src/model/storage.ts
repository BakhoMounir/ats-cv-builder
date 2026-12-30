import {
  detectPlatformFromUrl,
  getDefaultDisplayMode,
} from './links';
import {
  DEFAULT_SECTION_ORDER,
  type CVDraft,
  type CVLink,
  type CertificateEntry,
  type CustomLink,
  type CustomSection,
  type CustomSectionEntry,
  type EducationEntry,
  type ExperienceEntry,
  type ExtracurricularEntry,
  type LanguageEntry,
  type PersonalSkillEntry,
  type ProjectEntry,
  type PublicationEntry,
} from './types';

export const STORAGE_KEY = 'ats-cv-builder:draft:v1';

let idCounter = 1;
export function createEntryId(prefix: string): string {
  idCounter += 1;
  return `${prefix}-${idCounter}`;
}

export function createEmptyCustomLink(): CustomLink {
  return {
    id: createEntryId('link'),
    label: '',
    url: '',
  };
}

export function createEmptyEducation(): EducationEntry {
  return {
    id: createEntryId('edu'),
    degreeName: '',
    programme: '',
    universityName: '',
    graduationMonth: '',
    graduationYear: '',
    isExpectedGraduation: true,
    gpaStatus: 'include',
    gpaEarned: '',
    gpaScale: '4.30',
    relevantCoursework: '',
    academicActivities: '',
  };
}

export function createEmptyExperience(): ExperienceEntry {
  return {
    id: createEntryId('exp'),
    role: '',
    organization: '',
    location: '',
    startMonth: '',
    startYear: '',
    endMonth: '',
    endYear: '',
    isPresent: false,
    priority: 'key',
    bullets: ['', '', ''],
  };
}

export function createEmptyProject(): ProjectEntry {
  return {
    id: createEntryId('proj'),
    title: '',
    projectType: '',
    completionMonth: '',
    completionYear: '',
    isInProgress: false,
    technologies: '',
    url: '',
    portfolioUrl: '',
    problem: '',
    individualResponsibility: '',
    results: '',
    bullets: [''],
  };
}

export function createEmptyPublication(): PublicationEntry {
  return {
    id: createEntryId('pub'),
    authors: '',
    title: '',
    venue: '',
    date: '',
    description: '',
    visible: true,
    links: [],
    linkLayout: 'auto',
  };
}

export function createEmptyCertificate(): CertificateEntry {
  return {
    id: createEntryId('cert'),
    category: '',
    name: '',
    organization: '',
    month: '',
    year: '',
    credentialUrl: '',
    detail: '',
    competitiveScale: '',
  };
}

export function createEmptyPersonalSkill(): PersonalSkillEntry {
  return {
    id: createEntryId('pskill'),
    name: '',
    evidenceSourceId: '',
    evidenceNote: '',
  };
}

export function createEmptyLanguage(): LanguageEntry {
  return {
    id: createEntryId('lang'),
    language: '',
    proficiency: '',
  };
}

export function createEmptyExtracurricular(): ExtracurricularEntry {
  return {
    id: createEntryId('extra'),
    role: '',
    organization: '',
    startMonth: '',
    startYear: '',
    endMonth: '',
    endYear: '',
    isPresent: false,
    priority: 'supporting',
    bullets: [''],
  };
}

export function createEmptyCustomSectionEntry(): CustomSectionEntry {
  return {
    id: createEntryId('custom-entry'),
    heading: '',
    subheading: '',
    date: '',
    bullets: [''],
  };
}

export function createEmptyCustomSection(): CustomSection {
  return {
    id: createEntryId('custom-sec'),
    title: '',
    entries: [createEmptyCustomSectionEntry()],
  };
}

export function createEmptyDraft(): CVDraft {
  return {
    version: 1,
    cvMode: 'cads',
    isExample: false,
    contact: {
      fullName: '',
      preferredFirstName: '',
      preferredLastName: '',
      targetRole: '',
      city: '',
      country: '',
      email: '',
      phone: '',
      linkedinUrl: '',
      githubUrl: '',
      portfolioUrl: '',
      behanceUrl: '',
      otherLinks: [],
    },
    objective: {
      mode: 'guided',
      text: '',
      builder: {
        academicYear: 'Final-year',
        targetRole: '',
        degreeField: '',
        universityName: '',
        graduationStatus: 'expected',
        graduationDateLabel: '',
        skillOne: '',
        skillTwo: '',
        selectedSourceId: '',
        entryType: 'project',
        entryTitle: '',
        personalContribution: '',
        whatInterestedMe: '',
        measuredResult: '',
        nextRoleContribution: '',
      },
    },
    education: [],
    noExperienceYet: false,
    experience: [],
    noProjectsYet: false,
    projects: [],
    publications: [],
    publicationLinks: [],
    noCertificatesYet: false,
    targetPageLimit: 1,
    certificates: [],
    skills: {
      technical: [],
      categories: [],
      personal: [],
    },
    languages: [],
    extracurriculars: [],
    customSections: [],
    sectionOrder: [...DEFAULT_SECTION_ORDER],
    customFilenameStem: '',
    jobDescription: '',
    typography: {
      bodyFontSizePt: 11,
      fontFamily: 'Arial',
    },
  };
}

export function isDraftPopulated(draft: CVDraft): boolean {
  const c = draft.contact;
  const hasContact = [
    c.fullName,
    c.targetRole,
    c.city,
    c.country,
    c.email,
    c.phone,
    c.linkedinUrl,
    c.githubUrl,
    c.portfolioUrl,
  ].some((v) => v.trim().length > 0);

  if (hasContact) return true;
  if (c.otherLinks.some((l) => l.label.trim().length > 0 || l.url.trim().length > 0)) return true;
  if ((c.professionalLinks ?? []).some((l) => l.url.trim().length > 0)) return true;
  if (draft.objective.text.trim().length > 0) return true;
  if (draft.education.length > 0) return true;
  if (draft.noExperienceYet || draft.experience.length > 0) return true;
  if (draft.projects.length > 0) return true;
  if ((draft.publications ?? []).length > 0) return true;
  if (draft.noCertificatesYet || draft.certificates.length > 0) return true;
  if (draft.skills.technical.some((s) => s.trim().length > 0)) return true;
  if (
    (draft.skills.categories ?? []).some(
      (c) => c.name.trim().length > 0 || c.items.some((s) => s.trim().length > 0),
    )
  ) {
    return true;
  }
  if (draft.languages.length > 0) return true;
  if (draft.extracurriculars.length > 0) return true;
  if (
    (draft.customSections ?? []).some(
      (s) =>
        s.title.trim().length > 0 ||
        s.entries.some(
          (e) =>
            e.heading.trim().length > 0 ||
            e.subheading.trim().length > 0 ||
            e.date.trim().length > 0 ||
            e.bullets.some((b) => b.trim().length > 0),
        ),
    )
  ) {
    return true;
  }
  return false;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string');
}

export function isValidDraftSchema(value: unknown): value is CVDraft {
  if (!isObject(value)) return false;
  if (value.version !== 1) return false;
  if (typeof value.isExample !== 'boolean') return false;
  if (!isObject(value.contact)) return false;
  const contact = value.contact;
  const requiredContactKeys = [
    'fullName',
    'targetRole',
    'city',
    'country',
    'email',
    'phone',
    'linkedinUrl',
    'githubUrl',
    'portfolioUrl',
  ];
  if (!requiredContactKeys.every((k) => typeof contact[k] === 'string')) {
    return false;
  }
  if (!isObject(value.objective)) return false;
  if (value.objective.mode !== 'guided' && value.objective.mode !== 'manual') {
    return false;
  }
  if (typeof value.objective.text !== 'string') return false;
  if (!isObject(value.objective.builder)) return false;
  if (!Array.isArray(value.education)) return false;
  if (typeof value.noExperienceYet !== 'boolean') return false;
  if (!Array.isArray(value.experience)) return false;
  if (!Array.isArray(value.projects)) return false;
  if (typeof value.noCertificatesYet !== 'boolean') return false;
  if (!Array.isArray(value.certificates)) return false;
  if (!isObject(value.skills)) return false;
  if (!isStringArray(value.skills.technical)) {
    return false;
  }
  if (value.skills.categories !== undefined && !Array.isArray(value.skills.categories)) {
    return false;
  }
  if (!Array.isArray(value.languages)) return false;
  if (!Array.isArray(value.extracurriculars)) return false;
  return true;
}

function getDefaultStorage(): Storage | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    return window.localStorage;
  } catch {
    return null;
  }
}

export interface LoadDraftResult {
  draft: CVDraft;
  status: 'empty' | 'loaded' | 'malformed' | 'unavailable';
  message?: string;
}

export const CURRENT_LINKS_MIGRATION_VERSION = 1;

function migrateContactProfessionalLinks(contact: CVDraft['contact']): CVLink[] {
  if (Array.isArray(contact.professionalLinks) && contact.professionalLinks.length > 0) {
    return contact.professionalLinks.map((l, idx) => ({
      ...l,
      order: typeof l.order === 'number' ? l.order : idx,
      visible: l.visible !== false,
    }));
  }

  const migrated: CVLink[] = [];
  const seen = new Set<string>();
  const pushUnique = (id: string, type: string, rawUrl: string, label?: string) => {
    const url = rawUrl.trim();
    if (!url || seen.has(url.toLowerCase())) return;
    seen.add(url.toLowerCase());
    migrated.push({
      id,
      type,
      url,
      label: label ?? '',
      displayMode: getDefaultDisplayMode(type, 'header'),
      visible: true,
      order: migrated.length,
    });
  };

  pushUnique('mig-hdr-linkedin', 'LinkedIn', contact.linkedinUrl ?? '');
  pushUnique('mig-hdr-github', 'GitHub', contact.githubUrl ?? '');
  pushUnique('mig-hdr-portfolio', 'Portfolio', contact.portfolioUrl ?? '');
  pushUnique('mig-hdr-behance', 'Behance', contact.behanceUrl ?? '');
  (contact.otherLinks ?? []).forEach((lnk, idx) => {
    const detected = detectPlatformFromUrl(lnk.url, 'header');
    const type = detected !== 'Personal Website' ? detected : (lnk.label.trim() || 'Custom Link');
    pushUnique(`mig-hdr-other-${lnk.id || idx}`, type, lnk.url, lnk.label);
  });

  return migrated;
}

export function migrateDraft(parsed: CVDraft): CVDraft {
  const hasLegacyCustomOnlyContent =
    (parsed.customSections?.length ?? 0) > 0 || parsed.extracurriculars.length > 0;
  const needsLinkMigration = (parsed.linksMigrationVersion ?? 0) < CURRENT_LINKS_MIGRATION_VERSION;

  const migratedProfessionalLinks = needsLinkMigration
    ? migrateContactProfessionalLinks(parsed.contact)
    : Array.isArray(parsed.contact.professionalLinks)
      ? parsed.contact.professionalLinks
      : [];

  return {
    ...parsed,
    linksMigrationVersion: CURRENT_LINKS_MIGRATION_VERSION,
    cvMode: parsed.cvMode === 'custom' || parsed.cvMode === 'cads'
      ? parsed.cvMode
      : hasLegacyCustomOnlyContent
        ? 'custom'
        : 'cads',
    targetPageLimit: parsed.targetPageLimit === 2 ? 2 : 1,
    noProjectsYet: Boolean(parsed.noProjectsYet),
    publications: Array.isArray(parsed.publications)
      ? parsed.publications.map((pub) => ({
          visible: true,
          links: [],
          linkLayout: 'auto',
          ...pub,
        }))
      : [],
    publicationLinks: Array.isArray(parsed.publicationLinks) ? parsed.publicationLinks : [],
    customFilenameStem: typeof parsed.customFilenameStem === 'string' ? parsed.customFilenameStem : '',
    jobDescription: typeof parsed.jobDescription === 'string' ? parsed.jobDescription : '',
    typography: parsed.typography
      ? {
          bodyFontSizePt: ([10, 10.5, 11, 11.5, 12].includes(parsed.typography.bodyFontSizePt)
            ? parsed.typography.bodyFontSizePt
            : 11) as 10 | 10.5 | 11 | 11.5 | 12,
          fontFamily: parsed.typography.fontFamily === 'Calibri' ? 'Calibri' : 'Arial',
        }
      : { bodyFontSizePt: 11, fontFamily: 'Arial' },
    contact: {
      ...parsed.contact,
      preferredFirstName: parsed.contact.preferredFirstName ?? '',
      preferredLastName: parsed.contact.preferredLastName ?? '',
      behanceUrl: parsed.contact.behanceUrl ?? '',
      otherLinks: Array.isArray(parsed.contact.otherLinks) ? parsed.contact.otherLinks : [],
      professionalLinks: migratedProfessionalLinks,
    },
    objective: {
      ...parsed.objective,
      builder: {
        academicYear: 'Final-year',
        skillOne: '',
        skillTwo: '',
        ...parsed.objective.builder,
      },
    },
    education: parsed.education.map((edu) => ({
      programme: '',
      links: Array.isArray(edu.links) ? edu.links : [],
      linkLayout: edu.linkLayout ?? 'auto',
      ...edu,
    })),
    experience: parsed.experience.map((exp) => ({
      links: Array.isArray(exp.links) ? exp.links : [],
      linkLayout: exp.linkLayout ?? 'auto',
      ...exp,
    })),
    projects: parsed.projects.map((proj) => {
      let projLinks = Array.isArray(proj.links) ? proj.links : undefined;
      if (needsLinkMigration && (!projLinks || projLinks.length === 0)) {
        const list: CVLink[] = [];
        const primaryUrl = (proj.url ?? '').trim();
        if (primaryUrl) {
          const type = detectPlatformFromUrl(primaryUrl, 'project');
          list.push({
            id: `mig-proj-${proj.id}-0`,
            type,
            url: primaryUrl,
            label: '',
            displayMode: getDefaultDisplayMode(type, 'project'),
            visible: true,
            order: 0,
          });
        }
        const secondaryUrl = (proj.portfolioUrl ?? '').trim();
        if (secondaryUrl && secondaryUrl.toLowerCase() !== primaryUrl.toLowerCase()) {
          const type = detectPlatformFromUrl(secondaryUrl, 'project');
          list.push({
            id: `mig-proj-${proj.id}-1`,
            type,
            url: secondaryUrl,
            label: '',
            displayMode: getDefaultDisplayMode(type, 'project'),
            visible: true,
            order: 1,
          });
        }
        projLinks = list;
      }
      return {
        portfolioUrl: '',
        problem: '',
        individualResponsibility: '',
        results: '',
        linkLayout: proj.linkLayout ?? 'auto',
        ...proj,
        links: projLinks ?? [],
      };
    }),
    certificates: parsed.certificates.map((cert) => {
      let certLinks = Array.isArray(cert.links) ? cert.links : undefined;
      if (needsLinkMigration && (!certLinks || certLinks.length === 0)) {
        const credUrl = (cert.credentialUrl ?? '').trim();
        certLinks = credUrl
          ? [
              {
                id: `mig-cert-${cert.id}-0`,
                type: 'Credential URL',
                url: credUrl,
                label: '',
                displayMode: 'linked-title',
                visible: true,
                order: 0,
              },
            ]
          : [];
      }
      return {
        month: '',
        competitiveScale: '',
        linkLayout: cert.linkLayout ?? 'auto',
        ...cert,
        links: certLinks ?? [],
      };
    }),
    skills: {
      technical: Array.isArray(parsed.skills.technical) ? parsed.skills.technical : [],
      categories: Array.isArray(parsed.skills.categories) ? parsed.skills.categories : [],
      personal: Array.isArray(parsed.skills.personal) ? parsed.skills.personal : [],
    },
    customSections: Array.isArray(parsed.customSections) ? parsed.customSections : [],
    sectionOrder: Array.isArray(parsed.sectionOrder) ? parsed.sectionOrder : [...DEFAULT_SECTION_ORDER],
  };
}

export function loadSavedDraft(storageArg?: Storage | null): LoadDraftResult {
  const storage = storageArg === undefined ? getDefaultStorage() : storageArg;
  if (!storage) {
    return {
      draft: createEmptyDraft(),
      status: 'unavailable',
      message: 'Browser storage is unavailable. Starting with an empty draft.',
    };
  }
  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw) {
      return { draft: createEmptyDraft(), status: 'empty' };
    }
    const parsed: unknown = JSON.parse(raw);
    if (!isValidDraftSchema(parsed)) {
      return {
        draft: createEmptyDraft(),
        status: 'malformed',
        message: 'Saved draft data was invalid and could not be loaded. Started with an empty draft.',
      };
    }
    const hydrated = migrateDraft(parsed);
    return { draft: hydrated, status: 'loaded', message: 'Loaded saved draft from browser storage.' };
  } catch {
    return {
      draft: createEmptyDraft(),
      status: 'malformed',
      message: 'Could not read saved draft from browser storage. Started with an empty draft.',
    };
  }
}

export function saveDraftToStorage(
  draft: CVDraft,
  storageArg?: Storage | null,
): { ok: boolean; message: string } {
  const storage = storageArg === undefined ? getDefaultStorage() : storageArg;
  if (!storage) {
    return {
      ok: false,
      message: 'Browser storage is unavailable. Your draft stays in memory for this session.',
    };
  }
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(draft));
    return { ok: true, message: 'Draft saved locally in this browser.' };
  } catch {
    return {
      ok: false,
      message: 'Could not save draft because browser storage is blocked or full.',
    };
  }
}

export function clearDraftFromStorage(
  storageArg?: Storage | null,
): { ok: boolean; message: string } {
  const storage = storageArg === undefined ? getDefaultStorage() : storageArg;
  if (!storage) {
    return {
      ok: true,
      message: 'Draft cleared from the editor (browser storage unavailable).',
    };
  }
  try {
    storage.removeItem(STORAGE_KEY);
    return { ok: true, message: 'Draft cleared and removed from local browser storage.' };
  } catch {
    return {
      ok: false,
      message: 'Draft cleared in editor, but browser storage could not be accessed.',
    };
  }
}
