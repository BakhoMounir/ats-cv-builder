import { reviewBulletHeuristic } from './bulletReview';
import { CADS_MAX_PERSONAL_SKILLS } from './constants';
import { analyzeJobDescription } from './jobTailoring';
import { runLinkReadabilityChecker } from './linkChecker';
import { buildCadsFilename, cleanBullets, countCourseworkItems } from './normalize';
import type { CVDraft, NormalizedCV } from './types';
import {
  detectSensitiveOrForbiddenContent,
  findCrossSectionDuplicates,
  findEmailWarnings,
  findPhoneWarnings,
  isSecondarySchoolEntry,
  validateDraft,
} from './validation';

export interface ChecklistAutoItem {
  id: string;
  label: string;
  status: 'pass' | 'warning' | 'error';
  detail: string;
  fieldId?: string;
}

export interface ManualChecklistDef {
  id: string;
  label: string;
}

export const CADS_MANUAL_CHECKLIST_ITEMS: ReadonlyArray<ManualChecklistDef> = [
  { id: 'contact-correct', label: 'My contact information is correct.' },
  { id: 'profile-tailored', label: 'My profile is tailored to this application.' },
  { id: 'facts-accurate', label: 'All achievements and numbers are accurate.' },
  { id: 'explain-interview', label: 'I can explain every included statement at interview.' },
  { id: 'proofread-paper', label: 'I have proofread the document.' },
  { id: 'peer-reviewed', label: 'Another person has reviewed my CV.' },
  { id: 'checked-reading-order', label: 'I have checked the extracted text and reading order.' },
  {
    id: 'external-ats',
    label: 'I have reviewed my CV using an external ATS checker, if appropriate.',
  },
];

export function buildAutomaticChecklist(
  draft: CVDraft,
  cv: NormalizedCV,
  pdfPageCount: number | null,
): ChecklistAutoItem[] {
  const items: ChecklistAutoItem[] = [];
  const validationErrors = validateDraft(draft);

  // 1. Page count
  if (pdfPageCount === null) {
    items.push({
      id: 'page-count',
      label: 'Page length',
      status: 'warning',
      detail: 'Measuring A4 PDF page count…',
    });
  } else if (pdfPageCount === 1) {
    items.push({
      id: 'page-count',
      label: 'Page length',
      status: 'pass',
      detail: '1 page — Recommended length for a student CV.',
    });
  } else if (pdfPageCount === 2) {
    items.push({
      id: 'page-count',
      label: 'Page length',
      status: 'warning',
      detail: '2 pages — Within the maximum. Consider shortening your CV to one page.',
    });
  } else {
    items.push({
      id: 'page-count',
      label: 'Page length',
      status: 'error',
      detail: `${pdfPageCount} pages — Your CV exceeds the two-page maximum.`,
    });
  }

  // 2. Contact completeness, email & phone, target role
  const contactErrors = validationErrors.filter((e) => e.section === 'contact');
  const emailWarnings = findEmailWarnings(draft.contact.email);
  const phoneWarnings = findPhoneWarnings(draft.contact.phone, draft.contact.country);
  if (contactErrors.length > 0) {
    items.push({
      id: 'contact',
      label: 'Contact information & target role',
      status: 'error',
      detail: contactErrors[0].message,
      fieldId: contactErrors[0].fieldId,
    });
  } else if (emailWarnings.length > 0 || phoneWarnings.length > 0) {
    items.push({
      id: 'contact',
      label: 'Contact information & target role',
      status: 'warning',
      detail: [...emailWarnings, ...phoneWarnings][0],
      fieldId: emailWarnings.length > 0 ? 'contact-email' : 'contact-phone',
    });
  } else {
    items.push({
      id: 'contact',
      label: 'Contact information & target role',
      status: 'pass',
      detail: 'Contact details, target role, and links are valid and placed in the main body.',
    });
  }

  // 3. Remaining template [brackets] or demo placeholders
  const allText = [
    draft.contact.fullName,
    draft.contact.targetRole,
    draft.contact.email,
    draft.objective.text,
    ...draft.education.flatMap((e) => [e.degreeName, e.universityName, e.relevantCoursework, e.academicActivities]),
    ...draft.experience.flatMap((e) => [e.role, e.organization, ...e.bullets]),
    ...draft.projects.flatMap((p) => [p.title, p.technologies, ...p.bullets]),
    ...draft.certificates.flatMap((c) => [c.name, c.organization, c.detail, c.competitiveScale ?? '']),
  ].join(' ');
  const bracketMatch = allText.match(/\[[^\]]{2,40}\]/);
  if (draft.isExample || bracketMatch) {
    items.push({
      id: 'placeholders',
      label: 'Template placeholders',
      status: 'warning',
      detail: bracketMatch
        ? `Found placeholder "${bracketMatch[0]}" — replace or delete every [bracket] before sending.`
        : 'Example draft is loaded — replace all sample details with your own true information.',
      fieldId: 'contact-fullName',
    });
  } else {
    items.push({
      id: 'placeholders',
      label: 'Template placeholders',
      status: 'pass',
      detail: 'No unreplaced [bracket] placeholders detected.',
    });
  }

  // 4. Profile structure
  const objErrors = validationErrors.filter((e) => e.section === 'objective');
  if (objErrors.length > 0) {
    items.push({
      id: 'profile',
      label: cv.cvMode === 'cads' ? 'Profile structure' : 'Career Objective / Profile',
      status: 'error',
      detail: objErrors[0].message,
      fieldId: 'objective-text',
    });
  } else {
    const sentences = draft.objective.text
      .trim()
      .split(/[.!?]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    items.push({
      id: 'profile',
      label: cv.cvMode === 'cads' ? 'Profile structure' : 'Career Objective / Profile',
      status: sentences.length >= 2 && sentences.length <= 4 ? 'pass' : 'warning',
      detail:
        sentences.length >= 2 && sentences.length <= 4
          ? `${sentences.length} sentences — concise and structured.`
          : `Currently ${sentences.length} sentence(s). CADS recommends 3 concise sentences: programme & target role, two skills, and one proof.`,
      fieldId: 'objective-text',
    });
  }

  // 5. Education coursework count & pre-university check
  const edu = draft.education[0];
  const hasSecondary = draft.education.some((e) => isSecondarySchoolEntry(e));
  if (hasSecondary && cv.cvMode === 'cads') {
    items.push({
      id: 'education-secondary',
      label: 'University-level education',
      status: 'warning',
      detail: 'CADS advises leaving out high school / pre-university diplomas.',
      fieldId: 'education-0-degreeName',
    });
  }
  if (edu) {
    const courseCount = countCourseworkItems(edu.relevantCoursework);
    items.push({
      id: 'coursework',
      label: 'Relevant coursework (4–6 recommended)',
      status: courseCount >= 4 && courseCount <= 6 ? 'pass' : 'warning',
      detail:
        courseCount === 0
          ? '0 courses listed — consider adding 4–6 courses relevant to your target role.'
          : courseCount <= 3
            ? `${courseCount} course(s) — review if you can add 1–3 more relevant courses (4–6 recommended).`
            : courseCount <= 6
              ? `${courseCount} courses — right in the CADS recommended 4–6 range.`
              : `${courseCount} courses — consider prioritizing the 4–6 most relevant courses.`,
      fieldId: 'education-0-coursework',
    });
  }

  // 6. Weak bullets heuristic check
  let weakBulletCount = 0;
  let firstWeakFieldId: string | undefined;
  draft.experience.forEach((exp, eIdx) => {
    cleanBullets(exp.bullets).forEach((b, bIdx) => {
      const review = reviewBulletHeuristic(b, { isCurrentRole: exp.isPresent });
      if (review.level === 'needs_work') {
        weakBulletCount += 1;
        if (!firstWeakFieldId) firstWeakFieldId = `experience-${eIdx}-bullet-${bIdx}`;
      }
    });
  });
  draft.projects.forEach((proj, pIdx) => {
    cleanBullets(proj.bullets).forEach((b, bIdx) => {
      const review = reviewBulletHeuristic(b, { isCurrentRole: proj.isInProgress });
      if (review.level === 'needs_work') {
        weakBulletCount += 1;
        if (!firstWeakFieldId) firstWeakFieldId = `project-${pIdx}-bullet-${bIdx}`;
      }
    });
  });
  items.push({
    id: 'bullets',
    label: 'Achievement bullets (heuristic)',
    status: weakBulletCount === 0 ? 'pass' : 'warning',
    detail:
      weakBulletCount === 0
        ? 'All bullets appear action-oriented with tools or outcomes.'
        : `${weakBulletCount} bullet(s) could be strengthened using: action verb + task + tool/method + result.`,
    fieldId: firstWeakFieldId,
  });

  // 7. Personal skills limit & evidence check (CADS)
  const personalSkills = (draft.skills.personal ?? []).filter((p) => p.name.trim().length > 0);
  const unbackedPersonal = personalSkills.filter(
    (p) => !p.evidenceSourceId && !(p.evidenceNote ?? '').trim(),
  );
  if (cv.cvMode === 'cads' && personalSkills.length > CADS_MAX_PERSONAL_SKILLS) {
    items.push({
      id: 'personal-skills',
      label: 'Personal skills',
      status: 'warning',
      detail: `${personalSkills.length} personal skills listed — CADS recommends at most ${CADS_MAX_PERSONAL_SKILLS}.`,
      fieldId: 'skills-personal-add',
    });
  } else if (unbackedPersonal.length > 0) {
    items.push({
      id: 'personal-skills',
      label: 'Personal skills evidence',
      status: 'warning',
      detail: `${unbackedPersonal.length} personal skill(s) have no linked supporting example elsewhere in the CV.`,
      fieldId: 'skills-personal-add',
    });
  }

  // 8. Language proficiency
  const missingLangProf = draft.languages.some((l) => l.language.trim() && !l.proficiency);
  if (missingLangProf) {
    items.push({
      id: 'languages',
      label: 'Language proficiency',
      status: 'error',
      detail: 'Every included language must specify a proficiency level.',
      fieldId: 'language-0-proficiency',
    });
  }

  // 9. Duplicates across sections
  const duplicates = findCrossSectionDuplicates(draft);
  if (duplicates.length > 0) {
    items.push({
      id: 'duplicates',
      label: 'Duplicate content check',
      status: 'warning',
      detail: duplicates[0],
    });
  }

  // 10. Unnecessary personal info, references available upon request, salary expectations
  const forbiddenFindings = detectSensitiveOrForbiddenContent(draft);
  if (forbiddenFindings.length > 0) {
    items.push({
      id: 'forbidden-content',
      label: 'CADS content hygiene',
      status: 'warning',
      detail: forbiddenFindings[0],
    });
  } else {
    items.push({
      id: 'forbidden-content',
      label: 'CADS content hygiene',
      status: 'pass',
      detail: 'No salary expectations, "references available upon request", or sensitive personal data detected.',
    });
  }

  // 11. Job description keyword coverage (if pasted)
  if ((draft.jobDescription ?? '').trim()) {
    const jd = analyzeJobDescription(draft.jobDescription ?? '', cv);
    if (jd.totalExtractedKeywords > 0) {
      items.push({
        id: 'jd-keywords',
        label: 'Job description keyword coverage',
        status: jd.missingKeywords.length === 0 ? 'pass' : 'warning',
        detail: `${jd.matchedCount}/${jd.totalExtractedKeywords} (${jd.coveragePercent}% keyword coverage). ${
          jd.missingKeywords.length > 0
            ? `Consider adding if true for you: ${jd.missingKeywords
                .slice(0, 5)
                .map((k) => k.term)
                .join(', ')}.`
            : 'All extracted keywords appear in your CV.'
        }`,
      });
    }
  }

  // 12. Links and Contact Information Readability Checker
  const linkIssues = runLinkReadabilityChecker(draft);
  const linkErrors = linkIssues.filter((i) => i.severity === 'error');
  const linkWarnings = linkIssues.filter((i) => i.severity === 'warning');
  const linkSuggestions = linkIssues.filter((i) => i.severity === 'suggestion');
  if (linkErrors.length > 0) {
    items.push({
      id: 'links-readability',
      label: 'Links and Contact Information',
      status: 'error',
      detail: `${linkErrors[0].section} → ${linkErrors[0].entryName}: ${linkErrors[0].reason} ${linkErrors[0].suggestion}`,
      fieldId: linkErrors[0].fieldId,
    });
  } else if (linkWarnings.length > 0) {
    items.push({
      id: 'links-readability',
      label: 'Links and Contact Information',
      status: 'warning',
      detail: `${linkWarnings[0].section} → ${linkWarnings[0].entryName}: ${linkWarnings[0].reason} ${linkWarnings[0].suggestion}`,
      fieldId: linkWarnings[0].fieldId,
    });
  } else if (linkSuggestions.length > 0) {
    items.push({
      id: 'links-readability',
      label: 'Links and Contact Information',
      status: 'pass',
      detail: `All links are valid. Optional tip: ${linkSuggestions[0].suggestion}`,
      fieldId: linkSuggestions[0].fieldId,
    });
  } else {
    items.push({
      id: 'links-readability',
      label: 'Links and Contact Information',
      status: 'pass',
      detail: 'All professional, project, and credential links pass ATS readability checks.',
    });
  }

  // 13. Output filename
  const expectedPdfName = buildCadsFilename(cv, 'pdf');
  items.push({
    id: 'filename',
    label: 'Output filename',
    status: expectedPdfName.endsWith('_CV.pdf') ? 'pass' : 'warning',
    detail: `Will export as ${expectedPdfName}`,
  });

  return items;
}
