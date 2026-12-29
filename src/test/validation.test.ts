import { describe, expect, it } from 'vitest';
import { createExampleDraft } from '../model/example';
import {
  analyzeBulletVagueness,
  analyzeObjectiveVagueness,
  buildCareerObjective,
} from '../model/guidance';
import {
  buildExportFilename,
  deduplicateSkills,
  formatGpaIfEligible,
  normalizeCV,
} from '../model/normalize';
import {
  STORAGE_KEY,
  clearDraftFromStorage,
  createEmptyDraft,
  loadSavedDraft,
  saveDraftToStorage,
} from '../model/storage';
import { validateDraft } from '../model/validation';
import { createLongSyntheticDraft, createMinimalStudentDraft } from './fixtures';

describe('validation and normalization rules', () => {
  it('allows a student with no experience and no certificates to export after choosing empty states', () => {
    const draft = createMinimalStudentDraft();
    expect(validateDraft(draft)).toEqual([]);

    const cv = normalizeCV(draft);
    expect(cv.experience).toEqual([]);
    expect(cv.certificates).toEqual([]);
    expect(cv.languages).toEqual([]);
    expect(cv.extracurriculars).toEqual([]);
  });

  it('blocks export when mandatory sections or empty-state confirmations are missing', () => {
    const empty = createEmptyDraft();
    const errors = validateDraft(empty);
    const ids = errors.map((e) => e.fieldId);
    expect(ids).toContain('contact-fullName');
    expect(ids).toContain('objective-text');
    expect(ids).toContain('education-add');
    expect(ids).toContain('experience-none');
    expect(ids).toContain('projects-add');
    expect(ids).toContain('certificates-none');
    expect(ids).toContain('skills-technical-input');
  });

  it('enforces GPA visibility, 3.00-before-rounding comparison, mismatch detection, and university visibility', () => {
    const base = createMinimalStudentDraft();

    // 2.99 with below_3 -> hidden, valid, university still shown
    base.education[0].gpaStatus = 'below_3';
    base.education[0].gpaEarned = '2.99';
    base.education[0].gpaScale = '4.00';
    expect(validateDraft(base)).toEqual([]);
    expect(formatGpaIfEligible(base.education[0], 'custom')).toBeNull();
    expect(normalizeCV(base).education[0].universityName).toBe('Alexandria University');

    // 2.999 with above_or_equal_3 -> compared BEFORE rounding -> mismatch error AND hidden
    base.education[0].gpaStatus = 'above_or_equal_3';
    base.education[0].gpaEarned = '2.999';
    base.education[0].gpaScale = '4.00';
    expect(formatGpaIfEligible(base.education[0], 'custom')).toBeNull();
    expect(validateDraft(base).some((e) => e.fieldId === 'education-0-gpaStatus')).toBe(true);

    // 3.00 -> shown
    base.education[0].gpaStatus = 'above_or_equal_3';
    base.education[0].gpaEarned = '3.00';
    base.education[0].gpaScale = '4.00';
    expect(validateDraft(base)).toEqual([]);
    expect(formatGpaIfEligible(base.education[0], 'custom')).toBe('GPA 3.00/4.00');

    // 4.00/4.30 -> shown with original scale preserved
    base.education[0].gpaEarned = '4.00';
    base.education[0].gpaScale = '4.30';
    expect(validateDraft(base)).toEqual([]);
    expect(formatGpaIfEligible(base.education[0], 'custom')).toBe('GPA 4.00/4.30');

    // Qualifying status without valid pair blocks export
    base.education[0].gpaEarned = '';
    expect(validateDraft(base).some((e) => e.fieldId === 'education-0-gpaEarned')).toBe(true);

    // Mismatch when below_3 has 3.50
    base.education[0].gpaStatus = 'below_3';
    base.education[0].gpaEarned = '3.50';
    base.education[0].gpaScale = '4.00';
    expect(validateDraft(base).some((e) => e.fieldId === 'education-0-gpaStatus')).toBe(true);
  });

  it('enforces contribution bullet counts for key (3-5) and supporting (1-2) entries and ignores blank lines', () => {
    const draft = createLongSyntheticDraft();
    const exp = draft.experience[0];

    // Key: 2 fails, 3 passes, 5 passes, 6 fails
    exp.priority = 'key';
    exp.bullets = ['One', 'Two', '   ', ''];
    expect(validateDraft(draft).some((e) => e.fieldId === 'experience-0-bullet-0')).toBe(true);

    exp.bullets = ['One', 'Two', 'Three', '   '];
    expect(validateDraft(draft)).toEqual([]);

    exp.bullets = ['One', 'Two', 'Three', 'Four', 'Five'];
    expect(validateDraft(draft)).toEqual([]);

    exp.bullets = ['One', 'Two', 'Three', 'Four', 'Five', 'Six'];
    expect(validateDraft(draft).some((e) => e.fieldId === 'experience-0-bullet-0')).toBe(true);

    // Supporting: 0 fails, 1 passes, 2 passes, 3 fails
    exp.priority = 'supporting';
    exp.bullets = ['   ', ''];
    expect(validateDraft(draft).some((e) => e.fieldId === 'experience-0-bullet-0')).toBe(true);

    exp.bullets = ['One'];
    expect(validateDraft(draft)).toEqual([]);

    exp.bullets = ['One', 'Two', ''];
    expect(validateDraft(draft)).toEqual([]);

    exp.bullets = ['One', 'Two', 'Three'];
    expect(validateDraft(draft).some((e) => e.fieldId === 'experience-0-bullet-0')).toBe(true);
  });

  it('validates HTTPS LinkedIn, optional GitHub, optional portfolio, and rejects reversed dates', () => {
    const draft = createExampleDraft();
    expect(validateDraft(draft)).toEqual([]);

    draft.contact.linkedinUrl = 'http://linkedin.com/in/mohamed';
    expect(validateDraft(draft).some((e) => e.fieldId === 'contact-linkedinUrl')).toBe(true);
    draft.contact.linkedinUrl = 'https://www.linkedin.com/company/example';
    expect(validateDraft(draft).some((e) => e.fieldId === 'contact-linkedinUrl')).toBe(true);
    draft.contact.linkedinUrl = 'https://www.linkedin.com/in/mohamed-ahmed-demo';

    // Empty GitHub accepted, invalid non-empty GitHub rejected
    draft.contact.githubUrl = '';
    expect(validateDraft(draft)).toEqual([]);
    draft.contact.githubUrl = 'https://github.com/';
    expect(validateDraft(draft).some((e) => e.fieldId === 'contact-githubUrl')).toBe(true);
    draft.contact.githubUrl = 'https://github.com/mohamed-ahmed-demo';

    // Empty portfolio accepted, http portfolio rejected
    draft.contact.portfolioUrl = '';
    expect(validateDraft(draft)).toEqual([]);
    draft.contact.portfolioUrl = 'http://example.com';
    expect(validateDraft(draft).some((e) => e.fieldId === 'contact-portfolioUrl')).toBe(true);
    draft.contact.portfolioUrl = 'https://example.com/portfolio';
    expect(validateDraft(draft)).toEqual([]);

    // Optional additional links (title + HTTPS URL)
    draft.contact.otherLinks = [
      { id: 'lnk-1', label: 'Google Scholar', url: 'https://scholar.google.com/citations?user=demo' },
    ];
    expect(validateDraft(draft)).toEqual([]);
    expect(normalizeCV(draft).contact.links.some((l) => l.label === 'Google Scholar')).toBe(true);

    draft.contact.otherLinks = [{ id: 'lnk-1', label: '', url: 'http://scholar.google.com' }];
    const linkErrors = validateDraft(draft);
    expect(linkErrors.some((e) => e.fieldId === 'contact-otherLink-0-label')).toBe(true);
    expect(linkErrors.some((e) => e.fieldId === 'contact-otherLink-0-url')).toBe(true);
    draft.contact.otherLinks = [];

    // Reversed experience dates rejected
    draft.experience[0].isPresent = false;
    draft.experience[0].startMonth = '08';
    draft.experience[0].startYear = '2025';
    draft.experience[0].endMonth = '05';
    draft.experience[0].endYear = '2025';
    expect(validateDraft(draft).some((e) => e.fieldId === 'experience-0-endYear')).toBe(true);

    // Same start and end month accepted
    draft.experience[0].endMonth = '08';
    expect(validateDraft(draft)).toEqual([]);
  });

  it('provides specific advisory follow-up questions without blocking metric-free bullets', () => {
    const objTips = analyzeObjectiveVagueness(
      'I am a results-driven, hardworking fast learner seeking a challenging position.',
    );
    expect(objTips.length).toBeGreaterThanOrEqual(4);

    const bulletTips = analyzeBulletVagueness(
      'Worked on improving performance and helped with onboarding.',
    );
    expect(bulletTips.some((t) => t.phrase === 'worked on')).toBe(true);
    expect(bulletTips.some((t) => t.suggestion.includes('?'))).toBe(true);

    // Metric-free factual bullet exports cleanly
    const draft = createMinimalStudentDraft();
    draft.projects[0].bullets = [
      'Created a validation checklist for course registration that the lab instructors adopted.',
    ];
    expect(validateDraft(draft)).toEqual([]);
  });

  it('produces deterministic career objective wording for identical inputs', () => {
    const answers = createExampleDraft().objective.builder;
    const first = buildCareerObjective(answers);
    const second = buildCareerObjective({ ...answers });
    expect(first).toBe(second);
    expect(first).toContain('DistilBERT Inference Benchmark');
    expect(first).toContain('Junior AI Engineer');
  });

  it('deduplicates skills case-insensitively while preserving first spelling and order', () => {
    expect(
      deduplicateSkills(['  PyTorch ', 'SQL', 'pytorch', 'Python', 'sql', '']),
    ).toEqual(['PyTorch', 'SQL', 'Python']);
  });

  it('sanitizes export filenames with safe fallback', () => {
    expect(buildExportFilename('Mohamed Ahmed', 'pdf')).toBe('Mohamed_Ahmed_CV.pdf');
    expect(buildExportFilename('José García-López', 'docx')).toBe('Jose_Garcia_Lopez_CV.docx');
    expect(buildExportFilename('   ', 'txt')).toBe('Student_CV.txt');
  });

  it('handles storage save, load, clear, malformed drafts, and unavailable storage safely', () => {
    const map = new Map<string, string>();
    const fakeStorage = {
      getItem: (k: string) => map.get(k) ?? null,
      setItem: (k: string, v: string) => {
        map.set(k, v);
      },
      removeItem: (k: string) => {
        map.delete(k);
      },
      clear: () => map.clear(),
      key: () => null,
      length: 0,
    } as unknown as Storage;

    expect(loadSavedDraft(fakeStorage).status).toBe('empty');

    const example = createExampleDraft();
    expect(saveDraftToStorage(example, fakeStorage).ok).toBe(true);
    const loaded = loadSavedDraft(fakeStorage);
    expect(loaded.status).toBe('loaded');
    expect(loaded.draft.contact.fullName).toBe('Mohamed Ahmed');

    // Malformed JSON
    map.set(STORAGE_KEY, '{not-valid-json');
    expect(loadSavedDraft(fakeStorage).status).toBe('malformed');

    // Invalid schema
    map.set(STORAGE_KEY, JSON.stringify({ version: 99, foo: 'bar' }));
    expect(loadSavedDraft(fakeStorage).status).toBe('malformed');

    // Clear
    expect(clearDraftFromStorage(fakeStorage).ok).toBe(true);
    expect(map.has(STORAGE_KEY)).toBe(false);

    // Unavailable storage
    expect(loadSavedDraft(null).status).toBe('unavailable');
    expect(saveDraftToStorage(example, null).ok).toBe(false);
  });
});
