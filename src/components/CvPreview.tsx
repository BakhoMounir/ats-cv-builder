import { MAX_CV_PAGES } from '../exporters/pdf';
import type { ShortenSuggestion } from '../model/shortenAdvice';
import type { NormalizedCV } from '../model/types';
import { ShortenPanel } from './ShortenPanel';

interface CvPreviewProps {
  cv: NormalizedCV;
  pdfPageCount: number | null;
  isCheckingPageCount: boolean;
  pdfPageError: string | null;
  shortenSuggestions: ShortenSuggestion[];
  isDraftValid: boolean;
  remainingRequiredCount: number;
  isCvReadyForFeedback: boolean;
  isExample: boolean;
  isCvUnlocked: boolean;
  onRequestFeedback: () => void;
  onJumpToField: (fieldId: string) => void;
}

export function CvPreview({
  cv,
  pdfPageCount,
  isCheckingPageCount,
  pdfPageError,
  shortenSuggestions,
  isDraftValid,
  remainingRequiredCount,
  isCvReadyForFeedback,
  isExample,
  isCvUnlocked,
  onRequestFeedback,
  onJumpToField,
}: CvPreviewProps) {
  const hasAnyContent =
    Boolean(cv.contact.fullName) ||
    Boolean(cv.contact.targetRole) ||
    Boolean(cv.objective) ||
    cv.education.length > 0 ||
    cv.experience.length > 0 ||
    cv.projects.length > 0 ||
    cv.certificates.length > 0 ||
    cv.skills.categories.length > 0 ||
    cv.skills.technical.length > 0 ||
    cv.languages.length > 0 ||
    cv.extracurriculars.length > 0 ||
    cv.customSections.length > 0;

  const contactDetails = [
    cv.contact.location,
    cv.contact.email,
    cv.contact.phone,
  ].filter(Boolean);

  const jumpProps = (fieldId: string, label: string) => ({
    className: 'cv-jump-target',
    role: 'button' as const,
    tabIndex: 0,
    title: `Click to edit ${label}`,
    onClick: (e: React.MouseEvent) => {
      e.preventDefault();
      e.stopPropagation();
      onJumpToField(fieldId);
    },
    onKeyDown: (e: React.KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        e.stopPropagation();
        onJumpToField(fieldId);
      }
    },
  });

  let otherLinkCounter = 0;
  const resolveContactLinkFieldId = (label: string): string => {
    if (label === 'LinkedIn') return 'contact-linkedinUrl';
    if (label === 'GitHub') return 'contact-githubUrl';
    if (label === 'Portfolio') return 'contact-portfolioUrl';
    const fieldId = `contact-otherLink-${otherLinkCounter}-url`;
    otherLinkCounter += 1;
    return fieldId;
  };

  return (
    <div className="preview-pane-inner">
      <div className="preview-meta-bar" aria-live="polite">
        <div className="preview-meta-left">
          <span className="preview-meta-title">Live ATS Preview (A4) · Click any part to edit</span>
          {isExample && (
            <span className="example-pill">Example draft (demo contact &amp; sample dates)</span>
          )}
        </div>
        <div className="preview-meta-right">
          {isCheckingPageCount ? (
            <span className="page-count-badge">Checking page count…</span>
          ) : pdfPageError ? (
            <span className="page-count-badge is-error">{pdfPageError}</span>
          ) : pdfPageCount !== null ? (
            pdfPageCount === 1 ? (
              <span className="page-count-badge is-valid">
                1 page · {isDraftValid ? 'Ready to export' : 'Recommended length'}
              </span>
            ) : pdfPageCount === MAX_CV_PAGES ? (
              <span className="page-count-badge is-valid">
                2 pages · Within the limit.{isDraftValid ? ' Ready to export.' : ''}
              </span>
            ) : (
              <span className="page-count-badge is-error">
                Your CV is {pdfPageCount} pages. Shorten it to 2 pages or fewer to export.
              </span>
            )
          ) : (
            <span className="page-count-badge">
              Recommended: 1 page (2-page maximum for export)
            </span>
          )}
        </div>
      </div>

      {!isCheckingPageCount && pdfPageCount !== null && pdfPageCount > MAX_CV_PAGES && (
        <ShortenPanel
          pageCount={pdfPageCount}
          suggestions={shortenSuggestions}
          onJumpToField={onJumpToField}
        />
      )}

      <article className="cv-sheet" aria-label="CV live preview">
        {!isCvUnlocked ? (
          <div className="cv-sheet-locked">
            {isExample ? (
              <>
                <h2>Enter your own CV details first</h2>
                <p>
                  You currently have a demo example loaded. Replace the example name and email with
                  your real details—once your own CV is complete, quick feedback will unlock your
                  preview and downloads.
                </p>
                <button type="button" className="btn btn-primary" onClick={onRequestFeedback}>
                  Edit My Contact Details
                </button>
              </>
            ) : remainingRequiredCount > 0 ? (
              <>
                <h2>Complete your CV to unlock preview &amp; export</h2>
                <p>
                  Fill in the remaining <strong>{remainingRequiredCount}</strong> required{' '}
                  {remainingRequiredCount === 1 ? 'item' : 'items'} in the editor. Once your CV is
                  done, you’ll share 10-second anonymous feedback to view and download it.
                </p>
                <button type="button" className="btn btn-primary" onClick={onRequestFeedback}>
                  Go to Next Required Field
                </button>
              </>
            ) : pdfPageCount !== null && pdfPageCount > MAX_CV_PAGES ? (
              <>
                <h2>Shorten your CV to 2 pages first</h2>
                <p>
                  Your CV is currently {pdfPageCount} pages. Use the suggestions above to bring it
                  within 2 pages, then share quick feedback to view and download it.
                </p>
                <button type="button" className="btn btn-primary" onClick={onRequestFeedback}>
                  Review What to Shorten
                </button>
              </>
            ) : (
              <>
                <h2>Your CV is ready! Share quick feedback to view &amp; export</h2>
                <p>
                  All required sections are complete. Take 10 seconds to share quick anonymous
                  feedback—your live CV preview and PDF, Word, and plain-text downloads unlock
                  immediately.
                </p>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={!isCvReadyForFeedback}
                  onClick={onRequestFeedback}
                >
                  Give Feedback to View CV
                </button>
              </>
            )}
          </div>
        ) : !hasAnyContent ? (
          <div className="cv-sheet-empty">
            <p>Start filling out the form or click “Load Example” to preview your CV here.</p>
          </div>
        ) : (
          <>
            <header className="cv-header">
              {cv.contact.fullName && (
                <h1 className="cv-name">
                  <span {...jumpProps('contact-fullName', 'Full name')}>
                    {cv.contact.fullName}
                  </span>
                </h1>
              )}
              {cv.contact.targetRole && (
                <p className="cv-role">
                  <span {...jumpProps('contact-targetRole', 'Target job title')}>
                    {cv.contact.targetRole}
                  </span>
                </p>
              )}
              {contactDetails.length > 0 && (
                <p className="cv-contact-line">
                  {cv.contact.location && (
                    <span {...jumpProps('contact-city', 'Location')}>{cv.contact.location}</span>
                  )}
                  {cv.contact.location && (cv.contact.email || cv.contact.phone) && ' | '}
                  {cv.contact.email && (
                    <span {...jumpProps('contact-email', 'Email')}>{cv.contact.email}</span>
                  )}
                  {cv.contact.email && cv.contact.phone && ' | '}
                  {cv.contact.phone && (
                    <span {...jumpProps('contact-phone', 'Phone')}>{cv.contact.phone}</span>
                  )}
                </p>
              )}
              {cv.contact.links.length > 0 && (
                <p className="cv-contact-line cv-links-line">
                  {cv.contact.links.map((link, idx) => {
                    const targetFieldId = resolveContactLinkFieldId(link.label);
                    return (
                      <span key={`${link.label}-${idx}`}>
                        {idx > 0 && ' | '}
                        <span {...jumpProps(targetFieldId, link.label)}>
                          <span>{link.label}: </span>
                          <a href={link.url} tabIndex={-1}>
                            {link.text}
                          </a>
                        </span>
                      </span>
                    );
                  })}
                </p>
              )}
            </header>

            {cv.sectionOrder.map((sectionKey) => {
              if (sectionKey === 'objective') {
                return cv.objective ? (
                  <section key="objective" className="cv-section">
                    <h2 className="cv-section-heading">Career Objective</h2>
                    <p className="cv-body-text">
                      <span {...jumpProps('objective-text', 'Career Objective')}>{cv.objective}</span>
                    </p>
                  </section>
                ) : null;
              }

              if (sectionKey === 'education') {
                return cv.education.length > 0 ? (
                  <section key="education" className="cv-section">
                    <h2 className="cv-section-heading">Education</h2>
                    {cv.education.map((edu, idx) => (
                      <div key={edu.id} className="cv-entry">
                        <div
                          {...jumpProps(`education-${idx}-degreeName`, `Education #${idx + 1}`)}
                          className="cv-entry-header cv-jump-target"
                        >
                          <span className="cv-entry-left">
                            <strong>{edu.degreeName}</strong>
                            {edu.degreeName && edu.universityName ? ' — ' : ''}
                            <span>{edu.universityName}</span>
                          </span>
                          {edu.dateLabel && <span className="cv-entry-date">{edu.dateLabel}</span>}
                        </div>
                        {edu.gpaText && (
                          <p className="cv-detail-line">
                            <span {...jumpProps(`education-${idx}-gpaEarned`, 'GPA')}>
                              {edu.gpaText}
                            </span>
                          </p>
                        )}
                        {edu.relevantCoursework && (
                          <p className="cv-detail-line">
                            <span {...jumpProps(`education-${idx}-coursework`, 'Relevant Coursework')}>
                              <strong>Relevant Coursework:</strong> {edu.relevantCoursework}
                            </span>
                          </p>
                        )}
                        {edu.academicActivities && (
                          <p className="cv-detail-line">
                            <span {...jumpProps(`education-${idx}-activities`, 'Academic Activities')}>
                              <strong>Academic Activities:</strong> {edu.academicActivities}
                            </span>
                          </p>
                        )}
                      </div>
                    ))}
                  </section>
                ) : null;
              }

              if (sectionKey === 'experience') {
                return cv.experience.length > 0 ? (
                  <section key="experience" className="cv-section">
                    <h2 className="cv-section-heading">Experience</h2>
                    {cv.experience.map((exp, idx) => (
                      <div key={exp.id} className="cv-entry">
                        <div
                          {...jumpProps(`experience-${idx}-role`, `Experience #${idx + 1}`)}
                          className="cv-entry-header cv-jump-target"
                        >
                          <span className="cv-entry-left">
                            <strong>{exp.role}</strong>
                            {exp.role && exp.organizationLine ? ' — ' : ''}
                            <span>{exp.organizationLine}</span>
                          </span>
                          {exp.dateLabel && <span className="cv-entry-date">{exp.dateLabel}</span>}
                        </div>
                        {exp.bullets.length > 0 && (
                          <ul className="cv-bullet-list">
                            {exp.bullets.map((bullet, bIdx) => (
                              <li key={bIdx}>
                                <span
                                  {...jumpProps(
                                    `experience-${idx}-bullet-${bIdx}`,
                                    `Experience #${idx + 1} bullet ${bIdx + 1}`,
                                  )}
                                >
                                  {bullet}
                                </span>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    ))}
                  </section>
                ) : null;
              }

              if (sectionKey === 'projects') {
                return cv.projects.length > 0 ? (
                  <section key="projects" className="cv-section">
                    <h2 className="cv-section-heading">Projects</h2>
                    {cv.projects.map((proj, idx) => (
                      <div key={proj.id} className="cv-entry">
                        <div
                          {...jumpProps(`project-${idx}-title`, `Project #${idx + 1}`)}
                          className="cv-entry-header cv-jump-target"
                        >
                          <span className="cv-entry-left">
                            <strong>{proj.titleLine}</strong>
                          </span>
                          {proj.dateLabel && <span className="cv-entry-date">{proj.dateLabel}</span>}
                        </div>
                        {proj.technologies && (
                          <p className="cv-detail-line">
                            <span {...jumpProps(`project-${idx}-technologies`, 'Technologies')}>
                              <strong>Technologies:</strong> {proj.technologies}
                            </span>
                          </p>
                        )}
                        {proj.url && (
                          <p className="cv-detail-line">
                            <span {...jumpProps(`project-${idx}-url`, 'Project URL')}>
                              Link:{' '}
                              <a href={proj.url} tabIndex={-1}>
                                {proj.url}
                              </a>
                            </span>
                          </p>
                        )}
                        {proj.bullets.length > 0 && (
                          <ul className="cv-bullet-list">
                            {proj.bullets.map((bullet, bIdx) => (
                              <li key={bIdx}>
                                <span
                                  {...jumpProps(
                                    `project-${idx}-bullet-${bIdx}`,
                                    `Project #${idx + 1} bullet ${bIdx + 1}`,
                                  )}
                                >
                                  {bullet}
                                </span>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    ))}
                  </section>
                ) : null;
              }

              if (sectionKey === 'certificates') {
                return cv.certificates.length > 0 ? (
                  <section key="certificates" className="cv-section">
                    <h2 className="cv-section-heading">Certificates and Awards</h2>
                    {cv.certificates.map((cert, idx) => (
                      <div key={cert.id} className="cv-entry">
                        <div
                          {...jumpProps(`certificate-${idx}-name`, `Certificate #${idx + 1}`)}
                          className="cv-entry-header cv-jump-target"
                        >
                          <span className="cv-entry-left">
                            <strong>{cert.titleLine}</strong>
                            {cert.titleLine && cert.organization ? ' — ' : ''}
                            <span>{cert.organization}</span>
                          </span>
                          {cert.year && <span className="cv-entry-date">{cert.year}</span>}
                        </div>
                        {cert.detail && (
                          <p className="cv-detail-line cv-muted">
                            <span {...jumpProps(`certificate-${idx}-detail`, 'Certificate detail')}>
                              {cert.detail}
                            </span>
                          </p>
                        )}
                        {cert.credentialUrl && (
                          <p className="cv-detail-line">
                            <span {...jumpProps(`certificate-${idx}-credentialUrl`, 'Credential URL')}>
                              Credential:{' '}
                              <a href={cert.credentialUrl} tabIndex={-1}>
                                {cert.credentialUrl}
                              </a>
                            </span>
                          </p>
                        )}
                      </div>
                    ))}
                  </section>
                ) : null;
              }

              if (sectionKey === 'skills') {
                return cv.skills.categories.length > 0 || cv.skills.technical.length > 0 ? (
                  <section key="skills" className="cv-section">
                    <h2 className="cv-section-heading">Technical Skills</h2>
                    {cv.skills.categories.length > 0 ? (
                      <>
                        {cv.skills.categories.map((cat, idx) => (
                          <p key={cat.id} className="cv-skill-row">
                            <span
                              {...jumpProps(
                                `skills-category-${idx}-items`,
                                cat.name || `Skill category #${idx + 1}`,
                              )}
                            >
                              {cat.name ? (
                                <>
                                  <strong className="cv-skill-cat-label">{cat.name}</strong>
                                  {cat.items.join(', ')}
                                </>
                              ) : (
                                cat.items.join(', ')
                              )}
                            </span>
                          </p>
                        ))}
                        {cv.skills.technical.length > 0 && (
                          <p className="cv-skill-row">
                            <span {...jumpProps('skills-technical-input', 'Additional Skills')}>
                              <strong className="cv-skill-cat-label">Additional</strong>
                              {cv.skills.technical.join(', ')}
                            </span>
                          </p>
                        )}
                      </>
                    ) : (
                      <p className="cv-detail-line">
                        <span {...jumpProps('skills-technical-input', 'Technical Skills')}>
                          <strong>Technical Skills:</strong> {cv.skills.technical.join(', ')}
                        </span>
                      </p>
                    )}
                  </section>
                ) : null;
              }

              if (sectionKey === 'extracurriculars') {
                return cv.extracurriculars.length > 0 ? (
                  <section key="extracurriculars" className="cv-section">
                    <h2 className="cv-section-heading">Extracurricular Activities</h2>
                    {cv.extracurriculars.map((extra, idx) => (
                      <div key={extra.id} className="cv-entry">
                        <div
                          {...jumpProps(`extracurricular-${idx}-role`, `Activity #${idx + 1}`)}
                          className="cv-entry-header cv-jump-target"
                        >
                          <span className="cv-entry-left">
                            <strong>{extra.role}</strong>
                            {extra.role && extra.organization ? ' — ' : ''}
                            <span>{extra.organization}</span>
                          </span>
                          {extra.dateLabel && <span className="cv-entry-date">{extra.dateLabel}</span>}
                        </div>
                        {extra.bullets.length > 0 && (
                          <ul className="cv-bullet-list">
                            {extra.bullets.map((bullet, bIdx) => (
                              <li key={bIdx}>
                                <span
                                  {...jumpProps(
                                    `extracurricular-${idx}-bullet-${bIdx}`,
                                    `Activity #${idx + 1} bullet ${bIdx + 1}`,
                                  )}
                                >
                                  {bullet}
                                </span>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    ))}
                  </section>
                ) : null;
              }

              if (sectionKey === 'languages') {
                return cv.languages.length > 0 ? (
                  <section key="languages" className="cv-section">
                    <h2 className="cv-section-heading">Languages</h2>
                    <p className="cv-body-text">
                      {cv.languages.map((l, idx) => (
                        <span key={l.id}>
                          {idx > 0 && ' | '}
                          <span {...jumpProps(`language-${idx}-language`, `Language #${idx + 1}`)}>
                            {l.proficiency ? `${l.language} (${l.proficiency})` : l.language}
                          </span>
                        </span>
                      ))}
                    </p>
                  </section>
                ) : null;
              }

              const custom = cv.customSections.find((s) => s.id === sectionKey);
              if (!custom || custom.entries.length === 0) return null;
              return (
                <section key={custom.id} className="cv-section">
                  <h2 className="cv-section-heading">
                    <span {...jumpProps(`custom-${custom.id}-title`, custom.title)}>
                      {custom.title}
                    </span>
                  </h2>
                  {custom.entries.map((entry, idx) => (
                    <div key={entry.id} className="cv-entry">
                      {(entry.heading || entry.subheading || entry.date) && (
                        <div
                          {...jumpProps(
                            `custom-${custom.id}-entry-${idx}-heading`,
                            `${custom.title} entry #${idx + 1}`,
                          )}
                          className="cv-entry-header cv-jump-target"
                        >
                          <span className="cv-entry-left">
                            <strong>{entry.heading}</strong>
                            {entry.heading && entry.subheading ? ' — ' : ''}
                            <span>{entry.subheading}</span>
                          </span>
                          {entry.date && <span className="cv-entry-date">{entry.date}</span>}
                        </div>
                      )}
                      {entry.bullets.length > 0 && (
                        <ul className="cv-bullet-list">
                          {entry.bullets.map((bullet, bIdx) => (
                            <li key={bIdx}>
                              <span
                                {...jumpProps(
                                  `custom-${custom.id}-entry-${idx}-bullet-${bIdx}`,
                                  `${custom.title} bullet ${bIdx + 1}`,
                                )}
                              >
                                {bullet}
                              </span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  ))}
                </section>
              );
            })}
          </>
        )}
      </article>
    </div>
  );
}
