import type { NormalizedCV } from '../model/types';

interface CvPreviewProps {
  cv: NormalizedCV;
  pdfPageCount: number | null;
  pdfPageError: string | null;
  isExample: boolean;
}

export function CvPreview({ cv, pdfPageCount, pdfPageError, isExample }: CvPreviewProps) {
  const hasAnyContent =
    Boolean(cv.contact.fullName) ||
    Boolean(cv.contact.targetRole) ||
    Boolean(cv.objective) ||
    cv.education.length > 0 ||
    cv.experience.length > 0 ||
    cv.projects.length > 0 ||
    cv.certificates.length > 0 ||
    cv.skills.technical.length > 0 ||
    cv.skills.interpersonal.length > 0 ||
    cv.languages.length > 0 ||
    cv.extracurriculars.length > 0;

  const contactDetails = [
    cv.contact.location,
    cv.contact.email,
    cv.contact.phone,
  ].filter(Boolean);

  return (
    <div className="preview-pane-inner">
      <div className="preview-meta-bar" aria-live="polite">
        <div className="preview-meta-left">
          <span className="preview-meta-title">Live ATS Preview (A4)</span>
          {isExample && (
            <span className="example-pill">Example draft (demo contact &amp; sample dates)</span>
          )}
        </div>
        <div className="preview-meta-right">
          {pdfPageError ? (
            <span className="page-count-badge is-warning">{pdfPageError}</span>
          ) : pdfPageCount !== null ? (
            <span
              className={`page-count-badge ${pdfPageCount <= 1 ? 'is-valid' : 'is-warning'}`}
            >
              PDF pages: {pdfPageCount}{' '}
              {pdfPageCount === 1
                ? '(recommended 1 page)'
                : '(1 page recommended for early-career CVs)'}
            </span>
          ) : (
            <span className="page-count-badge">Recommended: 1 page for early-career CVs</span>
          )}
        </div>
      </div>

      <article className="cv-sheet" aria-label="CV live preview">
        {!hasAnyContent ? (
          <div className="cv-sheet-empty">
            <p>Start filling out the form or click “Load Example” to preview your CV here.</p>
          </div>
        ) : (
          <>
            <header className="cv-header">
              {cv.contact.fullName && <h1 className="cv-name">{cv.contact.fullName}</h1>}
              {cv.contact.targetRole && <p className="cv-role">{cv.contact.targetRole}</p>}
              {contactDetails.length > 0 && (
                <p className="cv-contact-line">{contactDetails.join(' | ')}</p>
              )}
              {cv.contact.links.length > 0 && (
                <p className="cv-contact-line cv-links-line">
                  {cv.contact.links.map((link, idx) => (
                    <span key={link.label}>
                      {idx > 0 && ' | '}
                      <span>{link.label}: </span>
                      <a href={link.url} target="_blank" rel="noopener noreferrer">
                        {link.text}
                      </a>
                    </span>
                  ))}
                </p>
              )}
            </header>

            {cv.objective && (
              <section className="cv-section">
                <h2 className="cv-section-heading">Career Objective</h2>
                <p className="cv-body-text">{cv.objective}</p>
              </section>
            )}

            {cv.education.length > 0 && (
              <section className="cv-section">
                <h2 className="cv-section-heading">Education</h2>
                {cv.education.map((edu) => (
                  <div key={edu.id} className="cv-entry">
                    <div className="cv-entry-header">
                      <span className="cv-entry-left">
                        <strong>{edu.degreeName}</strong>
                        {edu.degreeName && edu.universityName ? ' — ' : ''}
                        <span>{edu.universityName}</span>
                      </span>
                      {edu.dateLabel && <span className="cv-entry-date">{edu.dateLabel}</span>}
                    </div>
                    {edu.gpaText && <p className="cv-detail-line">{edu.gpaText}</p>}
                    {edu.relevantCoursework && (
                      <p className="cv-detail-line">
                        <strong>Relevant Coursework:</strong> {edu.relevantCoursework}
                      </p>
                    )}
                    {edu.academicActivities && (
                      <p className="cv-detail-line">
                        <strong>Academic Activities:</strong> {edu.academicActivities}
                      </p>
                    )}
                  </div>
                ))}
              </section>
            )}

            {cv.experience.length > 0 && (
              <section className="cv-section">
                <h2 className="cv-section-heading">Experience</h2>
                {cv.experience.map((exp) => (
                  <div key={exp.id} className="cv-entry">
                    <div className="cv-entry-header">
                      <span className="cv-entry-left">
                        <strong>{exp.role}</strong>
                        {exp.role && exp.organizationLine ? ' — ' : ''}
                        <span>{exp.organizationLine}</span>
                      </span>
                      {exp.dateLabel && <span className="cv-entry-date">{exp.dateLabel}</span>}
                    </div>
                    {exp.bullets.length > 0 && (
                      <ul className="cv-bullet-list">
                        {exp.bullets.map((bullet, idx) => (
                          <li key={idx}>{bullet}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                ))}
              </section>
            )}

            {cv.projects.length > 0 && (
              <section className="cv-section">
                <h2 className="cv-section-heading">Projects</h2>
                {cv.projects.map((proj) => (
                  <div key={proj.id} className="cv-entry">
                    <div className="cv-entry-header">
                      <span className="cv-entry-left">
                        <strong>{proj.titleLine}</strong>
                      </span>
                      {proj.dateLabel && <span className="cv-entry-date">{proj.dateLabel}</span>}
                    </div>
                    {proj.technologies && (
                      <p className="cv-detail-line">
                        <strong>Technologies:</strong> {proj.technologies}
                      </p>
                    )}
                    {proj.url && (
                      <p className="cv-detail-line">
                        Link:{' '}
                        <a href={proj.url} target="_blank" rel="noopener noreferrer">
                          {proj.url}
                        </a>
                      </p>
                    )}
                    {proj.bullets.length > 0 && (
                      <ul className="cv-bullet-list">
                        {proj.bullets.map((bullet, idx) => (
                          <li key={idx}>{bullet}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                ))}
              </section>
            )}

            {cv.certificates.length > 0 && (
              <section className="cv-section">
                <h2 className="cv-section-heading">Certificates and Awards</h2>
                {cv.certificates.map((cert) => (
                  <div key={cert.id} className="cv-entry">
                    <div className="cv-entry-header">
                      <span className="cv-entry-left">
                        <strong>{cert.titleLine}</strong>
                        {cert.titleLine && cert.organization ? ' — ' : ''}
                        <span>{cert.organization}</span>
                      </span>
                      {cert.year && <span className="cv-entry-date">{cert.year}</span>}
                    </div>
                    {cert.detail && <p className="cv-detail-line cv-muted">{cert.detail}</p>}
                    {cert.credentialUrl && (
                      <p className="cv-detail-line">
                        Credential:{' '}
                        <a href={cert.credentialUrl} target="_blank" rel="noopener noreferrer">
                          {cert.credentialUrl}
                        </a>
                      </p>
                    )}
                  </div>
                ))}
              </section>
            )}

            {(cv.skills.technical.length > 0 || cv.skills.interpersonal.length > 0) && (
              <section className="cv-section">
                <h2 className="cv-section-heading">Skills</h2>
                {cv.skills.technical.length > 0 && (
                  <p className="cv-detail-line">
                    <strong>Technical Skills:</strong> {cv.skills.technical.join(', ')}
                  </p>
                )}
                {cv.skills.interpersonal.length > 0 && (
                  <p className="cv-detail-line">
                    <strong>Interpersonal Skills:</strong> {cv.skills.interpersonal.join(', ')}
                  </p>
                )}
              </section>
            )}

            {cv.languages.length > 0 && (
              <section className="cv-section">
                <h2 className="cv-section-heading">Languages</h2>
                <p className="cv-body-text">
                  {cv.languages
                    .map((l) => (l.proficiency ? `${l.language} (${l.proficiency})` : l.language))
                    .join(' | ')}
                </p>
              </section>
            )}

            {cv.extracurriculars.length > 0 && (
              <section className="cv-section">
                <h2 className="cv-section-heading">Extracurricular Activities</h2>
                {cv.extracurriculars.map((extra) => (
                  <div key={extra.id} className="cv-entry">
                    <div className="cv-entry-header">
                      <span className="cv-entry-left">
                        <strong>{extra.role}</strong>
                        {extra.role && extra.organization ? ' — ' : ''}
                        <span>{extra.organization}</span>
                      </span>
                      {extra.dateLabel && <span className="cv-entry-date">{extra.dateLabel}</span>}
                    </div>
                    {extra.bullets.length > 0 && (
                      <ul className="cv-bullet-list">
                        {extra.bullets.map((bullet, idx) => (
                          <li key={idx}>{bullet}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                ))}
              </section>
            )}
          </>
        )}
      </article>
    </div>
  );
}
