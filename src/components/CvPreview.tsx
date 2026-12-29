import { useMemo, useState } from 'react';
import { generatePdf, MAX_CV_PAGES } from '../exporters/pdf';
import { generatePlainText } from '../exporters/txt';
import { extractFromPdfBytes } from '../importer/extractors';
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
  isExample,
  onJumpToField,
}: CvPreviewProps) {
  const [previewTab, setPreviewTab] = useState<'formatted' | 'ats-text'>('formatted');
  const [extractCheckMsg, setExtractCheckMsg] = useState<string | null>(null);
  const [isVerifyingPdf, setIsVerifyingPdf] = useState(false);

  const isCads = cv.cvMode === 'cads';
  const plainTextPreview = useMemo(() => generatePlainText(cv), [cv]);

  const handleRunLocalPdfCheck = async () => {
    setIsVerifyingPdf(true);
    setExtractCheckMsg(null);
    try {
      const pdfRes = await generatePdf(cv);
      const extracted = await extractFromPdfBytes(pdfRes.bytes);
      const extractedNorm = extracted.lines
        .map((l) => l.text)
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim()
        .toLowerCase();
      const expectedTokens = [
        cv.contact.fullName,
        cv.contact.email,
        cv.education[0]?.universityName,
        cv.projects[0]?.title,
      ].filter((t): t is string => Boolean(t && t.trim()));

      const missing = expectedTokens.filter((tok) => !extractedNorm.includes(tok.toLowerCase()));
      if (missing.length === 0) {
        setExtractCheckMsg(
          `✓ Local PDF copy-paste check passed (${pdfRes.pageCount} ${pdfRes.pageCount === 1 ? 'page' : 'pages'}, ${extracted.lines.length} readable lines extracted in order).`,
        );
      } else {
        setExtractCheckMsg(
          `Warning: Extracted PDF text was missing expected text: ${missing.join(', ')}.`,
        );
      }
    } catch (err: unknown) {
      setExtractCheckMsg(
        err instanceof Error ? err.message : 'Could not run local PDF extraction check.',
      );
    } finally {
      setIsVerifyingPdf(false);
    }
  };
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
    if (label === 'Behance') return 'contact-behanceUrl';
    const fieldId = `contact-otherLink-${otherLinkCounter}-url`;
    otherLinkCounter += 1;
    return fieldId;
  };

  return (
    <div className="preview-pane-inner">
      <div className="preview-meta-bar" aria-live="polite">
        <div className="preview-meta-left">
          <span className="preview-meta-title">
            {isCads ? 'CADS ATS Preview (A4)' : 'Custom Preview (A4)'} · Click any part to edit
          </span>
          <div className="preview-tab-switch" role="tablist" aria-label="Preview format">
            <button
              type="button"
              role="tab"
              aria-selected={previewTab === 'formatted'}
              className={`btn btn-small ${previewTab === 'formatted' ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => setPreviewTab('formatted')}
            >
              Formatted A4
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={previewTab === 'ats-text'}
              className={`btn btn-small ${previewTab === 'ats-text' ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => setPreviewTab('ats-text')}
            >
              ATS Plain Text
            </button>
          </div>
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
                1 page · Recommended length for a student CV.{isDraftValid ? ' Ready to export.' : ''}
              </span>
            ) : pdfPageCount === MAX_CV_PAGES ? (
              <span className="page-count-badge is-amber">
                2 pages · Within the maximum. Consider shortening your CV to one page.
              </span>
            ) : (
              <span className="page-count-badge is-error">
                {pdfPageCount} pages · Your CV exceeds the two-page maximum.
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

      {previewTab === 'ats-text' ? (
        <div className="ats-text-preview-box" aria-label="ATS plain-text reading order preview">
          <div className="ats-text-preview-bar">
            <span>Exact ATS plain-text reading order</span>
            <button
              type="button"
              className="btn btn-small btn-secondary"
              disabled={!hasAnyContent || isVerifyingPdf}
              onClick={() => void handleRunLocalPdfCheck()}
            >
              {isVerifyingPdf ? 'Extracting PDF…' : 'Verify Local PDF Extraction'}
            </button>
          </div>
          {extractCheckMsg && (
            <p className="field-hint" role="status">
              {extractCheckMsg}
            </p>
          )}
          <pre className="ats-text-pre">
            {hasAnyContent
              ? plainTextPreview
              : 'Start filling out the editor to inspect the ATS plain-text reading order.'}
          </pre>
        </div>
      ) : (
      <article
        className={`cv-sheet ${isCads ? 'cv-sheet-cads' : ''}`}
        style={
          isCads
            ? {
                fontFamily: `${cv.typography.fontFamily}, 'Liberation Sans', sans-serif`,
                fontSize: `${cv.typography.bodyFontSizePt}pt`,
              }
            : undefined
        }
        aria-label="CV live preview"
      >
        {!hasAnyContent ? (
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
                    <h2 className="cv-section-heading">
                      {isCads ? 'Profile' : 'Career Objective'}
                    </h2>
                    <p className="cv-body-text">
                      <span {...jumpProps('objective-text', isCads ? 'Profile' : 'Career Objective')}>
                        {cv.objective}
                      </span>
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
                            <span {...jumpProps(`education-${idx}-activities`, 'Activities')}>
                              <strong>Activities:</strong> {edu.academicActivities}
                            </span>
                          </p>
                        )}
                      </div>
                    ))}
                    {isCads &&
                      cv.extracurriculars.map((extra, idx) => {
                        const left = [extra.role, extra.organization].filter(Boolean).join(', ');
                        const header = [left, extra.dateLabel].filter(Boolean).join(' | ');
                        const summary =
                          extra.bullets.length > 0 ? ` — ${extra.bullets.join('; ')}` : '';
                        const text = `${header}${summary}`.trim();
                        if (!text) return null;
                        return (
                          <p key={extra.id} className="cv-detail-line">
                            <span
                              {...jumpProps(`extracurricular-${idx}-role`, `Activity #${idx + 1}`)}
                            >
                              <strong>Activities:</strong> {text}
                            </span>
                          </p>
                        );
                      })}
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
                    <h2 className="cv-section-heading">Certificates and awards</h2>
                    {cv.certificates.map((cert, idx) => {
                      const combinedDetail = [cert.detail, cert.competitiveScale]
                        .filter(Boolean)
                        .join(' · ');
                      return (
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
                          {(cert.dateLabel || cert.year) && (
                            <span className="cv-entry-date">{cert.dateLabel || cert.year}</span>
                          )}
                        </div>
                        {combinedDetail && (
                          <p className="cv-detail-line cv-muted">
                            <span {...jumpProps(`certificate-${idx}-detail`, 'Certificate detail')}>
                              {combinedDetail}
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
                      );
                    })}
                  </section>
                ) : null;
              }

              if (sectionKey === 'skills') {
                const hasTech = cv.skills.categories.length > 0 || cv.skills.technical.length > 0;
                const hasCombinedLang = isCads && cv.languages.length > 0;
                const hasCombinedPersonal = isCads && cv.skills.personal.length > 0;
                const allCadsTechnical = [
                  ...cv.skills.categories.flatMap((c) => c.items),
                  ...cv.skills.technical,
                ];
                return hasTech || hasCombinedLang || hasCombinedPersonal ? (
                  <section key="skills" className="cv-section">
                    <h2 className="cv-section-heading">
                      {isCads ? 'Skills' : 'Technical Skills'}
                    </h2>
                    {isCads ? (
                      allCadsTechnical.length > 0 ? (
                        <p className="cv-detail-line">
                          <span
                            {...jumpProps(
                              cv.skills.categories.length > 0
                                ? 'skills-category-0-items'
                                : 'skills-technical-input',
                              'Technical Skills',
                            )}
                          >
                            <strong>Technical:</strong> {allCadsTechnical.join(', ')}
                          </span>
                        </p>
                      ) : null
                    ) : cv.skills.categories.length > 0 ? (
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
                    ) : cv.skills.technical.length > 0 ? (
                      <p className="cv-detail-line">
                        <span {...jumpProps('skills-technical-input', 'Technical Skills')}>
                          <strong>Technical:</strong> {cv.skills.technical.join(', ')}
                        </span>
                      </p>
                    ) : null}
                    {hasCombinedLang && (
                      <p className="cv-detail-line">
                        <span {...jumpProps('language-0-language', 'Languages')}>
                          <strong>Languages:</strong>{' '}
                          {cv.languages
                            .map((l) => (l.proficiency ? `${l.language} (${l.proficiency})` : l.language))
                            .join(', ')}
                        </span>
                      </p>
                    )}
                    {hasCombinedPersonal && (
                      <p className="cv-detail-line">
                        <span {...jumpProps('skills-personal-add', 'Personal Skills')}>
                          <strong>Personal:</strong>{' '}
                          {cv.skills.personal.map((p) => p.name).join(', ')}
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
      )}
    </div>
  );
}
