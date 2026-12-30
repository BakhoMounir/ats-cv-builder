import { useState } from 'react';
import {
  BULLET_LIMITS,
  CADS_MAX_PERSONAL_SKILLS,
  CADS_PERSONAL_SKILL_SUGGESTIONS,
  CERTIFICATE_CATEGORIES,
  LANGUAGE_PROFICIENCIES,
  MONTHS,
  PROJECT_TYPES,
} from '../model/constants';
import { countCourseworkItems } from '../model/normalize';
import {
  createEmptyCertificate,
  createEmptyCustomLink,
  createEmptyCustomSectionEntry,
  createEmptyEducation,
  createEmptyExperience,
  createEmptyExtracurricular,
  createEmptyLanguage,
  createEmptyPersonalSkill,
  createEmptyProject,
  createEmptyPublication,
} from '../model/storage';
import type {
  CVDraft,
  CVLink,
  CVMode,
  CertificateCategory,
  CertificateEntry,
  CustomSection,
  CustomSectionEntry,
  EducationEntry,
  EntryPriority,
  ExperienceEntry,
  ExtracurricularEntry,
  GpaStatus,
  LanguageEntry,
  LanguageProficiency,
  ProjectEntry,
  ProjectType,
  PublicationEntry,
} from '../model/types';
import {
  findEmailWarnings,
  findPhoneWarnings,
  isSecondarySchoolEntry,
} from '../model/validation';
import { BulletListEditor } from './BulletListEditor';
import { BulletWritingGuide } from './BulletWritingGuide';
import { LinkListEditor } from './LinkListEditor';

export type ErrorMap = Record<string, string>;

function moveItem<T>(items: T[], index: number, delta: -1 | 1): T[] {
  const target = index + delta;
  if (target < 0 || target >= items.length) return items;
  const next = [...items];
  [next[index], next[target]] = [next[target], next[index]];
  return next;
}

interface ContactSectionProps {
  contact: CVDraft['contact'];
  errors: ErrorMap;
  onChange: (next: CVDraft['contact']) => void;
}

export function ContactSection({ contact, errors, onChange }: ContactSectionProps) {
  const update = (field: keyof CVDraft['contact'], value: string) => {
    onChange({ ...contact, [field]: value });
  };

  return (
    <section className="editor-section" aria-labelledby="section-heading-contact">
      <div className="section-header-row">
        <h2 id="section-heading-contact">1. Contact Information</h2>
        <span className="section-required-tag">Required</span>
      </div>
      <p className="field-hint">
        Include only standard professional contact details. Use HTTPS links for LinkedIn and
        optional GitHub or portfolio profiles.
      </p>

      <div className="field-grid two-col">
        <div className="field">
          <label htmlFor="contact-fullName">
            Full name <span className="required-star" aria-hidden="true">*</span>
          </label>
          <input
            id="contact-fullName"
            type="text"
            value={contact.fullName}
            aria-required="true"
            aria-invalid={Boolean(errors['contact-fullName']) || undefined}
            aria-describedby={errors['contact-fullName'] ? 'contact-fullName-error' : undefined}
            placeholder="e.g., Mohamed Ahmed"
            onChange={(e) => update('fullName', e.target.value)}
          />
          {errors['contact-fullName'] && (
            <p id="contact-fullName-error" className="field-error" role="alert">
              {errors['contact-fullName']}
            </p>
          )}
        </div>

        <div className="field">
          <label htmlFor="contact-targetRole">
            Target job title <span className="required-star" aria-hidden="true">*</span>
          </label>
          <input
            id="contact-targetRole"
            type="text"
            value={contact.targetRole}
            aria-required="true"
            aria-invalid={Boolean(errors['contact-targetRole']) || undefined}
            aria-describedby={errors['contact-targetRole'] ? 'contact-targetRole-error' : undefined}
            placeholder="e.g., Junior AI Engineer"
            onChange={(e) => update('targetRole', e.target.value)}
          />
          {errors['contact-targetRole'] && (
            <p id="contact-targetRole-error" className="field-error" role="alert">
              {errors['contact-targetRole']}
            </p>
          )}
        </div>

        <div className="field">
          <label htmlFor="contact-city">
            City <span className="required-star" aria-hidden="true">*</span>
          </label>
          <input
            id="contact-city"
            type="text"
            value={contact.city}
            aria-required="true"
            aria-invalid={Boolean(errors['contact-city']) || undefined}
            aria-describedby={errors['contact-city'] ? 'contact-city-error' : undefined}
            placeholder="e.g., Cairo"
            onChange={(e) => update('city', e.target.value)}
          />
          {errors['contact-city'] && (
            <p id="contact-city-error" className="field-error" role="alert">
              {errors['contact-city']}
            </p>
          )}
        </div>

        <div className="field">
          <label htmlFor="contact-country">
            Country <span className="required-star" aria-hidden="true">*</span>
          </label>
          <input
            id="contact-country"
            type="text"
            value={contact.country}
            aria-required="true"
            aria-invalid={Boolean(errors['contact-country']) || undefined}
            aria-describedby={errors['contact-country'] ? 'contact-country-error' : undefined}
            placeholder="e.g., Egypt"
            onChange={(e) => update('country', e.target.value)}
          />
          {errors['contact-country'] && (
            <p id="contact-country-error" className="field-error" role="alert">
              {errors['contact-country']}
            </p>
          )}
        </div>

        <div className="field">
          <label htmlFor="contact-email">
            Email <span className="required-star" aria-hidden="true">*</span>
          </label>
          <input
            id="contact-email"
            type="email"
            value={contact.email}
            aria-required="true"
            aria-invalid={Boolean(errors['contact-email']) || undefined}
            aria-describedby={errors['contact-email'] ? 'contact-email-error' : undefined}
            placeholder="name@example.com"
            onChange={(e) => update('email', e.target.value)}
          />
          {errors['contact-email'] && (
            <p id="contact-email-error" className="field-error" role="alert">
              {errors['contact-email']}
            </p>
          )}
          {findEmailWarnings(contact.email).map((warn, i) => (
            <p key={i} className="field-warning" role="note">
              {warn}
            </p>
          ))}
        </div>

        <div className="field">
          <label htmlFor="contact-phone">
            Phone (with country code) <span className="required-star" aria-hidden="true">*</span>
          </label>
          <input
            id="contact-phone"
            type="tel"
            value={contact.phone}
            aria-required="true"
            aria-invalid={Boolean(errors['contact-phone']) || undefined}
            aria-describedby={errors['contact-phone'] ? 'contact-phone-error' : undefined}
            placeholder="+20 10-0000-0000"
            onChange={(e) => update('phone', e.target.value)}
          />
          {errors['contact-phone'] && (
            <p id="contact-phone-error" className="field-error" role="alert">
              {errors['contact-phone']}
            </p>
          )}
          {findPhoneWarnings(contact.phone, contact.country).map((warn, i) => (
            <p key={i} className="field-warning" role="note">
              {warn}
            </p>
          ))}
        </div>

        <div className="field">
          <label htmlFor="contact-linkedinUrl">
            LinkedIn profile URL <span className="required-star" aria-hidden="true">*</span>
          </label>
          <input
            id="contact-linkedinUrl"
            type="url"
            value={contact.linkedinUrl}
            aria-required="true"
            aria-invalid={Boolean(errors['contact-linkedinUrl']) || undefined}
            aria-describedby={
              errors['contact-linkedinUrl'] ? 'contact-linkedinUrl-error' : undefined
            }
            placeholder="https://www.linkedin.com/in/your-handle"
            onChange={(e) => update('linkedinUrl', e.target.value)}
          />
          {errors['contact-linkedinUrl'] && (
            <p id="contact-linkedinUrl-error" className="field-error" role="alert">
              {errors['contact-linkedinUrl']}
            </p>
          )}
        </div>

        <div className="field">
          <label htmlFor="contact-githubUrl">GitHub profile URL (optional)</label>
          <input
            id="contact-githubUrl"
            type="url"
            value={contact.githubUrl}
            aria-invalid={Boolean(errors['contact-githubUrl']) || undefined}
            aria-describedby={errors['contact-githubUrl'] ? 'contact-githubUrl-error' : undefined}
            placeholder="https://github.com/your-username"
            onChange={(e) => update('githubUrl', e.target.value)}
          />
          {errors['contact-githubUrl'] && (
            <p id="contact-githubUrl-error" className="field-error" role="alert">
              {errors['contact-githubUrl']}
            </p>
          )}
        </div>
      </div>

      <div className="field-grid two-col">
        <div className="field">
          <label htmlFor="contact-portfolioUrl">Portfolio URL (optional)</label>
          <input
            id="contact-portfolioUrl"
            type="url"
            value={contact.portfolioUrl}
            aria-invalid={Boolean(errors['contact-portfolioUrl']) || undefined}
            aria-describedby={
              errors['contact-portfolioUrl'] ? 'contact-portfolioUrl-error' : undefined
            }
            placeholder="https://your-portfolio.example.com"
            onChange={(e) => update('portfolioUrl', e.target.value)}
          />
          {errors['contact-portfolioUrl'] && (
            <p id="contact-portfolioUrl-error" className="field-error" role="alert">
              {errors['contact-portfolioUrl']}
            </p>
          )}
        </div>

        <div className="field">
          <label htmlFor="contact-behanceUrl">Behance URL (optional — for design/media)</label>
          <input
            id="contact-behanceUrl"
            type="url"
            value={contact.behanceUrl ?? ''}
            aria-invalid={Boolean(errors['contact-behanceUrl']) || undefined}
            aria-describedby={
              errors['contact-behanceUrl'] ? 'contact-behanceUrl-error' : undefined
            }
            placeholder="https://www.behance.net/your-username"
            onChange={(e) => update('behanceUrl', e.target.value)}
          />
          {errors['contact-behanceUrl'] && (
            <p id="contact-behanceUrl-error" className="field-error" role="alert">
              {errors['contact-behanceUrl']}
            </p>
          )}
        </div>
      </div>

      {contact.fullName.trim().split(/\s+/).length > 2 && (
        <div className="field-grid two-col">
          <div className="field">
            <label htmlFor="contact-pref-first">Preferred first name for filename (optional)</label>
            <input
              id="contact-pref-first"
              type="text"
              value={contact.preferredFirstName ?? ''}
              placeholder={contact.fullName.trim().split(/\s+/)[0]}
              onChange={(e) => update('preferredFirstName', e.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="contact-pref-last">Preferred last name for filename (optional)</label>
            <input
              id="contact-pref-last"
              type="text"
              value={contact.preferredLastName ?? ''}
              placeholder={contact.fullName.trim().split(/\s+/).slice(-1)[0]}
              onChange={(e) => update('preferredLastName', e.target.value)}
            />
          </div>
        </div>
      )}

      <div className="other-links-group">
        <div className="section-header-row">
          <span className="field-label">Additional links (optional)</span>
          <span className="section-optional-tag">Optional</span>
        </div>
        <p className="field-hint">
          Add optional links such as Google Scholar, Kaggle, ORCID, Hugging Face, or a technical
          blog—each with a title and HTTPS URL.
        </p>

        {(contact.otherLinks ?? []).map((link, idx) => {
          const prefix = `contact-otherLink-${idx}`;
          const links = contact.otherLinks ?? [];
          return (
            <div key={link.id} className="entry-card compact-card">
              <div className="entry-card-header">
                <h3>Additional link #{idx + 1}</h3>
                <div className="row-action-buttons">
                  <button
                    type="button"
                    className="btn btn-small btn-secondary"
                    disabled={idx === 0}
                    onClick={() =>
                      onChange({ ...contact, otherLinks: moveItem(links, idx, -1) })
                    }
                  >
                    Move Up
                  </button>
                  <button
                    type="button"
                    className="btn btn-small btn-secondary"
                    disabled={idx === links.length - 1}
                    onClick={() =>
                      onChange({ ...contact, otherLinks: moveItem(links, idx, 1) })
                    }
                  >
                    Move Down
                  </button>
                  <button
                    type="button"
                    className="btn btn-small btn-ghost-danger"
                    onClick={() =>
                      onChange({
                        ...contact,
                        otherLinks: links.filter((_, i) => i !== idx),
                      })
                    }
                  >
                    Remove
                  </button>
                </div>
              </div>

              <div className="field-grid two-col">
                <div className="field">
                  <label htmlFor={`${prefix}-label`}>
                    Link title <span className="required-star" aria-hidden="true">*</span>
                  </label>
                  <input
                    id={`${prefix}-label`}
                    type="text"
                    value={link.label}
                    aria-required="true"
                    aria-invalid={Boolean(errors[`${prefix}-label`]) || undefined}
                    placeholder="e.g., Google Scholar, Kaggle, ORCID"
                    onChange={(e) => {
                      const next = links.map((item, i) =>
                        i === idx ? { ...item, label: e.target.value } : item,
                      );
                      onChange({ ...contact, otherLinks: next });
                    }}
                  />
                  {errors[`${prefix}-label`] && (
                    <p className="field-error" role="alert">
                      {errors[`${prefix}-label`]}
                    </p>
                  )}
                </div>

                <div className="field">
                  <label htmlFor={`${prefix}-url`}>
                    Link URL (HTTPS) <span className="required-star" aria-hidden="true">*</span>
                  </label>
                  <input
                    id={`${prefix}-url`}
                    type="url"
                    value={link.url}
                    aria-required="true"
                    aria-invalid={Boolean(errors[`${prefix}-url`]) || undefined}
                    placeholder="https://scholar.google.com/citations?user=..."
                    onChange={(e) => {
                      const next = links.map((item, i) =>
                        i === idx ? { ...item, url: e.target.value } : item,
                      );
                      onChange({ ...contact, otherLinks: next });
                    }}
                  />
                  {errors[`${prefix}-url`] && (
                    <p className="field-error" role="alert">
                      {errors[`${prefix}-url`]}
                    </p>
                  )}
                </div>
              </div>
            </div>
          );
        })}

        <div>
          <button
            type="button"
            className="btn btn-small btn-secondary"
            onClick={() =>
              onChange({
                ...contact,
                otherLinks: [...(contact.otherLinks ?? []), createEmptyCustomLink()],
              })
            }
          >
            + Add Link
          </button>
        </div>
      </div>

      <LinkListEditor
        title="Professional Links (Multi-Link Manager)"
        context="header"
        fieldPrefix="header"
        links={contact.professionalLinks ?? []}
        onChange={(professionalLinks) => onChange({ ...contact, professionalLinks })}
        addButtonLabel="+ Add Professional Link"
        errors={errors}
      />
    </section>
  );
}

interface EducationSectionProps {
  entries: EducationEntry[];
  errors: ErrorMap;
  onChange: (next: EducationEntry[]) => void;
}

export function EducationSection({ entries, errors, onChange }: EducationSectionProps) {
  const updateEntry = (index: number, patch: Partial<EducationEntry>) => {
    const next = entries.map((item, i) => (i === index ? { ...item, ...patch } : item));
    onChange(next);
  };

  return (
    <section className="editor-section" aria-labelledby="section-heading-education">
      <div className="section-header-row">
        <h2 id="section-heading-education">3. Education</h2>
        <span className="section-required-tag">At least 1 required</span>
      </div>

      {errors['education-add'] && (
        <p id="education-add-error" className="field-error" role="alert">
          {errors['education-add']}
        </p>
      )}

      {entries.map((edu, index) => {
        const prefix = `education-${index}`;
        return (
          <div key={edu.id} className="entry-card">
            <div className="entry-card-header">
              <h3>Education #{index + 1}</h3>
              <div className="row-action-buttons">
                <button
                  type="button"
                  className="btn btn-small btn-secondary"
                  disabled={index === 0}
                  onClick={() => onChange(moveItem(entries, index, -1))}
                >
                  Move Up
                </button>
                <button
                  type="button"
                  className="btn btn-small btn-secondary"
                  disabled={index === entries.length - 1}
                  onClick={() => onChange(moveItem(entries, index, 1))}
                >
                  Move Down
                </button>
                <button
                  type="button"
                  className="btn btn-small btn-ghost-danger"
                  onClick={() => onChange(entries.filter((_, i) => i !== index))}
                >
                  Remove
                </button>
              </div>
            </div>

            <div className="field-grid two-col">
              <div className="field">
                <label htmlFor={`${prefix}-degreeName`}>
                  Degree title (spell out before abbreviation){' '}
                  <span className="required-star" aria-hidden="true">*</span>
                </label>
                <input
                  id={`${prefix}-degreeName`}
                  type="text"
                  value={edu.degreeName}
                  aria-required="true"
                  aria-invalid={Boolean(errors[`${prefix}-degreeName`]) || undefined}
                  aria-describedby={
                    errors[`${prefix}-degreeName`] ? `${prefix}-degreeName-error` : undefined
                  }
                  placeholder="e.g., Bachelor of Technology (BTech) in AI and Data Science"
                  onChange={(e) => updateEntry(index, { degreeName: e.target.value })}
                />
                {errors[`${prefix}-degreeName`] && (
                  <p id={`${prefix}-degreeName-error`} className="field-error" role="alert">
                    {errors[`${prefix}-degreeName`]}
                  </p>
                )}
                {isSecondarySchoolEntry(edu) && (
                  <p className="field-warning" role="note">
                    CADS recommends omitting high school and pre-university diplomas from your
                    university CV.
                  </p>
                )}
              </div>

              <div className="field">
                <label htmlFor={`${prefix}-programme`}>
                  Programme / Specialization (used in CADS filename)
                </label>
                <input
                  id={`${prefix}-programme`}
                  type="text"
                  value={edu.programme ?? ''}
                  placeholder="e.g., AI and Data Science, Mechanical Engineering, Graphic Design"
                  onChange={(e) => updateEntry(index, { programme: e.target.value })}
                />
              </div>

              <div className="field">
                <label htmlFor={`${prefix}-universityName`}>
                  University name <span className="required-star" aria-hidden="true">*</span>
                </label>
                <input
                  id={`${prefix}-universityName`}
                  type="text"
                  value={edu.universityName}
                  aria-required="true"
                  aria-invalid={Boolean(errors[`${prefix}-universityName`]) || undefined}
                  aria-describedby={
                    errors[`${prefix}-universityName`]
                      ? `${prefix}-universityName-error`
                      : undefined
                  }
                  placeholder="e.g., Elsewedy University of Technology (SUTECH)"
                  onChange={(e) => updateEntry(index, { universityName: e.target.value })}
                />
                {errors[`${prefix}-universityName`] && (
                  <p id={`${prefix}-universityName-error`} className="field-error" role="alert">
                    {errors[`${prefix}-universityName`]}
                  </p>
                )}
              </div>

              <div className="field">
                <label htmlFor={`${prefix}-graduationMonth`}>
                  Graduation month <span className="required-star" aria-hidden="true">*</span>
                </label>
                <select
                  id={`${prefix}-graduationMonth`}
                  value={edu.graduationMonth}
                  aria-required="true"
                  aria-invalid={Boolean(errors[`${prefix}-graduationMonth`]) || undefined}
                  onChange={(e) => updateEntry(index, { graduationMonth: e.target.value })}
                >
                  <option value="">Select month</option>
                  {MONTHS.map((m) => (
                    <option key={m.value} value={m.value}>
                      {m.label}
                    </option>
                  ))}
                </select>
                {errors[`${prefix}-graduationMonth`] && (
                  <p className="field-error" role="alert">
                    {errors[`${prefix}-graduationMonth`]}
                  </p>
                )}
              </div>

              <div className="field">
                <label htmlFor={`${prefix}-graduationYear`}>
                  Graduation year <span className="required-star" aria-hidden="true">*</span>
                </label>
                <input
                  id={`${prefix}-graduationYear`}
                  type="text"
                  inputMode="numeric"
                  maxLength={4}
                  value={edu.graduationYear}
                  aria-required="true"
                  aria-invalid={Boolean(errors[`${prefix}-graduationYear`]) || undefined}
                  placeholder="e.g., 2027"
                  onChange={(e) => updateEntry(index, { graduationYear: e.target.value })}
                />
                {errors[`${prefix}-graduationYear`] && (
                  <p className="field-error" role="alert">
                    {errors[`${prefix}-graduationYear`]}
                  </p>
                )}
              </div>
            </div>

            <div className="checkbox-field">
              <input
                id={`${prefix}-isExpected`}
                type="checkbox"
                checked={edu.isExpectedGraduation}
                onChange={(e) => updateEntry(index, { isExpectedGraduation: e.target.checked })}
              />
              <label htmlFor={`${prefix}-isExpected`}>Expected graduation</label>
            </div>

            <div className="field-grid three-col">
              <div className="field">
                <label htmlFor={`${prefix}-gpaStatus`}>
                  CGPA display <span className="required-star" aria-hidden="true">*</span>
                </label>
                <select
                  id={`${prefix}-gpaStatus`}
                  value={edu.gpaStatus}
                  aria-required="true"
                  aria-invalid={Boolean(errors[`${prefix}-gpaStatus`]) || undefined}
                  onChange={(e) =>
                    updateEntry(index, { gpaStatus: e.target.value as GpaStatus })
                  }
                >
                  <option value="include">Show official registrar CGPA (CADS default)</option>
                  <option value="above_or_equal_3">3.00 or higher</option>
                  <option value="below_3">Below 3.00</option>
                  <option value="unavailable">Unavailable / not applicable</option>
                </select>
                {errors[`${prefix}-gpaStatus`] && (
                  <p className="field-error" role="alert">
                    {errors[`${prefix}-gpaStatus`]}
                  </p>
                )}
              </div>

              {edu.gpaStatus !== 'unavailable' && (
                <>
                  <div className="field">
                    <label htmlFor={`${prefix}-gpaEarned`}>
                      Earned GPA{' '}
                      {edu.gpaStatus === 'above_or_equal_3' && (
                        <span className="required-star" aria-hidden="true">*</span>
                      )}
                    </label>
                    <input
                      id={`${prefix}-gpaEarned`}
                      type="text"
                      inputMode="decimal"
                      value={edu.gpaEarned}
                      aria-required={edu.gpaStatus === 'above_or_equal_3' ? 'true' : undefined}
                      aria-invalid={Boolean(errors[`${prefix}-gpaEarned`]) || undefined}
                      placeholder="e.g., 4.00"
                      onChange={(e) => updateEntry(index, { gpaEarned: e.target.value })}
                    />
                    {errors[`${prefix}-gpaEarned`] && (
                      <p className="field-error" role="alert">
                        {errors[`${prefix}-gpaEarned`]}
                      </p>
                    )}
                  </div>

                  <div className="field">
                    <label htmlFor={`${prefix}-gpaScale`}>
                      Original scale{' '}
                      {edu.gpaStatus === 'above_or_equal_3' && (
                        <span className="required-star" aria-hidden="true">*</span>
                      )}
                    </label>
                    <input
                      id={`${prefix}-gpaScale`}
                      type="text"
                      inputMode="decimal"
                      value={edu.gpaScale}
                      aria-required={edu.gpaStatus === 'above_or_equal_3' ? 'true' : undefined}
                      aria-invalid={Boolean(errors[`${prefix}-gpaScale`]) || undefined}
                      placeholder="e.g., 4.30"
                      onChange={(e) => updateEntry(index, { gpaScale: e.target.value })}
                    />
                    {errors[`${prefix}-gpaScale`] && (
                      <p className="field-error" role="alert">
                        {errors[`${prefix}-gpaScale`]}
                      </p>
                    )}
                  </div>
                </>
              )}
            </div>
            <p className="field-hint">
              Use the exact CGPA on your official registrar record with its original scale (SUTech
              uses 4.30; other universities may use 4.00 or 5.00). Never convert or inflate grades.
            </p>

            <div className="field">
              <div className="bullet-editor-header">
                <label htmlFor={`${prefix}-coursework`}>Relevant coursework (optional)</label>
                {(() => {
                  const cnt = countCourseworkItems(edu.relevantCoursework);
                  const cls = cnt >= 4 && cnt <= 6 ? 'is-valid' : 'is-warning';
                  const msg =
                    cnt === 0
                      ? '0 courses — consider adding 4–6 relevant courses'
                      : cnt <= 3
                        ? `${cnt} course${cnt === 1 ? '' : 's'} — review additional relevant courses`
                        : cnt <= 6
                          ? `${cnt} courses — Recommended range (4–6)`
                          : `${cnt} courses — prioritize the 4–6 most relevant`;
                  return (
                    <span className={`bullet-count-badge ${cls}`} aria-live="polite">
                      {msg}
                    </span>
                  );
                })()}
              </div>
              <input
                id={`${prefix}-coursework`}
                type="text"
                value={edu.relevantCoursework}
                placeholder="Comma-separated courses directly relevant to your target role (4–6 recommended)"
                onChange={(e) => updateEntry(index, { relevantCoursework: e.target.value })}
              />
            </div>

            <div className="field">
              <label htmlFor={`${prefix}-activities`}>Relevant student activities (optional)</label>
              <input
                id={`${prefix}-activities`}
                type="text"
                value={edu.academicActivities}
                placeholder="e.g., IEEE SUTech Student Branch, Robotics Club, Engineering Design Team"
                onChange={(e) => updateEntry(index, { academicActivities: e.target.value })}
              />
            </div>

            <LinkListEditor
              title="Education Links"
              context="education"
              fieldPrefix={prefix}
              links={edu.links ?? []}
              onChange={(links) => updateEntry(index, { links })}
              linkLayout={edu.linkLayout ?? 'auto'}
              onChangeLayout={(linkLayout) => updateEntry(index, { linkLayout })}
              allowLinkedTitle
              compact
              addButtonLabel="+ Add Education Link"
              errors={errors}
            />
          </div>
        );
      })}

      <button
        id="education-add"
        type="button"
        className="btn btn-secondary"
        onClick={() => onChange([...entries, createEmptyEducation()])}
      >
        + Add Education
      </button>
    </section>
  );
}

interface ExperienceSectionProps {
  cvMode?: CVMode;
  noExperienceYet: boolean;
  entries: ExperienceEntry[];
  errors: ErrorMap;
  onToggleNone: (none: boolean) => void;
  onChange: (next: ExperienceEntry[]) => void;
}

export function ExperienceSection({
  cvMode = 'cads',
  noExperienceYet,
  entries,
  errors,
  onToggleNone,
  onChange,
}: ExperienceSectionProps) {
  const updateEntry = (index: number, patch: Partial<ExperienceEntry>) => {
    const next = entries.map((item, i) => (i === index ? { ...item, ...patch } : item));
    onChange(next);
  };

  return (
    <section className="editor-section" aria-labelledby="section-heading-experience">
      <div className="section-header-row">
        <h2 id="section-heading-experience">4. Experience</h2>
        <span className="section-required-tag">Add entry or choose “None yet”</span>
      </div>
      <p className="field-hint">
        Relevant internships, freelance work, part-time jobs, volunteering, and research
        assistantships all count. Choose <strong>Key (3–5 bullets)</strong> when you can describe at
        least three distinct contributions or results you could discuss in an interview; choose{' '}
        <strong>Supporting (1–2 bullets)</strong> for shorter or less directly relevant roles.
      </p>

      <BulletWritingGuide contextLabel="Experience" />

      <div className="checkbox-field review-checkbox">
        <input
          id="experience-none"
          type="checkbox"
          checked={noExperienceYet}
          onChange={(e) => onToggleNone(e.target.checked)}
        />
        <label htmlFor="experience-none">I don’t have experience to add yet</label>
      </div>

      {errors['experience-none'] && (
        <p className="field-error" role="alert">
          {errors['experience-none']}
        </p>
      )}

      {!noExperienceYet && (
        <>
          {entries.map((exp, index) => {
            const prefix = `experience-${index}`;
            const limits = BULLET_LIMITS[exp.priority];
            return (
              <div key={exp.id} className="entry-card">
                <div className="entry-card-header">
                  <h3>Experience #{index + 1}</h3>
                  <div className="row-action-buttons">
                    <button
                      type="button"
                      className="btn btn-small btn-secondary"
                      disabled={index === 0}
                      onClick={() => onChange(moveItem(entries, index, -1))}
                    >
                      Move Up
                    </button>
                    <button
                      type="button"
                      className="btn btn-small btn-secondary"
                      disabled={index === entries.length - 1}
                      onClick={() => onChange(moveItem(entries, index, 1))}
                    >
                      Move Down
                    </button>
                    <button
                      type="button"
                      className="btn btn-small btn-ghost-danger"
                      onClick={() => onChange(entries.filter((_, i) => i !== index))}
                    >
                      Remove
                    </button>
                  </div>
                </div>

                <div className="field-grid two-col">
                  <div className="field">
                    <label htmlFor={`${prefix}-role`}>
                      Role title <span className="required-star" aria-hidden="true">*</span>
                    </label>
                    <input
                      id={`${prefix}-role`}
                      type="text"
                      value={exp.role}
                      aria-required="true"
                      aria-invalid={Boolean(errors[`${prefix}-role`]) || undefined}
                      placeholder="e.g., Freelance Data Science and AI Engineer"
                      onChange={(e) => updateEntry(index, { role: e.target.value })}
                    />
                    {errors[`${prefix}-role`] && (
                      <p className="field-error" role="alert">
                        {errors[`${prefix}-role`]}
                      </p>
                    )}
                  </div>

                  <div className="field">
                    <label htmlFor={`${prefix}-organization`}>
                      Organization or self-employment label{' '}
                      <span className="required-star" aria-hidden="true">*</span>
                    </label>
                    <input
                      id={`${prefix}-organization`}
                      type="text"
                      value={exp.organization}
                      aria-required="true"
                      aria-invalid={Boolean(errors[`${prefix}-organization`]) || undefined}
                      placeholder="e.g., Self-employed or Company Name"
                      onChange={(e) => updateEntry(index, { organization: e.target.value })}
                    />
                    {errors[`${prefix}-organization`] && (
                      <p className="field-error" role="alert">
                        {errors[`${prefix}-organization`]}
                      </p>
                    )}
                  </div>

                  <div className="field">
                    <label htmlFor={`${prefix}-location`}>
                      Location or “Remote”{' '}
                      <span className="required-star" aria-hidden="true">*</span>
                    </label>
                    <input
                      id={`${prefix}-location`}
                      type="text"
                      value={exp.location}
                      aria-required="true"
                      aria-invalid={Boolean(errors[`${prefix}-location`]) || undefined}
                      placeholder="e.g., Cairo, Egypt or Remote"
                      onChange={(e) => updateEntry(index, { location: e.target.value })}
                    />
                    {errors[`${prefix}-location`] && (
                      <p className="field-error" role="alert">
                        {errors[`${prefix}-location`]}
                      </p>
                    )}
                  </div>

                  <div className="field">
                    <label htmlFor={`${prefix}-priority`}>
                      Entry priority (editor only){' '}
                      <span className="required-star" aria-hidden="true">*</span>
                    </label>
                    <select
                      id={`${prefix}-priority`}
                      value={exp.priority}
                      onChange={(e) =>
                        updateEntry(index, { priority: e.target.value as EntryPriority })
                      }
                    >
                      <option value="key">Key experience (3–5 bullets)</option>
                      <option value="supporting">Supporting experience (1–2 bullets)</option>
                    </select>
                  </div>

                  <div className="field">
                    <label htmlFor={`${prefix}-startMonth`}>
                      Start month <span className="required-star" aria-hidden="true">*</span>
                    </label>
                    <select
                      id={`${prefix}-startMonth`}
                      value={exp.startMonth}
                      aria-required="true"
                      aria-invalid={Boolean(errors[`${prefix}-startMonth`]) || undefined}
                      onChange={(e) => updateEntry(index, { startMonth: e.target.value })}
                    >
                      <option value="">Select month</option>
                      {MONTHS.map((m) => (
                        <option key={m.value} value={m.value}>
                          {m.label}
                        </option>
                      ))}
                    </select>
                    {errors[`${prefix}-startMonth`] && (
                      <p className="field-error" role="alert">
                        {errors[`${prefix}-startMonth`]}
                      </p>
                    )}
                  </div>

                  <div className="field">
                    <label htmlFor={`${prefix}-startYear`}>
                      Start year <span className="required-star" aria-hidden="true">*</span>
                    </label>
                    <input
                      id={`${prefix}-startYear`}
                      type="text"
                      inputMode="numeric"
                      maxLength={4}
                      value={exp.startYear}
                      aria-required="true"
                      aria-invalid={Boolean(errors[`${prefix}-startYear`]) || undefined}
                      placeholder="e.g., 2025"
                      onChange={(e) => updateEntry(index, { startYear: e.target.value })}
                    />
                    {errors[`${prefix}-startYear`] && (
                      <p className="field-error" role="alert">
                        {errors[`${prefix}-startYear`]}
                      </p>
                    )}
                  </div>
                </div>

                <div className="checkbox-field">
                  <input
                    id={`${prefix}-isPresent`}
                    type="checkbox"
                    checked={exp.isPresent}
                    onChange={(e) => updateEntry(index, { isPresent: e.target.checked })}
                  />
                  <label htmlFor={`${prefix}-isPresent`}>Present (currently active)</label>
                </div>

                {!exp.isPresent && (
                  <div className="field-grid two-col">
                    <div className="field">
                      <label htmlFor={`${prefix}-endMonth`}>
                        End month <span className="required-star" aria-hidden="true">*</span>
                      </label>
                      <select
                        id={`${prefix}-endMonth`}
                        value={exp.endMonth}
                        aria-required="true"
                        aria-invalid={Boolean(errors[`${prefix}-endMonth`]) || undefined}
                        onChange={(e) => updateEntry(index, { endMonth: e.target.value })}
                      >
                        <option value="">Select month</option>
                        {MONTHS.map((m) => (
                          <option key={m.value} value={m.value}>
                            {m.label}
                          </option>
                        ))}
                      </select>
                      {errors[`${prefix}-endMonth`] && (
                        <p className="field-error" role="alert">
                          {errors[`${prefix}-endMonth`]}
                        </p>
                      )}
                    </div>

                    <div className="field">
                      <label htmlFor={`${prefix}-endYear`}>
                        End year <span className="required-star" aria-hidden="true">*</span>
                      </label>
                      <input
                        id={`${prefix}-endYear`}
                        type="text"
                        inputMode="numeric"
                        maxLength={4}
                        value={exp.endYear}
                        aria-required="true"
                        aria-invalid={Boolean(errors[`${prefix}-endYear`]) || undefined}
                        placeholder="e.g., 2026"
                        onChange={(e) => updateEntry(index, { endYear: e.target.value })}
                      />
                      {errors[`${prefix}-endYear`] && (
                        <p className="field-error" role="alert">
                          {errors[`${prefix}-endYear`]}
                        </p>
                      )}
                    </div>
                  </div>
                )}

                <BulletListEditor
                  idPrefix={prefix}
                  label="Achievement bullets"
                  bullets={exp.bullets}
                  minBullets={cvMode === 'cads' ? 1 : limits.min}
                  maxBullets={cvMode === 'cads' ? undefined : limits.max}
                  isCurrentRole={exp.isPresent}
                  errorMessage={errors[`${prefix}-bullet-0`]}
                  onChange={(bullets) => updateEntry(index, { bullets })}
                />

                <LinkListEditor
                  title="Experience Links"
                  context="experience"
                  fieldPrefix={prefix}
                  links={exp.links ?? []}
                  onChange={(links) => updateEntry(index, { links })}
                  linkLayout={exp.linkLayout ?? 'auto'}
                  onChangeLayout={(linkLayout) => updateEntry(index, { linkLayout })}
                  allowLinkedTitle
                  compact
                  addButtonLabel="+ Add Experience Link"
                  errors={errors}
                />
              </div>
            );
          })}

          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => onChange([...entries, createEmptyExperience()])}
          >
            + Add Experience
          </button>
        </>
      )}
    </section>
  );
}

interface ProjectsSectionProps {
  noProjectsYet?: boolean;
  entries: ProjectEntry[];
  errors: ErrorMap;
  onToggleNone?: (next: boolean) => void;
  onChange: (next: ProjectEntry[]) => void;
}

export function ProjectsSection({
  noProjectsYet = false,
  entries,
  errors,
  onToggleNone,
  onChange,
}: ProjectsSectionProps) {
  const updateEntry = (index: number, patch: Partial<ProjectEntry>) => {
    const next = entries.map((item, i) => (i === index ? { ...item, ...patch } : item));
    onChange(next);
  };

  return (
    <section className="editor-section" aria-labelledby="section-heading-projects">
      <div className="section-header-row">
        <h2 id="section-heading-projects">5. Projects</h2>
        <span className="section-required-tag">Recommended (or choose None yet)</span>
      </div>
      <p className="field-hint">
        Include graduation, semester, lab, workshop, studio, competition, research, or personal
        projects from any discipline. State the problem, your personal role, the tools/methods, and
        the result, and add a link where available.
      </p>

      <BulletWritingGuide contextLabel="Projects" />

      {onToggleNone && (
        <div className="checkbox-field none-yet-box">
          <input
            id="projects-none"
            type="checkbox"
            checked={noProjectsYet}
            onChange={(e) => onToggleNone(e.target.checked)}
          />
          <label htmlFor="projects-none">
            I don’t have projects to add yet (CADS strongly recommends including at least one
            academic, lab, or studio project if you have one)
          </label>
        </div>
      )}

      {errors['projects-add'] && (
        <p className="field-error" role="alert">
          {errors['projects-add']}
        </p>
      )}

      {!noProjectsYet && entries.map((proj, index) => {
        const prefix = `project-${index}`;
        return (
          <div key={proj.id} className="entry-card">
            <div className="entry-card-header">
              <h3>Project #{index + 1}</h3>
              <div className="row-action-buttons">
                <button
                  type="button"
                  className="btn btn-small btn-secondary"
                  disabled={index === 0}
                  onClick={() => onChange(moveItem(entries, index, -1))}
                >
                  Move Up
                </button>
                <button
                  type="button"
                  className="btn btn-small btn-secondary"
                  disabled={index === entries.length - 1}
                  onClick={() => onChange(moveItem(entries, index, 1))}
                >
                  Move Down
                </button>
                <button
                  type="button"
                  className="btn btn-small btn-ghost-danger"
                  onClick={() => onChange(entries.filter((_, i) => i !== index))}
                >
                  Remove
                </button>
              </div>
            </div>

            <div className="field-grid two-col">
              <div className="field">
                <label htmlFor={`${prefix}-title`}>
                  Project title <span className="required-star" aria-hidden="true">*</span>
                </label>
                <input
                  id={`${prefix}-title`}
                  type="text"
                  value={proj.title}
                  aria-required="true"
                  aria-invalid={Boolean(errors[`${prefix}-title`]) || undefined}
                  placeholder="e.g., DistilBERT Inference Benchmark"
                  onChange={(e) => updateEntry(index, { title: e.target.value })}
                />
                {errors[`${prefix}-title`] && (
                  <p className="field-error" role="alert">
                    {errors[`${prefix}-title`]}
                  </p>
                )}
              </div>

              <div className="field">
                <label htmlFor={`${prefix}-projectType`}>Project type (optional)</label>
                <select
                  id={`${prefix}-projectType`}
                  value={proj.projectType}
                  onChange={(e) =>
                    updateEntry(index, { projectType: e.target.value as ProjectType })
                  }
                >
                  <option value="">None / unspecified</option>
                  {PROJECT_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="checkbox-field">
              <input
                id={`${prefix}-isInProgress`}
                type="checkbox"
                checked={proj.isInProgress}
                onChange={(e) => updateEntry(index, { isInProgress: e.target.checked })}
              />
              <label htmlFor={`${prefix}-isInProgress`}>In progress</label>
            </div>

            {!proj.isInProgress && (
              <div className="field-grid two-col">
                <div className="field">
                  <label htmlFor={`${prefix}-completionMonth`}>
                    Completion month <span className="required-star" aria-hidden="true">*</span>
                  </label>
                  <select
                    id={`${prefix}-completionMonth`}
                    value={proj.completionMonth}
                    aria-required="true"
                    aria-invalid={Boolean(errors[`${prefix}-completionMonth`]) || undefined}
                    onChange={(e) => updateEntry(index, { completionMonth: e.target.value })}
                  >
                    <option value="">Select month</option>
                    {MONTHS.map((m) => (
                      <option key={m.value} value={m.value}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                  {errors[`${prefix}-completionMonth`] && (
                    <p className="field-error" role="alert">
                      {errors[`${prefix}-completionMonth`]}
                    </p>
                  )}
                </div>

                <div className="field">
                  <label htmlFor={`${prefix}-completionYear`}>
                    Completion year <span className="required-star" aria-hidden="true">*</span>
                  </label>
                  <input
                    id={`${prefix}-completionYear`}
                    type="text"
                    inputMode="numeric"
                    maxLength={4}
                    value={proj.completionYear}
                    aria-required="true"
                    aria-invalid={Boolean(errors[`${prefix}-completionYear`]) || undefined}
                    placeholder="e.g., 2026"
                    onChange={(e) => updateEntry(index, { completionYear: e.target.value })}
                  />
                  {errors[`${prefix}-completionYear`] && (
                    <p className="field-error" role="alert">
                      {errors[`${prefix}-completionYear`]}
                    </p>
                  )}
                </div>
              </div>
            )}

            <div className="field-grid two-col">
              <div className="field">
                <label htmlFor={`${prefix}-technologies`}>Technologies (optional)</label>
                <input
                  id={`${prefix}-technologies`}
                  type="text"
                  value={proj.technologies}
                  placeholder="e.g., Python, PyTorch, scikit-learn"
                  onChange={(e) => updateEntry(index, { technologies: e.target.value })}
                />
              </div>

              <div className="field">
                <label htmlFor={`${prefix}-url`}>Repository or demo URL (optional)</label>
                <input
                  id={`${prefix}-url`}
                  type="url"
                  value={proj.url}
                  aria-invalid={Boolean(errors[`${prefix}-url`]) || undefined}
                  placeholder="https://github.com/username/project"
                  onChange={(e) => updateEntry(index, { url: e.target.value })}
                />
                {errors[`${prefix}-url`] && (
                  <p className="field-error" role="alert">
                    {errors[`${prefix}-url`]}
                  </p>
                )}
              </div>
            </div>

            <BulletListEditor
              idPrefix={prefix}
              label="Contribution bullets"
              bullets={proj.bullets}
              minBullets={1}
              errorMessage={errors[`${prefix}-bullet-0`]}
              onChange={(bullets) => updateEntry(index, { bullets })}
            />

            <LinkListEditor
              title="Project Links"
              context="project"
              fieldPrefix={prefix}
              links={proj.links ?? []}
              onChange={(links) => updateEntry(index, { links })}
              linkLayout={proj.linkLayout ?? 'auto'}
              onChangeLayout={(linkLayout) => updateEntry(index, { linkLayout })}
              allowLinkedTitle
              addButtonLabel="+ Add Project Link"
              errors={errors}
            />
          </div>
        );
      })}

      <button
        id="projects-add"
        type="button"
        className="btn btn-secondary"
        onClick={() => onChange([...entries, createEmptyProject()])}
      >
        + Add Project
      </button>
    </section>
  );
}

interface PublicationsSectionProps {
  entries: PublicationEntry[];
  sectionLinks: CVLink[];
  errors: ErrorMap;
  onChange: (next: PublicationEntry[]) => void;
  onChangeSectionLinks: (next: CVLink[]) => void;
}

export function PublicationsSection({
  entries,
  sectionLinks,
  errors,
  onChange,
  onChangeSectionLinks,
}: PublicationsSectionProps) {
  const updateEntry = (index: number, patch: Partial<PublicationEntry>) => {
    const next = entries.map((item, i) => (i === index ? { ...item, ...patch } : item));
    onChange(next);
  };

  return (
    <section className="editor-section" aria-labelledby="section-publications-heading">
      <div className="section-header-row">
        <h2 id="section-publications-heading">Publications</h2>
        <span className="section-optional-tag">Optional</span>
      </div>
      <p className="field-hint">
        Add peer-reviewed papers, conference proceedings, or preprints. Uses a compact citation
        format with an optional short description. Leave empty to omit this section from exports.
      </p>

      <LinkListEditor
        title="Academic Profile Links (e.g., Google Scholar, ORCID)"
        context="publication-section"
        fieldPrefix="publications-seclink"
        links={sectionLinks}
        onChange={onChangeSectionLinks}
        compact
        addButtonLabel="+ Add Academic Profile"
        errors={errors}
      />

      {entries.map((pub, index) => {
        const prefix = `publication-${index}`;
        const isHidden = pub.visible === false;
        return (
          <div key={pub.id} className={`entry-card ${isHidden ? 'is-hidden-link' : ''}`}>
            <div className="entry-card-header">
              <h3>
                Publication #{index + 1} {isHidden && <span className="link-hidden-pill">Hidden</span>}
              </h3>
              <div className="row-action-buttons">
                <button
                  type="button"
                  className="btn btn-small btn-secondary"
                  aria-pressed={isHidden}
                  onClick={() => updateEntry(index, { visible: isHidden })}
                >
                  {isHidden ? 'Show' : 'Hide'}
                </button>
                <button
                  type="button"
                  className="btn btn-small btn-secondary"
                  disabled={index === 0}
                  onClick={() => onChange(moveItem(entries, index, -1))}
                >
                  Move Up
                </button>
                <button
                  type="button"
                  className="btn btn-small btn-secondary"
                  disabled={index === entries.length - 1}
                  onClick={() => onChange(moveItem(entries, index, 1))}
                >
                  Move Down
                </button>
                <button
                  type="button"
                  className="btn btn-small btn-ghost-danger"
                  onClick={() => onChange(entries.filter((_, i) => i !== index))}
                >
                  Remove
                </button>
              </div>
            </div>

            <div className="field">
              <label htmlFor={`${prefix}-title`}>Publication title *</label>
              <input
                id={`${prefix}-title`}
                type="text"
                value={pub.title}
                placeholder="e.g., Dynamic INT8 quantization for DistilBERT across batch sizes"
                onChange={(e) => updateEntry(index, { title: e.target.value })}
              />
            </div>

            <div className="field-grid three-col">
              <div className="field">
                <label htmlFor={`${prefix}-authors`}>Authors (preserve order)</label>
                <input
                  id={`${prefix}-authors`}
                  type="text"
                  value={pub.authors}
                  placeholder="e.g., B. Ramzy et al."
                  onChange={(e) => updateEntry(index, { authors: e.target.value })}
                />
              </div>
              <div className="field">
                <label htmlFor={`${prefix}-venue`}>Venue / Journal / Pages</label>
                <input
                  id={`${prefix}-venue`}
                  type="text"
                  value={pub.venue}
                  placeholder="e.g., ICAAD 2026, pp. 158–162"
                  onChange={(e) => updateEntry(index, { venue: e.target.value })}
                />
              </div>
              <div className="field">
                <label htmlFor={`${prefix}-date`}>Year / Date</label>
                <input
                  id={`${prefix}-date`}
                  type="text"
                  value={pub.date}
                  placeholder="e.g., 2026 or Sep 2026"
                  onChange={(e) => updateEntry(index, { date: e.target.value })}
                />
              </div>
            </div>

            <div className="field">
              <label htmlFor={`${prefix}-description`}>Short description / key finding (optional)</label>
              <textarea
                id={`${prefix}-description`}
                rows={2}
                value={pub.description}
                placeholder="e.g., On a 96-core CPU, INT8 delivered 5.04× the throughput of FP32 at batch size 1."
                onChange={(e) => updateEntry(index, { description: e.target.value })}
              />
            </div>

            <LinkListEditor
              title="Publication Links"
              context="publication"
              fieldPrefix={prefix}
              links={pub.links ?? []}
              onChange={(links) => updateEntry(index, { links })}
              linkLayout={pub.linkLayout ?? 'auto'}
              onChangeLayout={(linkLayout) => updateEntry(index, { linkLayout })}
              allowLinkedTitle
              compact
              addButtonLabel="+ Add Publication Link"
              errors={errors}
            />
          </div>
        );
      })}

      <button
        id="publications-add"
        type="button"
        className="btn btn-secondary"
        onClick={() => onChange([...entries, createEmptyPublication()])}
      >
        + Add Publication
      </button>
    </section>
  );
}

interface CertificatesSectionProps {
  noCertificatesYet: boolean;
  entries: CertificateEntry[];
  errors: ErrorMap;
  onToggleNone: (none: boolean) => void;
  onChange: (next: CertificateEntry[]) => void;
}

export function CertificatesSection({
  noCertificatesYet,
  entries,
  errors,
  onToggleNone,
  onChange,
}: CertificatesSectionProps) {
  const updateEntry = (index: number, patch: Partial<CertificateEntry>) => {
    const next = entries.map((item, i) => (i === index ? { ...item, ...patch } : item));
    onChange(next);
  };

  return (
    <section className="editor-section" aria-labelledby="section-heading-certificates">
      <div className="section-header-row">
        <h2 id="section-heading-certificates">6. Certificates and Awards</h2>
        <span className="section-required-tag">Add entry or choose “None yet”</span>
      </div>
      <p className="field-hint">
        Spell out the distinction clearly—for example, “Second place, university data science
        hackathon” is more informative than “Hackathon participant” if you placed. Describe
        substantive technical work under Projects or Extracurricular Activities without duplicating
        the same claim.
      </p>

      <div className="checkbox-field review-checkbox">
        <input
          id="certificates-none"
          type="checkbox"
          checked={noCertificatesYet}
          onChange={(e) => onToggleNone(e.target.checked)}
        />
        <label htmlFor="certificates-none">
          I don’t have certificates or awards to add yet
        </label>
      </div>

      {errors['certificates-none'] && (
        <p className="field-error" role="alert">
          {errors['certificates-none']}
        </p>
      )}

      {!noCertificatesYet && (
        <>
          {entries.map((cert, index) => {
            const prefix = `certificate-${index}`;
            return (
              <div key={cert.id} className="entry-card">
                <div className="entry-card-header">
                  <h3>Certificate / Award #{index + 1}</h3>
                  <div className="row-action-buttons">
                    <button
                      type="button"
                      className="btn btn-small btn-secondary"
                      disabled={index === 0}
                      onClick={() => onChange(moveItem(entries, index, -1))}
                    >
                      Move Up
                    </button>
                    <button
                      type="button"
                      className="btn btn-small btn-secondary"
                      disabled={index === entries.length - 1}
                      onClick={() => onChange(moveItem(entries, index, 1))}
                    >
                      Move Down
                    </button>
                    <button
                      type="button"
                      className="btn btn-small btn-ghost-danger"
                      onClick={() => onChange(entries.filter((_, i) => i !== index))}
                    >
                      Remove
                    </button>
                  </div>
                </div>

                <div className="field-grid two-col">
                  <div className="field">
                    <label htmlFor={`${prefix}-category`}>
                      Category <span className="required-star" aria-hidden="true">*</span>
                    </label>
                    <select
                      id={`${prefix}-category`}
                      value={cert.category}
                      aria-required="true"
                      aria-invalid={Boolean(errors[`${prefix}-category`]) || undefined}
                      onChange={(e) =>
                        updateEntry(index, { category: e.target.value as CertificateCategory })
                      }
                    >
                      <option value="">Select category</option>
                      {CERTIFICATE_CATEGORIES.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                    {errors[`${prefix}-category`] && (
                      <p className="field-error" role="alert">
                        {errors[`${prefix}-category`]}
                      </p>
                    )}
                  </div>

                  <div className="field">
                    <label htmlFor={`${prefix}-name`}>
                      Name <span className="required-star" aria-hidden="true">*</span>
                    </label>
                    <input
                      id={`${prefix}-name`}
                      type="text"
                      value={cert.name}
                      aria-required="true"
                      aria-invalid={Boolean(errors[`${prefix}-name`]) || undefined}
                      placeholder="e.g., Full merit tuition scholarship"
                      onChange={(e) => updateEntry(index, { name: e.target.value })}
                    />
                    {errors[`${prefix}-name`] && (
                      <p className="field-error" role="alert">
                        {errors[`${prefix}-name`]}
                      </p>
                    )}
                  </div>

                  <div className="field">
                    <label htmlFor={`${prefix}-organization`}>
                      Issuing or awarding organization{' '}
                      <span className="required-star" aria-hidden="true">*</span>
                    </label>
                    <input
                      id={`${prefix}-organization`}
                      type="text"
                      value={cert.organization}
                      aria-required="true"
                      aria-invalid={Boolean(errors[`${prefix}-organization`]) || undefined}
                      placeholder="e.g., Elsewedy University of Technology"
                      onChange={(e) => updateEntry(index, { organization: e.target.value })}
                    />
                    {errors[`${prefix}-organization`] && (
                      <p className="field-error" role="alert">
                        {errors[`${prefix}-organization`]}
                      </p>
                    )}
                  </div>

                  <div className="field">
                    <label htmlFor={`${prefix}-month`}>Month (optional)</label>
                    <select
                      id={`${prefix}-month`}
                      value={cert.month ?? ''}
                      onChange={(e) => updateEntry(index, { month: e.target.value })}
                    >
                      <option value="">Month (optional)</option>
                      {MONTHS.map((m) => (
                        <option key={m.value} value={m.value}>
                          {m.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="field">
                    <label htmlFor={`${prefix}-year`}>
                      Year <span className="required-star" aria-hidden="true">*</span>
                    </label>
                    <input
                      id={`${prefix}-year`}
                      type="text"
                      inputMode="numeric"
                      maxLength={4}
                      value={cert.year}
                      aria-required="true"
                      aria-invalid={Boolean(errors[`${prefix}-year`]) || undefined}
                      placeholder="e.g., 2025"
                      onChange={(e) => updateEntry(index, { year: e.target.value })}
                    />
                    {errors[`${prefix}-year`] && (
                      <p className="field-error" role="alert">
                        {errors[`${prefix}-year`]}
                      </p>
                    )}
                  </div>

                  <div className="field">
                    <label htmlFor={`${prefix}-competitiveScale`}>
                      Competitive scale / context (optional)
                    </label>
                    <input
                      id={`${prefix}-competitiveScale`}
                      type="text"
                      value={cert.competitiveScale ?? ''}
                      placeholder='e.g., "out of 50+ projects" or "2nd of 28 teams"'
                      onChange={(e) => updateEntry(index, { competitiveScale: e.target.value })}
                    />
                  </div>

                  <div className="field">
                    <label htmlFor={`${prefix}-detail`}>Short detail / evidence (optional)</label>
                    <input
                      id={`${prefix}-detail`}
                      type="text"
                      value={cert.detail}
                      placeholder="e.g., Award level, Dean's List semester, or training hours"
                      onChange={(e) => updateEntry(index, { detail: e.target.value })}
                    />
                  </div>

                  <div className="field">
                    <label htmlFor={`${prefix}-credentialUrl`}>Credential URL (optional)</label>
                    <input
                      id={`${prefix}-credentialUrl`}
                      type="url"
                      value={cert.credentialUrl}
                      aria-invalid={Boolean(errors[`${prefix}-credentialUrl`]) || undefined}
                      placeholder="https://credentials.example.com/verify/123"
                      onChange={(e) => updateEntry(index, { credentialUrl: e.target.value })}
                    />
                    {errors[`${prefix}-credentialUrl`] && (
                      <p className="field-error" role="alert">
                        {errors[`${prefix}-credentialUrl`]}
                      </p>
                    )}
                  </div>
                </div>

                <LinkListEditor
                  title="Verification & Award Links"
                  context="certificate"
                  fieldPrefix={prefix}
                  links={cert.links ?? []}
                  onChange={(links) => updateEntry(index, { links })}
                  linkLayout={cert.linkLayout ?? 'auto'}
                  onChangeLayout={(linkLayout) => updateEntry(index, { linkLayout })}
                  allowLinkedTitle
                  compact
                  addButtonLabel="+ Add Credential Link"
                  errors={errors}
                />
              </div>
            );
          })}

          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => onChange([...entries, createEmptyCertificate()])}
          >
            + Add Certificate or Award
          </button>
        </>
      )}
    </section>
  );
}

interface SkillsSectionProps {
  cvMode?: CVMode;
  skills: CVDraft['skills'];
  languages?: LanguageEntry[];
  onChangeLanguages?: (next: LanguageEntry[]) => void;
  evidenceOptions?: Array<{ id: string; label: string }>;
  errors: ErrorMap;
  onChange: (next: CVDraft['skills']) => void;
}

function SkillCategoryRow({
  category,
  index,
  total,
  onChangeName,
  onChangeItems,
  onMoveUp,
  onMoveDown,
  onRemove,
}: {
  category: NonNullable<CVDraft['skills']['categories']>[number];
  index: number;
  total: number;
  onChangeName: (name: string) => void;
  onChangeItems: (items: string[]) => void;
  onMoveUp: () => void;
  onMoveDown: () => void;
  onRemove: () => void;
}) {
  const joinedFromProps = category.items.join(', ');
  const [rawText, setRawText] = useState(joinedFromProps);
  const [lastSyncedJoined, setLastSyncedJoined] = useState(joinedFromProps);

  if (joinedFromProps !== lastSyncedJoined) {
    const parsedLocal = rawText
      .split(/[,;]+/)
      .map((s) => s.trim())
      .filter(Boolean)
      .join(', ');
    if (parsedLocal !== joinedFromProps) {
      setRawText(joinedFromProps);
    }
    setLastSyncedJoined(joinedFromProps);
  }

  return (
    <div className="entry-card">
      <div className="entry-card-header">
        <strong>Skill Category #{index + 1}</strong>
        <div className="row-action-buttons">
          <button
            type="button"
            className="btn btn-small btn-secondary"
            disabled={index === 0}
            aria-label={`Move skill category ${index + 1} up`}
            onClick={onMoveUp}
          >
            Move Up
          </button>
          <button
            type="button"
            className="btn btn-small btn-secondary"
            disabled={index === total - 1}
            aria-label={`Move skill category ${index + 1} down`}
            onClick={onMoveDown}
          >
            Move Down
          </button>
          <button
            type="button"
            className="btn btn-small btn-ghost-danger"
            aria-label={`Remove skill category ${index + 1}`}
            onClick={onRemove}
          >
            Remove
          </button>
        </div>
      </div>
      <div className="field-grid">
        <div className="field">
          <label htmlFor={`skills-category-${index}-name`}>Category name</label>
          <input
            id={`skills-category-${index}-name`}
            type="text"
            value={category.name}
            placeholder="e.g., Programming and data, Machine learning, Cloud and infrastructure"
            onChange={(e) => onChangeName(e.target.value)}
          />
        </div>
        <div className="field field-full">
          <label htmlFor={`skills-category-${index}-items`}>Skills (comma-separated)</label>
          <input
            id={`skills-category-${index}-items`}
            type="text"
            value={rawText}
            placeholder="e.g., Python, SQL, C++, JavaScript, pandas, NumPy, PostgreSQL"
            onChange={(e) => {
              const nextRaw = e.target.value;
              setRawText(nextRaw);
              const parsed = nextRaw
                .split(/[,;]+/)
                .map((s) => s.trim())
                .filter(Boolean);
              setLastSyncedJoined(parsed.join(', '));
              onChangeItems(parsed);
            }}
          />
        </div>
      </div>
    </div>
  );
}

export function SkillsSection({
  cvMode = 'cads',
  skills,
  languages = [],
  onChangeLanguages,
  evidenceOptions = [],
  errors,
  onChange,
}: SkillsSectionProps) {
  const [techInput, setTechInput] = useState('');
  const categories = skills.categories ?? [];
  const personalSkills = skills.personal ?? [];

  const addCategory = () => {
    const id = `skill-cat-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    onChange({
      ...skills,
      categories: [...categories, { id, name: '', items: [] }],
    });
  };

  const updateCategory = (
    idx: number,
    patch: Partial<NonNullable<CVDraft['skills']['categories']>[number]>,
  ) => {
    const next = categories.map((cat, i) => (i === idx ? { ...cat, ...patch } : cat));
    onChange({ ...skills, categories: next });
  };

  const addTechnicalSkill = (raw: string) => {
    const trimmed = raw.trim();
    if (!trimmed) return;
    const exists = skills.technical.some((s) => s.trim().toLowerCase() === trimmed.toLowerCase());
    if (!exists) {
      onChange({
        ...skills,
        technical: [...skills.technical, trimmed],
      });
    }
    setTechInput('');
  };

  return (
    <section className="editor-section" aria-labelledby="section-heading-skills">
      <div className="section-header-row">
        <h2 id="section-heading-skills">
          7. {cvMode === 'cads' ? 'Skills (Technical, Languages & Personal)' : 'Technical Skills'}
        </h2>
        <span className="section-required-tag">At least 1 technical skill required</span>
      </div>
      <p className="field-hint">
        Group technical skills into clear categories (for example: <em>Programming and data</em>,{' '}
        <em>CAD &amp; Mechanical</em>, <em>Electrical &amp; Embedded</em>, <em>Design tools</em>).
        Spell out unfamiliar abbreviations on first use.
      </p>

      <div className="skill-group">
        {categories.map((cat, idx) => (
          <SkillCategoryRow
            key={cat.id}
            category={cat}
            index={idx}
            total={categories.length}
            onChangeName={(name) => updateCategory(idx, { name })}
            onChangeItems={(items) => updateCategory(idx, { items })}
            onMoveUp={() =>
              onChange({ ...skills, categories: moveItem(categories, idx, -1) })
            }
            onMoveDown={() =>
              onChange({ ...skills, categories: moveItem(categories, idx, 1) })
            }
            onRemove={() =>
              onChange({
                ...skills,
                categories: categories.filter((_, i) => i !== idx),
              })
            }
          />
        ))}

        <div className="section-add-row">
          <button type="button" className="btn btn-secondary" onClick={addCategory}>
            + Add Skill Category
          </button>
        </div>
      </div>

      <div className="skill-group">
        <label htmlFor="skills-technical-input">
          {categories.length > 0
            ? 'Additional uncategorized skills (optional)'
            : 'Or add individual technical skills'}{' '}
          {categories.length === 0 && (
            <span className="required-star" aria-hidden="true">
              *
            </span>
          )}
        </label>
        <div className="skill-add-row">
          <input
            id="skills-technical-input"
            type="text"
            value={techInput}
            aria-required={categories.length === 0 ? 'true' : undefined}
            aria-invalid={Boolean(errors['skills-technical-input']) || undefined}
            placeholder="e.g., Python, PyTorch, SQL"
            onChange={(e) => setTechInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                addTechnicalSkill(techInput);
              }
            }}
          />
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => addTechnicalSkill(techInput)}
          >
            Add Skill
          </button>
        </div>
        {errors['skills-technical-input'] && (
          <p className="field-error" role="alert">
            {errors['skills-technical-input']}
          </p>
        )}

        {skills.technical.length > 0 && (
          <ul className="skill-item-list" aria-label="Technical skills list">
            {skills.technical.map((skill, idx) => (
              <li key={`${skill}-${idx}`} className="skill-item-row">
                <span className="skill-item-name">{skill}</span>
                <div className="row-action-buttons">
                  <button
                    type="button"
                    className="btn btn-small btn-secondary"
                    disabled={idx === 0}
                    aria-label={`Move ${skill} up`}
                    onClick={() =>
                      onChange({ ...skills, technical: moveItem(skills.technical, idx, -1) })
                    }
                  >
                    Move Up
                  </button>
                  <button
                    type="button"
                    className="btn btn-small btn-secondary"
                    disabled={idx === skills.technical.length - 1}
                    aria-label={`Move ${skill} down`}
                    onClick={() =>
                      onChange({ ...skills, technical: moveItem(skills.technical, idx, 1) })
                    }
                  >
                    Move Down
                  </button>
                  <button
                    type="button"
                    className="btn btn-small btn-ghost-danger"
                    aria-label={`Remove ${skill}`}
                    onClick={() =>
                      onChange({
                        ...skills,
                        technical: skills.technical.filter((_, i) => i !== idx),
                      })
                    }
                  >
                    Remove
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      {cvMode === 'cads' && onChangeLanguages && (
        <div className="skill-group languages-inline-group">
          <div className="bullet-editor-header">
            <span className="field-label">Languages (appears as the Languages line under Skills)</span>
            <span className="section-optional-tag">Optional</span>
          </div>
          <p className="field-hint">
            Add languages with a substantiated proficiency level (Native, Fluent, Advanced,
            Intermediate, Basic, or CEFR).
          </p>
          {languages.map((lang, index) => {
            const prefix = `language-${index}`;
            const updateLang = (patch: Partial<LanguageEntry>) => {
              onChangeLanguages(
                languages.map((item, i) => (i === index ? { ...item, ...patch } : item)),
              );
            };
            return (
              <div key={lang.id} className="entry-card">
                <div className="entry-card-header">
                  <h3>Language #{index + 1}</h3>
                  <div className="row-action-buttons">
                    <button
                      type="button"
                      className="btn btn-small btn-secondary"
                      disabled={index === 0}
                      onClick={() => onChangeLanguages(moveItem(languages, index, -1))}
                    >
                      Move Up
                    </button>
                    <button
                      type="button"
                      className="btn btn-small btn-secondary"
                      disabled={index === languages.length - 1}
                      onClick={() => onChangeLanguages(moveItem(languages, index, 1))}
                    >
                      Move Down
                    </button>
                    <button
                      type="button"
                      className="btn btn-small btn-ghost-danger"
                      onClick={() => onChangeLanguages(languages.filter((_, i) => i !== index))}
                    >
                      Remove
                    </button>
                  </div>
                </div>
                <div className="field-grid two-col">
                  <div className="field">
                    <label htmlFor={`${prefix}-language`}>
                      Language <span className="required-star" aria-hidden="true">*</span>
                    </label>
                    <input
                      id={`${prefix}-language`}
                      type="text"
                      value={lang.language}
                      placeholder="e.g., Arabic, English"
                      onChange={(e) => updateLang({ language: e.target.value })}
                    />
                    {errors[`${prefix}-language`] && (
                      <p className="field-error" role="alert">
                        {errors[`${prefix}-language`]}
                      </p>
                    )}
                  </div>
                  <div className="field">
                    <label htmlFor={`${prefix}-proficiency`}>
                      Proficiency <span className="required-star" aria-hidden="true">*</span>
                    </label>
                    <select
                      id={`${prefix}-proficiency`}
                      value={lang.proficiency}
                      onChange={(e) =>
                        updateLang({ proficiency: e.target.value as LanguageProficiency })
                      }
                    >
                      <option value="">Select proficiency</option>
                      {LANGUAGE_PROFICIENCIES.map((level) => (
                        <option key={level} value={level}>
                          {level}
                        </option>
                      ))}
                    </select>
                    {errors[`${prefix}-proficiency`] && (
                      <p className="field-error" role="alert">
                        {errors[`${prefix}-proficiency`]}
                      </p>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
          <button
            type="button"
            className="btn btn-small btn-secondary"
            onClick={() => onChangeLanguages([...languages, createEmptyLanguage()])}
          >
            + Add Language
          </button>
        </div>
      )}

      {cvMode === 'cads' && (
        <div className="skill-group personal-skills-group">
          <div className="bullet-editor-header">
            <span className="field-label">
              Personal skills (optional — up to {CADS_MAX_PERSONAL_SKILLS} in CADS mode)
            </span>
            <span
              className={`bullet-count-badge ${
                personalSkills.length <= CADS_MAX_PERSONAL_SKILLS ? 'is-valid' : 'is-warning'
              }`}
            >
              {personalSkills.length} / {CADS_MAX_PERSONAL_SKILLS} max
            </span>
          </div>
          <p className="field-hint">
            Examples: {CADS_PERSONAL_SKILL_SUGGESTIONS.join(', ')}. CADS recommends showing each
            personal skill with a real example elsewhere in your CV (no extra paragraph is added).
          </p>

          {personalSkills.map((ps, idx) => {
            const hasEvidence = Boolean(ps.evidenceSourceId || (ps.evidenceNote ?? '').trim());
            return (
              <div key={ps.id} className="entry-card">
                <div className="field-grid two-col">
                  <div className="field">
                    <label htmlFor={`skills-personal-${idx}-name`}>Personal skill #{idx + 1}</label>
                    <input
                      id={`skills-personal-${idx}-name`}
                      type="text"
                      value={ps.name}
                      placeholder="e.g., Leadership, Communication, Problem-solving"
                      onChange={(e) => {
                        const next = personalSkills.map((item, i) =>
                          i === idx ? { ...item, name: e.target.value } : item,
                        );
                        onChange({ ...skills, personal: next });
                      }}
                    />
                  </div>
                  <div className="field">
                    <label htmlFor={`skills-personal-${idx}-evidence`}>
                      Supporting evidence in your CV
                    </label>
                    <select
                      id={`skills-personal-${idx}-evidence`}
                      value={ps.evidenceSourceId ?? ''}
                      onChange={(e) => {
                        const next = personalSkills.map((item, i) =>
                          i === idx ? { ...item, evidenceSourceId: e.target.value } : item,
                        );
                        onChange({ ...skills, personal: next });
                      }}
                    >
                      <option value="">Select a project, role, or activity…</option>
                      {evidenceOptions.map((opt) => (
                        <option key={opt.id} value={opt.id}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                {ps.name.trim() && !hasEvidence && (
                  <p className="field-warning" role="note">
                    Link a project, experience, or activity that demonstrates “{ps.name.trim()}” so
                    this skill is backed by evidence.
                  </p>
                )}
                <button
                  type="button"
                  className="btn btn-small btn-ghost-danger"
                  onClick={() =>
                    onChange({
                      ...skills,
                      personal: personalSkills.filter((_, i) => i !== idx),
                    })
                  }
                >
                  Remove Personal Skill
                </button>
              </div>
            );
          })}

          <button
            id="skills-personal-add"
            type="button"
            className="btn btn-small btn-secondary"
            disabled={personalSkills.length >= CADS_MAX_PERSONAL_SKILLS}
            onClick={() =>
              onChange({
                ...skills,
                personal: [...personalSkills, createEmptyPersonalSkill()],
              })
            }
          >
            + Add Personal Skill
          </button>
        </div>
      )}
    </section>
  );
}

interface LanguagesSectionProps {
  entries: LanguageEntry[];
  errors: ErrorMap;
  onChange: (next: LanguageEntry[]) => void;
}

export function LanguagesSection({ entries, errors, onChange }: LanguagesSectionProps) {
  const updateEntry = (index: number, patch: Partial<LanguageEntry>) => {
    const next = entries.map((item, i) => (i === index ? { ...item, ...patch } : item));
    onChange(next);
  };

  return (
    <section className="editor-section" aria-labelledby="section-heading-languages">
      <div className="section-header-row">
        <h2 id="section-heading-languages">9. Languages</h2>
        <span className="section-optional-tag">Optional</span>
      </div>
      <p className="field-hint">
        Add languages with a level you can substantiate (Native, Fluent, Intermediate, Basic, or
        CEFR). Leave empty to omit this section from exports.
      </p>

      {entries.map((lang, index) => {
        const prefix = `language-${index}`;
        return (
          <div key={lang.id} className="entry-card compact-card">
            <div className="entry-card-header">
              <h3>Language #{index + 1}</h3>
              <div className="row-action-buttons">
                <button
                  type="button"
                  className="btn btn-small btn-secondary"
                  disabled={index === 0}
                  onClick={() => onChange(moveItem(entries, index, -1))}
                >
                  Move Up
                </button>
                <button
                  type="button"
                  className="btn btn-small btn-secondary"
                  disabled={index === entries.length - 1}
                  onClick={() => onChange(moveItem(entries, index, 1))}
                >
                  Move Down
                </button>
                <button
                  type="button"
                  className="btn btn-small btn-ghost-danger"
                  onClick={() => onChange(entries.filter((_, i) => i !== index))}
                >
                  Remove
                </button>
              </div>
            </div>

            <div className="field-grid two-col">
              <div className="field">
                <label htmlFor={`${prefix}-language`}>
                  Language <span className="required-star" aria-hidden="true">*</span>
                </label>
                <input
                  id={`${prefix}-language`}
                  type="text"
                  value={lang.language}
                  aria-required="true"
                  aria-invalid={Boolean(errors[`${prefix}-language`]) || undefined}
                  placeholder="e.g., Arabic, English"
                  onChange={(e) => updateEntry(index, { language: e.target.value })}
                />
                {errors[`${prefix}-language`] && (
                  <p className="field-error" role="alert">
                    {errors[`${prefix}-language`]}
                  </p>
                )}
              </div>

              <div className="field">
                <label htmlFor={`${prefix}-proficiency`}>
                  Proficiency <span className="required-star" aria-hidden="true">*</span>
                </label>
                <select
                  id={`${prefix}-proficiency`}
                  value={lang.proficiency}
                  aria-required="true"
                  aria-invalid={Boolean(errors[`${prefix}-proficiency`]) || undefined}
                  onChange={(e) =>
                    updateEntry(index, {
                      proficiency: e.target.value as LanguageProficiency,
                    })
                  }
                >
                  <option value="">Select proficiency</option>
                  {LANGUAGE_PROFICIENCIES.map((level) => (
                    <option key={level} value={level}>
                      {level}
                    </option>
                  ))}
                </select>
                {errors[`${prefix}-proficiency`] && (
                  <p className="field-error" role="alert">
                    {errors[`${prefix}-proficiency`]}
                  </p>
                )}
              </div>
            </div>
          </div>
        );
      })}

      <button
        type="button"
        className="btn btn-secondary"
        onClick={() => onChange([...entries, createEmptyLanguage()])}
      >
        + Add Language
      </button>
    </section>
  );
}

interface ExtracurricularSectionProps {
  entries: ExtracurricularEntry[];
  errors: ErrorMap;
  onChange: (next: ExtracurricularEntry[]) => void;
}

export function ExtracurricularSection({
  entries,
  errors,
  onChange,
}: ExtracurricularSectionProps) {
  const updateEntry = (index: number, patch: Partial<ExtracurricularEntry>) => {
    const next = entries.map((item, i) => (i === index ? { ...item, ...patch } : item));
    onChange(next);
  };

  return (
    <section className="editor-section" aria-labelledby="section-heading-extracurriculars">
      <div className="section-header-row">
        <h2 id="section-heading-extracurriculars">Extracurricular Activities</h2>
        <span className="section-optional-tag">Optional · Appears under Education in CADS mode</span>
      </div>
      <p className="field-hint">
        Include student clubs, leadership, volunteering, mentoring, or competitions where you can
        describe an actual responsibility or outcome rather than membership alone. Leave empty to
        omit this section from exports.
      </p>

      <BulletWritingGuide contextLabel="Extracurricular Activities" />

      {entries.map((extra, index) => {
        const prefix = `extracurricular-${index}`;
        const limits = BULLET_LIMITS[extra.priority];
        return (
          <div key={extra.id} className="entry-card">
            <div className="entry-card-header">
              <h3>Activity #{index + 1}</h3>
              <div className="row-action-buttons">
                <button
                  type="button"
                  className="btn btn-small btn-secondary"
                  disabled={index === 0}
                  onClick={() => onChange(moveItem(entries, index, -1))}
                >
                  Move Up
                </button>
                <button
                  type="button"
                  className="btn btn-small btn-secondary"
                  disabled={index === entries.length - 1}
                  onClick={() => onChange(moveItem(entries, index, 1))}
                >
                  Move Down
                </button>
                <button
                  type="button"
                  className="btn btn-small btn-ghost-danger"
                  onClick={() => onChange(entries.filter((_, i) => i !== index))}
                >
                  Remove
                </button>
              </div>
            </div>

            <div className="field-grid two-col">
              <div className="field">
                <label htmlFor={`${prefix}-role`}>
                  Role or activity name <span className="required-star" aria-hidden="true">*</span>
                </label>
                <input
                  id={`${prefix}-role`}
                  type="text"
                  value={extra.role}
                  aria-required="true"
                  aria-invalid={Boolean(errors[`${prefix}-role`]) || undefined}
                  placeholder="e.g., Peer Mentor"
                  onChange={(e) => updateEntry(index, { role: e.target.value })}
                />
                {errors[`${prefix}-role`] && (
                  <p className="field-error" role="alert">
                    {errors[`${prefix}-role`]}
                  </p>
                )}
              </div>

              <div className="field">
                <label htmlFor={`${prefix}-organization`}>
                  Organization or program{' '}
                  <span className="required-star" aria-hidden="true">*</span>
                </label>
                <input
                  id={`${prefix}-organization`}
                  type="text"
                  value={extra.organization}
                  aria-required="true"
                  aria-invalid={Boolean(errors[`${prefix}-organization`]) || undefined}
                  placeholder="e.g., University AI Club"
                  onChange={(e) => updateEntry(index, { organization: e.target.value })}
                />
                {errors[`${prefix}-organization`] && (
                  <p className="field-error" role="alert">
                    {errors[`${prefix}-organization`]}
                  </p>
                )}
              </div>

              <div className="field">
                <label htmlFor={`${prefix}-priority`}>
                  Entry priority (editor only){' '}
                  <span className="required-star" aria-hidden="true">*</span>
                </label>
                <select
                  id={`${prefix}-priority`}
                  value={extra.priority}
                  onChange={(e) =>
                    updateEntry(index, { priority: e.target.value as EntryPriority })
                  }
                >
                  <option value="key">Key activity (3–5 bullets)</option>
                  <option value="supporting">Supporting activity (1–2 bullets)</option>
                </select>
              </div>

              <div className="field">
                <label htmlFor={`${prefix}-startMonth`}>
                  Start month <span className="required-star" aria-hidden="true">*</span>
                </label>
                <select
                  id={`${prefix}-startMonth`}
                  value={extra.startMonth}
                  aria-required="true"
                  aria-invalid={Boolean(errors[`${prefix}-startMonth`]) || undefined}
                  onChange={(e) => updateEntry(index, { startMonth: e.target.value })}
                >
                  <option value="">Select month</option>
                  {MONTHS.map((m) => (
                    <option key={m.value} value={m.value}>
                      {m.label}
                    </option>
                  ))}
                </select>
                {errors[`${prefix}-startMonth`] && (
                  <p className="field-error" role="alert">
                    {errors[`${prefix}-startMonth`]}
                  </p>
                )}
              </div>

              <div className="field">
                <label htmlFor={`${prefix}-startYear`}>
                  Start year <span className="required-star" aria-hidden="true">*</span>
                </label>
                <input
                  id={`${prefix}-startYear`}
                  type="text"
                  inputMode="numeric"
                  maxLength={4}
                  value={extra.startYear}
                  aria-required="true"
                  aria-invalid={Boolean(errors[`${prefix}-startYear`]) || undefined}
                  placeholder="e.g., 2025"
                  onChange={(e) => updateEntry(index, { startYear: e.target.value })}
                />
                {errors[`${prefix}-startYear`] && (
                  <p className="field-error" role="alert">
                    {errors[`${prefix}-startYear`]}
                  </p>
                )}
              </div>
            </div>

            <div className="checkbox-field">
              <input
                id={`${prefix}-isPresent`}
                type="checkbox"
                checked={extra.isPresent}
                onChange={(e) => updateEntry(index, { isPresent: e.target.checked })}
              />
              <label htmlFor={`${prefix}-isPresent`}>Present (currently active)</label>
            </div>

            {!extra.isPresent && (
              <div className="field-grid two-col">
                <div className="field">
                  <label htmlFor={`${prefix}-endMonth`}>
                    End month <span className="required-star" aria-hidden="true">*</span>
                  </label>
                  <select
                    id={`${prefix}-endMonth`}
                    value={extra.endMonth}
                    aria-required="true"
                    aria-invalid={Boolean(errors[`${prefix}-endMonth`]) || undefined}
                    onChange={(e) => updateEntry(index, { endMonth: e.target.value })}
                  >
                    <option value="">Select month</option>
                    {MONTHS.map((m) => (
                      <option key={m.value} value={m.value}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                  {errors[`${prefix}-endMonth`] && (
                    <p className="field-error" role="alert">
                      {errors[`${prefix}-endMonth`]}
                    </p>
                  )}
                </div>

                <div className="field">
                  <label htmlFor={`${prefix}-endYear`}>
                    End year <span className="required-star" aria-hidden="true">*</span>
                  </label>
                  <input
                    id={`${prefix}-endYear`}
                    type="text"
                    inputMode="numeric"
                    maxLength={4}
                    value={extra.endYear}
                    aria-required="true"
                    aria-invalid={Boolean(errors[`${prefix}-endYear`]) || undefined}
                    placeholder="e.g., 2025"
                    onChange={(e) => updateEntry(index, { endYear: e.target.value })}
                  />
                  {errors[`${prefix}-endYear`] && (
                    <p className="field-error" role="alert">
                      {errors[`${prefix}-endYear`]}
                    </p>
                  )}
                </div>
              </div>
            )}

            <BulletListEditor
              idPrefix={prefix}
              label="Contribution bullets"
              bullets={extra.bullets}
              minBullets={limits.min}
              maxBullets={limits.max}
              errorMessage={errors[`${prefix}-bullet-0`]}
              onChange={(bullets) => updateEntry(index, { bullets })}
            />

            <LinkListEditor
              title="Activity Links"
              context="extracurricular"
              fieldPrefix={prefix}
              links={extra.links ?? []}
              onChange={(links) => updateEntry(index, { links })}
              linkLayout={extra.linkLayout ?? 'auto'}
              onChangeLayout={(linkLayout) => updateEntry(index, { linkLayout })}
              allowLinkedTitle
              compact
              addButtonLabel="+ Add Activity Link"
              errors={errors}
            />
          </div>
        );
      })}

      <button
        type="button"
        className="btn btn-secondary"
        onClick={() => onChange([...entries, createEmptyExtracurricular()])}
      >
        + Add Extracurricular Activity
      </button>
    </section>
  );
}

interface CustomSectionEditorProps {
  section: CustomSection;
  positionIndex: number;
  totalSections: number;
  errors: ErrorMap;
  onChange: (next: CustomSection) => void;
  onMoveUp: () => void;
  onMoveDown: () => void;
  onRemove: () => void;
}

export function CustomSectionEditor({
  section,
  positionIndex,
  totalSections,
  errors,
  onChange,
  onMoveUp,
  onMoveDown,
  onRemove,
}: CustomSectionEditorProps) {
  const prefix = `custom-${section.id}`;

  const updateEntry = (index: number, patch: Partial<CustomSectionEntry>) => {
    const next = section.entries.map((item, i) => (i === index ? { ...item, ...patch } : item));
    onChange({ ...section, entries: next });
  };

  return (
    <section
      className="editor-section custom-editor-section"
      aria-labelledby={`section-heading-${section.id}`}
    >
      <div className="section-header-row">
        <h2 id={`section-heading-${section.id}`}>
          {section.title.trim() || 'Custom Section'}
        </h2>
        <div className="row-action-buttons">
          <span className="section-optional-tag">
            Position {positionIndex + 1} of {totalSections}
          </span>
          <button
            type="button"
            className="btn btn-small btn-secondary"
            disabled={positionIndex === 0}
            aria-label={`Move ${section.title.trim() || 'custom'} section up`}
            title="Move section up in CV"
            onClick={onMoveUp}
          >
            ↑
          </button>
          <button
            type="button"
            className="btn btn-small btn-secondary"
            disabled={positionIndex === totalSections - 1}
            aria-label={`Move ${section.title.trim() || 'custom'} section down`}
            title="Move section down in CV"
            onClick={onMoveDown}
          >
            ↓
          </button>
          <button
            type="button"
            className="btn btn-small btn-ghost-danger"
            onClick={onRemove}
          >
            Remove Section
          </button>
        </div>
      </div>

      <p className="field-hint">
        Use the <strong>↑</strong> and <strong>↓</strong> arrows above to place this section
        anywhere in your CV (e.g., Publications, Research, Volunteering, Open Source, or Honors).
      </p>

      <LinkListEditor
        title="Section-Level Links (e.g., Google Scholar, ORCID)"
        context="publication-section"
        fieldPrefix={`${prefix}-seclink`}
        links={section.sectionLinks ?? []}
        onChange={(sectionLinks) => onChange({ ...section, sectionLinks })}
        compact
        addButtonLabel="+ Add Section Profile Link"
        errors={errors}
      />

      <div className="field">
        <label htmlFor={`${prefix}-title`}>
          Section title <span className="required-star" aria-hidden="true">*</span>
        </label>
        <input
          id={`${prefix}-title`}
          type="text"
          value={section.title}
          aria-required="true"
          aria-invalid={Boolean(errors[`${prefix}-title`]) || undefined}
          placeholder="e.g., Publications, Research, Open Source, Volunteering"
          onChange={(e) => onChange({ ...section, title: e.target.value })}
        />
        {errors[`${prefix}-title`] && (
          <p className="field-error" role="alert">
            {errors[`${prefix}-title`]}
          </p>
        )}
      </div>

      {section.entries.map((entry, index) => {
        const entryPrefix = `${prefix}-entry-${index}`;
        return (
          <div key={entry.id} className="entry-card">
            <div className="entry-card-header">
              <h3>Entry #{index + 1}</h3>
              <div className="row-action-buttons">
                <button
                  type="button"
                  className="btn btn-small btn-secondary"
                  disabled={index === 0}
                  onClick={() =>
                    onChange({ ...section, entries: moveItem(section.entries, index, -1) })
                  }
                >
                  Move Up
                </button>
                <button
                  type="button"
                  className="btn btn-small btn-secondary"
                  disabled={index === section.entries.length - 1}
                  onClick={() =>
                    onChange({ ...section, entries: moveItem(section.entries, index, 1) })
                  }
                >
                  Move Down
                </button>
                {section.entries.length > 1 && (
                  <button
                    type="button"
                    className="btn btn-small btn-ghost-danger"
                    onClick={() =>
                      onChange({
                        ...section,
                        entries: section.entries.filter((_, i) => i !== index),
                      })
                    }
                  >
                    Remove
                  </button>
                )}
              </div>
            </div>

            <div className="field-grid three-col">
              <div className="field">
                <label htmlFor={`${entryPrefix}-heading`}>Heading / Title</label>
                <input
                  id={`${entryPrefix}-heading`}
                  type="text"
                  value={entry.heading}
                  placeholder="e.g., Paper title, Role, or Topic"
                  onChange={(e) => updateEntry(index, { heading: e.target.value })}
                />
              </div>
              <div className="field">
                <label htmlFor={`${entryPrefix}-subheading`}>Organization / Venue (optional)</label>
                <input
                  id={`${entryPrefix}-subheading`}
                  type="text"
                  value={entry.subheading}
                  placeholder="e.g., ACL Workshop, GitHub, Organization"
                  onChange={(e) => updateEntry(index, { subheading: e.target.value })}
                />
              </div>
              <div className="field">
                <label htmlFor={`${entryPrefix}-date`}>Date / Year (optional)</label>
                <input
                  id={`${entryPrefix}-date`}
                  type="text"
                  value={entry.date}
                  placeholder="e.g., 2026 or Mar 2026"
                  onChange={(e) => updateEntry(index, { date: e.target.value })}
                />
              </div>
            </div>
            {index === 0 && errors[`${entryPrefix}-heading`] && (
              <p className="field-error" role="alert">
                {errors[`${entryPrefix}-heading`]}
              </p>
            )}

            <BulletListEditor
              idPrefix={entryPrefix}
              label="Details / bullets"
              bullets={entry.bullets}
              minBullets={0}
              maxBullets={6}
              onChange={(bullets) => updateEntry(index, { bullets })}
            />

            <LinkListEditor
              title={
                /publication|paper|research/i.test(section.title)
                  ? 'Publication Links'
                  : 'Entry Links'
              }
              context={/publication|paper|research/i.test(section.title) ? 'publication' : 'custom'}
              fieldPrefix={entryPrefix}
              links={entry.links ?? []}
              onChange={(links) => updateEntry(index, { links })}
              linkLayout={entry.linkLayout ?? 'auto'}
              onChangeLayout={(linkLayout) => updateEntry(index, { linkLayout })}
              allowLinkedTitle
              compact
              addButtonLabel="+ Add Entry Link"
              errors={errors}
            />
          </div>
        );
      })}

      <button
        type="button"
        className="btn btn-secondary"
        onClick={() =>
          onChange({
            ...section,
            entries: [...section.entries, createEmptyCustomSectionEntry()],
          })
        }
      >
        + Add Entry
      </button>
    </section>
  );
}
