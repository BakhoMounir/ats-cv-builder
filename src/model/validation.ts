import { BULLET_LIMITS, OBJECTIVE_MAX_WORDS } from './constants';
import { countWords } from './guidance';
import type { CVDraft, ValidationError } from './types';

const RESERVED_GITHUB_PATHS = new Set([
  'about',
  'account',
  'collections',
  'contact',
  'enterprise',
  'events',
  'explore',
  'features',
  'issues',
  'login',
  'marketplace',
  'new',
  'notifications',
  'organizations',
  'pricing',
  'pulls',
  'search',
  'security',
  'settings',
  'signup',
  'sponsors',
  'topics',
  'trending',
]);

export function isValidEmail(raw: string): boolean {
  const value = raw.trim();
  if (!value || value.length > 254) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value);
}

export function isValidInternationalPhone(raw: string): boolean {
  const value = raw.trim();
  if (!value.startsWith('+')) return false;
  if (!/^\+[0-9\s().-]+$/.test(value)) return false;
  const digits = value.replace(/\D/g, '');
  return digits.length >= 7 && digits.length <= 15;
}

export function parseHttpsUrl(raw: string): URL | null {
  const value = raw.trim();
  if (!value) return null;
  try {
    const parsed = new URL(value);
    if (parsed.protocol !== 'https:') return null;
    if (!parsed.hostname || !parsed.hostname.includes('.')) return null;
    if (parsed.username || parsed.password) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function isValidHttpsUrl(raw: string): boolean {
  return parseHttpsUrl(raw) !== null;
}

export function isValidLinkedInProfileUrl(raw: string): boolean {
  const parsed = parseHttpsUrl(raw);
  if (!parsed) return false;
  const host = parsed.hostname.toLowerCase();
  const validHost =
    host === 'linkedin.com' ||
    host === 'www.linkedin.com' ||
    /^[a-z]{2}\.linkedin\.com$/.test(host);
  if (!validHost) return false;
  const segments = parsed.pathname.split('/').filter(Boolean);
  if (segments.length < 2) return false;
  const [prefix, handle] = segments;
  if (prefix.toLowerCase() !== 'in') return false;
  return handle.length >= 2 && !/\s/.test(handle);
}

export function isValidGitHubProfileUrl(raw: string): boolean {
  const parsed = parseHttpsUrl(raw);
  if (!parsed) return false;
  const host = parsed.hostname.toLowerCase();
  if (host !== 'github.com' && host !== 'www.github.com') return false;
  const segments = parsed.pathname.split('/').filter(Boolean);
  if (segments.length !== 1) return false;
  const username = segments[0];
  if (RESERVED_GITHUB_PATHS.has(username.toLowerCase())) return false;
  return /^[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,37}[a-zA-Z0-9])?$/.test(username);
}

export function parseFiniteDecimal(raw: string): number | null {
  const value = raw.trim();
  if (!value) return null;
  if (!/^-?\d+(?:\.\d+)?$/.test(value)) return null;
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
}

export function isValidMonth(raw: string): boolean {
  const v = raw.trim();
  return /^(0[1-9]|1[0-2])$/.test(v);
}

export function isValidYear(raw: string): boolean {
  const v = raw.trim();
  if (!/^\d{4}$/.test(v)) return false;
  const num = Number(v);
  return num >= 1950 && num <= 2100;
}

export function compareYearMonth(
  aYear: string,
  aMonth: string,
  bYear: string,
  bMonth: string,
): number {
  const ay = Number(aYear);
  const by = Number(bYear);
  if (ay !== by) return ay - by;
  return Number(aMonth) - Number(bMonth);
}

export function countNonEmptyBullets(bullets: ReadonlyArray<string>): number {
  return bullets.filter((b) => b.trim().length > 0).length;
}

export function validateDraft(draft: CVDraft): ValidationError[] {
  const errors: ValidationError[] = [];

  // 1. Contact Information
  const { contact } = draft;
  if (!contact.fullName.trim()) {
    errors.push({
      fieldId: 'contact-fullName',
      section: 'contact',
      message: 'Full name is required.',
    });
  }
  if (!contact.targetRole.trim()) {
    errors.push({
      fieldId: 'contact-targetRole',
      section: 'contact',
      message: 'Target job title is required.',
    });
  }
  if (!contact.city.trim()) {
    errors.push({
      fieldId: 'contact-city',
      section: 'contact',
      message: 'City is required.',
    });
  }
  if (!contact.country.trim()) {
    errors.push({
      fieldId: 'contact-country',
      section: 'contact',
      message: 'Country is required.',
    });
  }
  if (!contact.email.trim()) {
    errors.push({
      fieldId: 'contact-email',
      section: 'contact',
      message: 'Email address is required.',
    });
  } else if (!isValidEmail(contact.email)) {
    errors.push({
      fieldId: 'contact-email',
      section: 'contact',
      message: 'Enter a valid email address (for example, name@example.com).',
    });
  }
  if (!contact.phone.trim()) {
    errors.push({
      fieldId: 'contact-phone',
      section: 'contact',
      message: 'Phone number with country code is required.',
    });
  } else if (!isValidInternationalPhone(contact.phone)) {
    errors.push({
      fieldId: 'contact-phone',
      section: 'contact',
      message:
        'Include a leading country code (for example, +20 10-0000-0000) with 7 to 15 digits.',
    });
  }
  if (!contact.linkedinUrl.trim()) {
    errors.push({
      fieldId: 'contact-linkedinUrl',
      section: 'contact',
      message: 'LinkedIn profile URL is required.',
    });
  } else if (!isValidLinkedInProfileUrl(contact.linkedinUrl)) {
    errors.push({
      fieldId: 'contact-linkedinUrl',
      section: 'contact',
      message: 'Enter a valid HTTPS LinkedIn profile URL (https://www.linkedin.com/in/your-handle).',
    });
  }
  if (contact.githubUrl.trim() && !isValidGitHubProfileUrl(contact.githubUrl)) {
    errors.push({
      fieldId: 'contact-githubUrl',
      section: 'contact',
      message: 'Enter a valid HTTPS GitHub profile URL (https://github.com/your-username).',
    });
  }
  if (contact.portfolioUrl.trim() && !isValidHttpsUrl(contact.portfolioUrl)) {
    errors.push({
      fieldId: 'contact-portfolioUrl',
      section: 'contact',
      message: 'Portfolio URL must be a valid HTTPS link (starting with https://).',
    });
  }
  (contact.otherLinks ?? []).forEach((link, idx) => {
    const prefix = `contact-otherLink-${idx}`;
    if (!link.label.trim()) {
      errors.push({
        fieldId: `${prefix}-label`,
        section: 'contact',
        message: `Additional link #${idx + 1}: Enter a title (for example, Google Scholar) or remove this row.`,
      });
    }
    if (!link.url.trim()) {
      errors.push({
        fieldId: `${prefix}-url`,
        section: 'contact',
        message: `Additional link #${idx + 1}: Enter an HTTPS URL or remove this row.`,
      });
    } else if (!isValidHttpsUrl(link.url)) {
      errors.push({
        fieldId: `${prefix}-url`,
        section: 'contact',
        message: `Additional link #${idx + 1}: URL must be a valid HTTPS link (starting with https://).`,
      });
    }
  });

  // 2. Career Objective
  const objectiveText = draft.objective.text.trim();
  const objectiveWords = countWords(objectiveText);
  if (!objectiveText) {
    errors.push({
      fieldId: 'objective-text',
      section: 'objective',
      message: 'Career Objective is required.',
    });
  } else if (objectiveWords > OBJECTIVE_MAX_WORDS) {
    errors.push({
      fieldId: 'objective-text',
      section: 'objective',
      message: `Career Objective must be ${OBJECTIVE_MAX_WORDS} words or fewer (currently ${objectiveWords} words).`,
    });
  }

  // 3. Education
  if (draft.education.length === 0) {
    errors.push({
      fieldId: 'education-add',
      section: 'education',
      message: 'Add at least one education entry.',
    });
  } else {
    draft.education.forEach((edu, index) => {
      const prefix = `education-${index}`;
      if (!edu.degreeName.trim()) {
        errors.push({
          fieldId: `${prefix}-degreeName`,
          section: 'education',
          message: `Education #${index + 1}: Degree name is required.`,
        });
      }
      if (!edu.universityName.trim()) {
        errors.push({
          fieldId: `${prefix}-universityName`,
          section: 'education',
          message: `Education #${index + 1}: University name is required.`,
        });
      }
      if (!isValidMonth(edu.graduationMonth)) {
        errors.push({
          fieldId: `${prefix}-graduationMonth`,
          section: 'education',
          message: `Education #${index + 1}: Select a graduation month.`,
        });
      }
      if (!isValidYear(edu.graduationYear)) {
        errors.push({
          fieldId: `${prefix}-graduationYear`,
          section: 'education',
          message: `Education #${index + 1}: Enter a valid 4-digit graduation year.`,
        });
      }

      const hasEarned = edu.gpaEarned.trim() !== '';
      const hasScale = edu.gpaScale.trim() !== '';

      if (edu.gpaStatus === 'above_or_equal_3') {
        if (!hasEarned || !hasScale) {
          errors.push({
            fieldId: !hasEarned ? `${prefix}-gpaEarned` : `${prefix}-gpaScale`,
            section: 'education',
            message: `Education #${index + 1}: Enter both your earned GPA and the original scale for "3.00 or higher".`,
          });
        } else {
          const earned = parseFiniteDecimal(edu.gpaEarned);
          const scale = parseFiniteDecimal(edu.gpaScale);
          if (earned === null || scale === null || scale <= 0 || earned < 0 || earned > scale) {
            errors.push({
              fieldId: earned === null || earned < 0 ? `${prefix}-gpaEarned` : `${prefix}-gpaScale`,
              section: 'education',
              message: `Education #${index + 1}: Enter valid decimal numbers with a positive scale and earned GPA between 0 and the scale.`,
            });
          } else if (earned < 3.0) {
            errors.push({
              fieldId: `${prefix}-gpaStatus`,
              section: 'education',
              message: `Education #${index + 1}: Earned GPA (${edu.gpaEarned.trim()}) is below 3.00 and does not match "3.00 or higher".`,
            });
          }
        }
      } else if (edu.gpaStatus === 'below_3') {
        if (hasEarned !== hasScale) {
          errors.push({
            fieldId: !hasEarned ? `${prefix}-gpaEarned` : `${prefix}-gpaScale`,
            section: 'education',
            message: `Education #${index + 1}: Provide both earned GPA and scale, or leave both blank.`,
          });
        } else if (hasEarned && hasScale) {
          const earned = parseFiniteDecimal(edu.gpaEarned);
          const scale = parseFiniteDecimal(edu.gpaScale);
          if (earned === null || scale === null || scale <= 0 || earned < 0 || earned > scale) {
            errors.push({
              fieldId: earned === null || earned < 0 ? `${prefix}-gpaEarned` : `${prefix}-gpaScale`,
              section: 'education',
              message: `Education #${index + 1}: Enter valid decimal numbers with a positive scale and earned GPA between 0 and the scale.`,
            });
          } else if (earned >= 3.0) {
            errors.push({
              fieldId: `${prefix}-gpaStatus`,
              section: 'education',
              message: `Education #${index + 1}: Earned GPA (${edu.gpaEarned.trim()}) is 3.00 or higher and does not match "Below 3.00".`,
            });
          }
        }
      }
    });
  }

  // 4. Experience
  if (!draft.noExperienceYet && draft.experience.length === 0) {
    errors.push({
      fieldId: 'experience-none',
      section: 'experience',
      message: 'Add at least one experience entry or select "I don’t have experience to add yet."',
    });
  } else if (!draft.noExperienceYet) {
    draft.experience.forEach((exp, index) => {
      const prefix = `experience-${index}`;
      if (!exp.role.trim()) {
        errors.push({
          fieldId: `${prefix}-role`,
          section: 'experience',
          message: `Experience #${index + 1}: Role title is required.`,
        });
      }
      if (!exp.organization.trim()) {
        errors.push({
          fieldId: `${prefix}-organization`,
          section: 'experience',
          message: `Experience #${index + 1}: Organization or self-employment label is required.`,
        });
      }
      if (!exp.location.trim()) {
        errors.push({
          fieldId: `${prefix}-location`,
          section: 'experience',
          message: `Experience #${index + 1}: Location or "Remote" is required.`,
        });
      }
      const startMonthOk = isValidMonth(exp.startMonth);
      const startYearOk = isValidYear(exp.startYear);
      if (!startMonthOk) {
        errors.push({
          fieldId: `${prefix}-startMonth`,
          section: 'experience',
          message: `Experience #${index + 1}: Select a start month.`,
        });
      }
      if (!startYearOk) {
        errors.push({
          fieldId: `${prefix}-startYear`,
          section: 'experience',
          message: `Experience #${index + 1}: Enter a valid 4-digit start year.`,
        });
      }
      if (!exp.isPresent) {
        const endMonthOk = isValidMonth(exp.endMonth);
        const endYearOk = isValidYear(exp.endYear);
        if (!endMonthOk) {
          errors.push({
            fieldId: `${prefix}-endMonth`,
            section: 'experience',
            message: `Experience #${index + 1}: Select an end month or mark as Present.`,
          });
        }
        if (!endYearOk) {
          errors.push({
            fieldId: `${prefix}-endYear`,
            section: 'experience',
            message: `Experience #${index + 1}: Enter a valid 4-digit end year or mark as Present.`,
          });
        }
        if (
          startMonthOk &&
          startYearOk &&
          endMonthOk &&
          endYearOk &&
          compareYearMonth(exp.endYear, exp.endMonth, exp.startYear, exp.startMonth) < 0
        ) {
          errors.push({
            fieldId: `${prefix}-endYear`,
            section: 'experience',
            message: `Experience #${index + 1}: End date cannot be earlier than start date.`,
          });
        }
      }

      const limits = BULLET_LIMITS[exp.priority];
      const bulletCount = countNonEmptyBullets(exp.bullets);
      if (bulletCount < limits.min || bulletCount > limits.max) {
        errors.push({
          fieldId: `${prefix}-bullet-0`,
          section: 'experience',
          message: `Experience #${index + 1} (${exp.priority}): Requires ${limits.min}–${limits.max} non-blank contribution bullets (currently ${bulletCount}).`,
        });
      }
    });
  }

  // 5. Projects
  if (draft.projects.length === 0) {
    errors.push({
      fieldId: 'projects-add',
      section: 'projects',
      message: 'Add at least one project entry.',
    });
  } else {
    draft.projects.forEach((proj, index) => {
      const prefix = `project-${index}`;
      if (!proj.title.trim()) {
        errors.push({
          fieldId: `${prefix}-title`,
          section: 'projects',
          message: `Project #${index + 1}: Project title is required.`,
        });
      }
      if (!proj.isInProgress) {
        if (!isValidMonth(proj.completionMonth)) {
          errors.push({
            fieldId: `${prefix}-completionMonth`,
            section: 'projects',
            message: `Project #${index + 1}: Select a completion month or mark as In progress.`,
          });
        }
        if (!isValidYear(proj.completionYear)) {
          errors.push({
            fieldId: `${prefix}-completionYear`,
            section: 'projects',
            message: `Project #${index + 1}: Enter a valid 4-digit completion year or mark as In progress.`,
          });
        }
      }
      if (proj.url.trim() && !isValidHttpsUrl(proj.url)) {
        errors.push({
          fieldId: `${prefix}-url`,
          section: 'projects',
          message: `Project #${index + 1}: Repository or demo URL must be a valid HTTPS link.`,
        });
      }
      const bulletCount = countNonEmptyBullets(proj.bullets);
      if (bulletCount < 1) {
        errors.push({
          fieldId: `${prefix}-bullet-0`,
          section: 'projects',
          message: `Project #${index + 1}: Add at least one non-blank bullet describing your own contribution.`,
        });
      }
    });
  }

  // 6. Certificates and Awards
  if (!draft.noCertificatesYet && draft.certificates.length === 0) {
    errors.push({
      fieldId: 'certificates-none',
      section: 'certificates',
      message:
        'Add at least one certificate or award, or select "I don’t have certificates or awards to add yet."',
    });
  } else if (!draft.noCertificatesYet) {
    draft.certificates.forEach((cert, index) => {
      const prefix = `certificate-${index}`;
      if (!cert.category) {
        errors.push({
          fieldId: `${prefix}-category`,
          section: 'certificates',
          message: `Certificate/Award #${index + 1}: Select a category.`,
        });
      }
      if (!cert.name.trim()) {
        errors.push({
          fieldId: `${prefix}-name`,
          section: 'certificates',
          message: `Certificate/Award #${index + 1}: Name is required.`,
        });
      }
      if (!cert.organization.trim()) {
        errors.push({
          fieldId: `${prefix}-organization`,
          section: 'certificates',
          message: `Certificate/Award #${index + 1}: Issuing or awarding organization is required.`,
        });
      }
      if (!isValidYear(cert.year)) {
        errors.push({
          fieldId: `${prefix}-year`,
          section: 'certificates',
          message: `Certificate/Award #${index + 1}: Enter a valid 4-digit year.`,
        });
      }
      if (cert.credentialUrl.trim() && !isValidHttpsUrl(cert.credentialUrl)) {
        errors.push({
          fieldId: `${prefix}-credentialUrl`,
          section: 'certificates',
          message: `Certificate/Award #${index + 1}: Credential URL must be a valid HTTPS link.`,
        });
      }
    });
  }

  // 7. Technical Skills
  const nonEmptyTechnical = draft.skills.technical.filter((s) => s.trim().length > 0);
  const nonEmptyCategorySkills = (draft.skills.categories ?? []).flatMap((c) =>
    c.items.filter((s) => s.trim().length > 0),
  );
  if (nonEmptyTechnical.length === 0 && nonEmptyCategorySkills.length === 0) {
    errors.push({
      fieldId: 'skills-technical-input',
      section: 'skills',
      message: 'Add at least one technical skill.',
    });
  }

  // 8. Languages (optional section; validate any added entry)
  draft.languages.forEach((lang, index) => {
    const prefix = `language-${index}`;
    if (!lang.language.trim()) {
      errors.push({
        fieldId: `${prefix}-language`,
        section: 'languages',
        message: `Language #${index + 1}: Language name is required (or remove this row).`,
      });
    }
    if (!lang.proficiency) {
      errors.push({
        fieldId: `${prefix}-proficiency`,
        section: 'languages',
        message: `Language #${index + 1}: Select a proficiency level.`,
      });
    }
  });

  // 9. Extracurricular Activities (optional section; validate any added entry)
  draft.extracurriculars.forEach((extra, index) => {
    const prefix = `extracurricular-${index}`;
    if (!extra.role.trim()) {
      errors.push({
        fieldId: `${prefix}-role`,
        section: 'extracurriculars',
        message: `Extracurricular #${index + 1}: Role or activity name is required.`,
      });
    }
    if (!extra.organization.trim()) {
      errors.push({
        fieldId: `${prefix}-organization`,
        section: 'extracurriculars',
        message: `Extracurricular #${index + 1}: Organization or program is required.`,
      });
    }
    const startMonthOk = isValidMonth(extra.startMonth);
    const startYearOk = isValidYear(extra.startYear);
    if (!startMonthOk) {
      errors.push({
        fieldId: `${prefix}-startMonth`,
        section: 'extracurriculars',
        message: `Extracurricular #${index + 1}: Select a start month.`,
      });
    }
    if (!startYearOk) {
      errors.push({
        fieldId: `${prefix}-startYear`,
        section: 'extracurriculars',
        message: `Extracurricular #${index + 1}: Enter a valid 4-digit start year.`,
      });
    }
    if (!extra.isPresent) {
      const endMonthOk = isValidMonth(extra.endMonth);
      const endYearOk = isValidYear(extra.endYear);
      if (!endMonthOk) {
        errors.push({
          fieldId: `${prefix}-endMonth`,
          section: 'extracurriculars',
          message: `Extracurricular #${index + 1}: Select an end month or mark as Present.`,
        });
      }
      if (!endYearOk) {
        errors.push({
          fieldId: `${prefix}-endYear`,
          section: 'extracurriculars',
          message: `Extracurricular #${index + 1}: Enter a valid 4-digit end year or mark as Present.`,
        });
      }
      if (
        startMonthOk &&
        startYearOk &&
        endMonthOk &&
        endYearOk &&
        compareYearMonth(extra.endYear, extra.endMonth, extra.startYear, extra.startMonth) < 0
      ) {
        errors.push({
          fieldId: `${prefix}-endYear`,
          section: 'extracurriculars',
          message: `Extracurricular #${index + 1}: End date cannot be earlier than start date.`,
        });
      }
    }

    const limits = BULLET_LIMITS[extra.priority];
    const bulletCount = countNonEmptyBullets(extra.bullets);
    if (bulletCount < limits.min || bulletCount > limits.max) {
      errors.push({
        fieldId: `${prefix}-bullet-0`,
        section: 'extracurriculars',
        message: `Extracurricular #${index + 1} (${extra.priority}): Requires ${limits.min}–${limits.max} non-blank contribution bullets (currently ${bulletCount}).`,
      });
    }
  });

  // 10. Custom sections (optional; validate any added section)
  (draft.customSections ?? []).forEach((sec) => {
    const prefix = `custom-${sec.id}`;
    if (!sec.title.trim()) {
      errors.push({
        fieldId: `${prefix}-title`,
        section: 'custom',
        message: 'Custom section: Section title is required (or remove this section).',
      });
    }
    const hasContent = sec.entries.some(
      (entry) =>
        entry.heading.trim().length > 0 ||
        entry.subheading.trim().length > 0 ||
        entry.bullets.some((b) => b.trim().length > 0),
    );
    if (!hasContent) {
      errors.push({
        fieldId: `${prefix}-entry-0-heading`,
        section: 'custom',
        message: `${sec.title.trim() || 'Custom section'}: Add at least one entry heading or bullet (or remove this section).`,
      });
    }
  });

  return errors;
}
