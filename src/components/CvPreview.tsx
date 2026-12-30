import { useMemo, useState } from 'react';
import { generatePdf, MAX_CV_PAGES, type PdfLayoutItem } from '../exporters/pdf';
import { generatePlainText } from '../exporters/txt';
import { extractFromPdfBytes } from '../importer/extractors';
import {
  formatCertificateBulletLine,
  splitAuthorsWithCandidateBold,
} from '../model/normalize';
import type { ShortenSuggestion } from '../model/shortenAdvice';
import type { LinkLayout, NormalizedCV, NormalizedLink } from '../model/types';
import { ShortenPanel } from './ShortenPanel';

interface CvPreviewProps {
  cv: NormalizedCV;
  pdfPageCount: number | null;
  targetPageLimit?: 1 | 2;
  overflowLines?: number;
  layoutItems?: PdfLayoutItem[];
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
  targetPageLimit = 1,
  overflowLines = 0,
  layoutItems = [],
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

  const layoutMap = useMemo(() => {
    const map = new Map<string, PdfLayoutItem>();
    for (const item of layoutItems) {
      map.set(item.id, item);
    }
    return map;
  }, [layoutItems]);

  const getEntryPage = (id: string, fallback = 1): number =>
    layoutMap.get(id)?.startPage ?? fallback;

  const getLeafPage = (id: string, fallback = 1): number =>
    layoutMap.get(id)?.endPage ?? fallback;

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
    cv.publications.length > 0 ||
    cv.certificates.length > 0 ||
    cv.skills.categories.length > 0 ||
    cv.skills.technical.length > 0 ||
    cv.languages.length > 0 ||
    cv.extracurriculars.length > 0 ||
    cv.customSections.length > 0;

  const totalPages = useMemo(() => {
    if (!hasAnyContent) return 1;
    let maxPage = Math.max(1, pdfPageCount ?? 1);
    for (const item of layoutItems) {
      if (item.endPage > maxPage) maxPage = item.endPage;
    }
    return maxPage;
  }, [hasAnyContent, pdfPageCount, layoutItems]);

  const pageNumbers = useMemo(
    () => Array.from({ length: totalPages }, (_, i) => i + 1),
    [totalPages],
  );

  const contactDetails = [
    cv.contact.location,
    cv.contact.phone,
    cv.contact.email,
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

  const renderMultiLinksInline = (
    linkList: ReadonlyArray<NormalizedLink> | undefined,
    fieldPrefix: string,
    asRow = false,
  ) => {
    if (!linkList || linkList.length === 0) return null;
    const content = linkList.map((lnk, lIdx) => (
      <span key={lnk.id || `${lnk.url}-${lIdx}`}>
        {(lIdx > 0 || !asRow) && ' | '}
        <span {...jumpProps(`${fieldPrefix}-link-${lIdx}-url`, lnk.label || lnk.text)}>
          <a href={lnk.url} tabIndex={-1}>
            {lnk.text}
          </a>
        </span>
      </span>
    ));
    return asRow ? <p className="cv-detail-line cv-links-line">{content}</p> : <>{content}</>;
  };

  const shouldRenderLinksInline = (
    titleLen: number,
    dateLen: number,
    links: ReadonlyArray<NormalizedLink> | undefined,
    layout: LinkLayout = 'auto',
  ): boolean => {
    if (!links || links.length === 0) return false;
    if (layout === 'below-title') return false;
    if (layout === 'inline') return true;
    const linksLen = links.reduce((sum, l) => sum + (l.text || l.label).length + 3, 0);
    return titleLen + dateLen + linksLen <= 76;
  };

  const renderContactHeader = () => {
    let otherLinkCounter = 0;
    const resolveContactLinkFieldId = (link: NormalizedLink, idx: number): string => {
      if (link.id) return `header-link-${idx}-url`;
      if (link.label === 'LinkedIn') return 'contact-linkedinUrl';
      if (link.label === 'GitHub') return 'contact-githubUrl';
      if (link.label === 'Portfolio') return 'contact-portfolioUrl';
      if (link.label === 'Behance') return 'contact-behanceUrl';
      const fieldId = `contact-otherLink-${otherLinkCounter}-url`;
      otherLinkCounter += 1;
      return fieldId;
    };

    return (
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
            {cv.contact.location && (cv.contact.phone || cv.contact.email) && ' | '}
            {cv.contact.phone && (
              <span {...jumpProps('contact-phone', 'Phone')}>{cv.contact.phone}</span>
            )}
            {cv.contact.phone && cv.contact.email && ' | '}
            {cv.contact.email && (
              <span {...jumpProps('contact-email', 'Email')}>{cv.contact.email}</span>
            )}
          </p>
        )}
        {cv.contact.links.length > 0 && (
          <p className="cv-contact-line cv-links-line">
            {cv.contact.links.map((link, idx) => {
              const targetFieldId = resolveContactLinkFieldId(link, idx);
              return (
                <span key={link.id || `${link.label}-${idx}`}>
                  {idx > 0 && ' | '}
                  <span {...jumpProps(targetFieldId, link.label)}>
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
    );
  };

  const renderSectionForPage = (sectionKey: string, pageNum: number) => {
    if (sectionKey === 'objective') {
      if (!cv.objective) return null;
      const objPage = getLeafPage('objective', 1);
      if (objPage !== pageNum) return null;
      return (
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
      );
    }

    if (sectionKey === 'education') {
      if (cv.education.length === 0) return null;

      const eduEntries = cv.education.map((edu, idx) => {
        const headerPage = getEntryPage(`edu-${edu.id}`, 1);
        const cwPage = edu.relevantCoursework
          ? getLeafPage(`edu-${edu.id}-coursework`, headerPage)
          : headerPage;
        const actPage = edu.academicActivities
          ? getLeafPage(`edu-${edu.id}-activities`, cwPage)
          : cwPage;
        return { edu, idx, headerPage, cwPage, actPage };
      });

      const allPages = eduEntries.flatMap((e) => [e.headerPage, e.cwPage, e.actPage]);
      const firstPage = Math.min(...allPages);

      const visibleEdu = eduEntries.filter(
        (e) =>
          e.headerPage === pageNum ||
          (Boolean(e.edu.relevantCoursework) && e.cwPage === pageNum) ||
          (Boolean(e.edu.academicActivities) && e.actPage === pageNum),
      );

      if (visibleEdu.length === 0) return null;

      return (
        <section key="education" className="cv-section">
          <h2 className={`cv-section-heading ${pageNum > firstPage ? 'cv-section-continued' : ''}`}>
            {pageNum > firstPage ? 'Education (continued)' : 'Education'}
          </h2>
          {visibleEdu.map(({ edu, idx, headerPage, cwPage, actPage }) => (
            <div key={edu.id} className="cv-entry">
              {headerPage === pageNum && (() => {
                const eduLinksInline = shouldRenderLinksInline(
                  (edu.degreeName || edu.universityName).length,
                  edu.dateLabel.length,
                  edu.links,
                  edu.linkLayout,
                );
                return (
                  <>
                    <div
                      {...jumpProps(`education-${idx}-degreeName`, `Education #${idx + 1}`)}
                      className="cv-entry-header cv-jump-target"
                    >
                      <span className="cv-entry-left">
                        {edu.titleLinkUrl ? (
                          <a href={edu.titleLinkUrl} tabIndex={-1}>
                            <strong>{edu.degreeName || edu.universityName}</strong>
                          </a>
                        ) : (
                          <strong>{edu.degreeName || edu.universityName}</strong>
                        )}
                        {eduLinksInline && renderMultiLinksInline(edu.links, `education-${idx}`, false)}
                      </span>
                      {edu.dateLabel && <span className="cv-entry-date">{edu.dateLabel}</span>}
                    </div>
                    {!eduLinksInline && renderMultiLinksInline(edu.links, `education-${idx}`, true)}
                    {(edu.degreeName ? edu.universityName || edu.gpaText : edu.gpaText) && (
                      <p className="cv-detail-line">
                        {edu.degreeName && edu.universityName && (
                          <span {...jumpProps(`education-${idx}-universityName`, 'University')}>
                            <em>{edu.universityName}</em>
                          </span>
                        )}
                        {edu.degreeName && edu.universityName && edu.gpaText && ' | '}
                        {edu.gpaText && (
                          <span {...jumpProps(`education-${idx}-gpaEarned`, 'GPA')}>
                            {edu.gpaText}
                          </span>
                        )}
                      </p>
                    )}
                  </>
                );
              })()}
              {edu.relevantCoursework && cwPage === pageNum && (
                isCads ? (
                  <ul className="cv-bullet-list">
                    <li>
                      <span {...jumpProps(`education-${idx}-coursework`, 'Coursework')}>
                        <strong>Coursework:</strong> {edu.relevantCoursework}
                      </span>
                    </li>
                  </ul>
                ) : (
                  <p className="cv-detail-line">
                    <span {...jumpProps(`education-${idx}-coursework`, 'Relevant Coursework')}>
                      <strong>Relevant Coursework:</strong> {edu.relevantCoursework}
                    </span>
                  </p>
                )
              )}
              {edu.academicActivities && actPage === pageNum && (
                <ul className="cv-bullet-list">
                  <li>
                    <span {...jumpProps(`education-${idx}-activities`, 'Education details')}>
                      {isCads && !/^completed\b/i.test(edu.academicActivities) && idx === 0 ? (
                        <>
                          <strong>Activities:</strong> {edu.academicActivities}
                        </>
                      ) : (
                        edu.academicActivities
                      )}
                    </span>
                  </li>
                </ul>
              )}
            </div>
          ))}
        </section>
      );
    }

    if (sectionKey === 'experience') {
      if (cv.experience.length === 0) return null;

      const entries = cv.experience.map((exp, idx) => {
        const headerPage = getEntryPage(`exp-${exp.id}`, 1);
        const bullets = exp.bullets.map((bullet, bIdx) => ({
          bullet,
          bIdx,
          page: getLeafPage(`exp-${exp.id}-bullet-${bIdx}`, headerPage),
        }));
        return { exp, idx, headerPage, bullets };
      });

      const firstPage = Math.min(
        ...entries.flatMap((e) => [e.headerPage, ...e.bullets.map((b) => b.page)]),
      );

      const visibleEntries = entries
        .map((e) => ({
          ...e,
          showHeader: e.headerPage === pageNum,
          pageBullets: e.bullets.filter((b) => b.page === pageNum),
        }))
        .filter((e) => e.showHeader || e.pageBullets.length > 0);

      if (visibleEntries.length === 0) return null;

      return (
        <section key="experience" className="cv-section">
          <h2 className={`cv-section-heading ${pageNum > firstPage ? 'cv-section-continued' : ''}`}>
            {pageNum > firstPage ? 'Experience (continued)' : 'Experience'}
          </h2>
          {visibleEntries.map(({ exp, idx, showHeader, pageBullets }) => (
            <div key={exp.id} className="cv-entry">
              {showHeader && (() => {
                const inlineRemote = isCads && !exp.organization && exp.location;
                const headerTitle = inlineRemote ? `${exp.role} | ${exp.location}` : exp.role;
                const expLinksInline = shouldRenderLinksInline(
                  headerTitle.length + (isCads ? 0 : exp.organizationLine.length),
                  exp.dateLabel.length,
                  exp.links,
                  exp.linkLayout,
                );
                return (
                  <>
                    <div
                      {...jumpProps(`experience-${idx}-role`, `Experience #${idx + 1}`)}
                      className="cv-entry-header cv-jump-target"
                    >
                      <span className="cv-entry-left">
                        {exp.titleLinkUrl ? (
                          <a href={exp.titleLinkUrl} tabIndex={-1}>
                            <strong>{headerTitle}</strong>
                          </a>
                        ) : (
                          <strong>{headerTitle}</strong>
                        )}
                        {!isCads && exp.role && exp.organizationLine ? ' — ' : ''}
                        {!isCads && <span>{exp.organizationLine}</span>}
                        {expLinksInline && renderMultiLinksInline(exp.links, `experience-${idx}`, false)}
                      </span>
                      {exp.dateLabel && <span className="cv-entry-date">{exp.dateLabel}</span>}
                    </div>
                    {isCads && !inlineRemote && exp.organizationLine && (
                      <p className="cv-detail-line">
                        <span {...jumpProps(`experience-${idx}-organization`, 'Organization')}>
                          <em>{exp.organizationLine}</em>
                        </span>
                      </p>
                    )}
                    {!expLinksInline && renderMultiLinksInline(exp.links, `experience-${idx}`, true)}
                  </>
                );
              })()}
              {pageBullets.length > 0 && (
                <ul className="cv-bullet-list">
                  {pageBullets.map(({ bullet, bIdx }) => (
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
      );
    }

    if (sectionKey === 'projects') {
      if (cv.projects.length === 0) return null;

      const entries = cv.projects.map((proj, idx) => {
        const headerPage = getEntryPage(`proj-${proj.id}`, 1);
        const bullets = proj.bullets.map((bullet, bIdx) => ({
          bullet,
          bIdx,
          page: getLeafPage(`proj-${proj.id}-bullet-${bIdx}`, headerPage),
        }));
        return { proj, idx, headerPage, bullets };
      });

      const firstPage = Math.min(
        ...entries.flatMap((e) => [e.headerPage, ...e.bullets.map((b) => b.page)]),
      );

      const visibleEntries = entries
        .map((e) => ({
          ...e,
          showHeader: e.headerPage === pageNum,
          pageBullets: e.bullets.filter((b) => b.page === pageNum),
        }))
        .filter((e) => e.showHeader || e.pageBullets.length > 0);

      if (visibleEntries.length === 0) return null;

      return (
        <section key="projects" className="cv-section">
          <h2 className={`cv-section-heading ${pageNum > firstPage ? 'cv-section-continued' : ''}`}>
            {pageNum > firstPage ? 'Projects (continued)' : 'Projects'}
          </h2>
          {visibleEntries.map(({ proj, idx, showHeader, pageBullets }) => (
            <div key={proj.id} className="cv-entry">
              {showHeader && (() => {
                const hasStructuredLinks = Boolean(proj.links && proj.links.length > 0);
                const effectiveTitleUrl =
                  proj.titleLinkUrl || (isCads && !hasStructuredLinks ? proj.url : null);
                const projLinksInline = shouldRenderLinksInline(
                  proj.titleLine.length,
                  proj.dateLabel.length,
                  proj.links,
                  proj.linkLayout,
                );
                return (
                  <>
                    <div
                      {...jumpProps(`project-${idx}-title`, `Project #${idx + 1}`)}
                      className="cv-entry-header cv-jump-target"
                    >
                      <span className="cv-entry-left">
                        {effectiveTitleUrl ? (
                          <a href={effectiveTitleUrl} tabIndex={-1}>
                            <strong>{proj.titleLine}</strong>
                          </a>
                        ) : (
                          <strong>{proj.titleLine}</strong>
                        )}
                        {projLinksInline && renderMultiLinksInline(proj.links, `project-${idx}`, false)}
                      </span>
                      {proj.dateLabel && <span className="cv-entry-date">{proj.dateLabel}</span>}
                    </div>
                    {!projLinksInline && renderMultiLinksInline(proj.links, `project-${idx}`, true)}
                    {!isCads && proj.technologies && (
                      <p className="cv-detail-line">
                        <span {...jumpProps(`project-${idx}-technologies`, 'Technologies')}>
                          <strong>Technologies:</strong> {proj.technologies}
                        </span>
                      </p>
                    )}
                    {!isCads && !hasStructuredLinks && proj.url && (
                      <p className="cv-detail-line">
                        <span {...jumpProps(`project-${idx}-url`, 'Project URL')}>
                          Link:{' '}
                          <a href={proj.url} tabIndex={-1}>
                            {proj.url}
                          </a>
                        </span>
                      </p>
                    )}
                    {!hasStructuredLinks && proj.portfolioUrl && proj.portfolioUrl !== proj.url && (
                      <p className="cv-detail-line">
                        <span {...jumpProps(`project-${idx}-portfolioUrl`, 'Repository / Portfolio')}>
                          Repository / Portfolio:{' '}
                          <a href={proj.portfolioUrl} tabIndex={-1}>
                            {proj.portfolioUrl}
                          </a>
                        </span>
                      </p>
                    )}
                  </>
                );
              })()}
              {pageBullets.length > 0 && (
                <ul className="cv-bullet-list">
                  {pageBullets.map(({ bullet, bIdx }) => (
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
      );
    }

    if (sectionKey === 'publications') {
      if (cv.publications.length === 0) return null;

      const entries = cv.publications.map((pub, idx) => ({
        pub,
        idx,
        page: getEntryPage(`pub-${pub.id}`, 1),
      }));
      const firstPage = Math.min(...entries.map((e) => e.page));
      const visible = entries.filter((e) => e.page === pageNum);
      if (visible.length === 0) return null;

      return (
        <section key="publications" className="cv-section">
          <h2 className={`cv-section-heading ${pageNum > firstPage ? 'cv-section-continued' : ''}`}>
            {pageNum > firstPage ? 'Publications (continued)' : 'Publications'}
          </h2>
          {pageNum === firstPage && cv.publicationLinks.length > 0 && (
            renderMultiLinksInline(cv.publicationLinks, 'publications-seclink', true)
          )}
          <ul className="cv-bullet-list">
            {visible.map(({ pub, idx }) => {
              const titleText = pub.displayTitle || pub.title;
              const venueDate = [
                pub.venue,
                pub.date && !pub.venue.includes(pub.date) ? pub.date : '',
              ]
                .filter(Boolean)
                .join(', ');
              const authorSegs = pub.authors
                ? splitAuthorsWithCandidateBold(
                    pub.authors.endsWith('.') ? pub.authors : `${pub.authors}.`,
                    cv.contact.fullName,
                  )
                : [];
              return (
                <li key={pub.id}>
                  <span {...jumpProps(`publication-${idx}-title`, `Publication #${idx + 1}`)}>
                    {authorSegs.map((seg, sIdx) =>
                      seg.bold ? <strong key={sIdx}>{seg.text}</strong> : <span key={sIdx}>{seg.text}</span>,
                    )}
                    {authorSegs.length > 0 && titleText ? ' ' : ''}
                    {titleText &&
                      (pub.titleLinkUrl ? (
                        <a href={pub.titleLinkUrl} tabIndex={-1}>
                          {titleText.endsWith('.') ? titleText : `${titleText}.`}
                        </a>
                      ) : (
                        <span>{titleText.endsWith('.') ? titleText : `${titleText}.`}</span>
                      ))}
                    {venueDate ? ` ${venueDate.endsWith('.') ? venueDate : `${venueDate}.`}` : ''}
                  </span>
                  {pub.links &&
                    pub.links.length > 0 &&
                    renderMultiLinksInline(pub.links, `publication-${idx}`, false)}
                  {pub.description && (
                    <div className="cv-detail-line">
                      <span
                        {...jumpProps(
                          `publication-${idx}-description`,
                          `Publication #${idx + 1} description`,
                        )}
                      >
                        {pub.description}
                      </span>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      );
    }

    if (sectionKey === 'certificates') {
      if (cv.certificates.length === 0) return null;

      const entries = cv.certificates.map((cert, idx) => ({
        cert,
        idx,
        page: getEntryPage(`cert-${cert.id}`, 1),
      }));
      const firstPage = Math.min(...entries.map((e) => e.page));
      const visible = entries.filter((e) => e.page === pageNum);
      if (visible.length === 0) return null;

      return (
        <section key="certificates" className="cv-section">
          <h2 className={`cv-section-heading ${pageNum > firstPage ? 'cv-section-continued' : ''}`}>
            {pageNum > firstPage ? 'Certificates and awards (continued)' : 'Certificates and awards'}
          </h2>
          <ul className="cv-bullet-list">
            {visible.map(({ cert, idx }) => {
              const bulletLine = formatCertificateBulletLine(cert);
              const certTitleUrl = cert.titleLinkUrl || (isCads ? cert.credentialUrl : null);
              return (
                <li key={cert.id}>
                  <span {...jumpProps(`certificate-${idx}-name`, `Certificate #${idx + 1}`)}>
                    {certTitleUrl ? (
                      <a href={certTitleUrl} tabIndex={-1}>
                        {bulletLine}
                      </a>
                    ) : (
                      bulletLine
                    )}
                  </span>
                  {cert.links && cert.links.length > 0 && renderMultiLinksInline(cert.links, `certificate-${idx}`, false)}
                  {!isCads && cert.credentialUrl && (!cert.links || cert.links.length === 0) && (
                    <div className="cv-detail-line">
                      <span {...jumpProps(`certificate-${idx}-credentialUrl`, 'Credential URL')}>
                        Credential:{' '}
                        <a href={cert.credentialUrl} tabIndex={-1}>
                          {cert.credentialUrl}
                        </a>
                      </span>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      );
    }

    if (sectionKey === 'skills') {
      const hasTech = cv.skills.categories.length > 0 || cv.skills.technical.length > 0;
      const hasCombinedLang = isCads && cv.languages.length > 0;
      const hasCombinedPersonal = isCads && cv.skills.personal.length > 0;
      const allCadsTechnical = [
        ...cv.skills.categories.flatMap((c) => c.items),
        ...cv.skills.technical,
      ];
      if (!hasTech && !hasCombinedLang && !hasCombinedPersonal) return null;

      const rows: { key: string; page: number; node: React.ReactNode }[] = [];

      if (isCads) {
        const techPage = getLeafPage('skills-technical', 1);
        if (allCadsTechnical.length > 0) {
          rows.push({
            key: 'cads-tech',
            page: techPage,
            node: (
              <p key="cads-tech" className="cv-detail-line">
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
            ),
          });
        }
        if (hasCombinedLang) {
          const langPage = getLeafPage('languages', techPage);
          rows.push({
            key: 'cads-lang',
            page: langPage,
            node: (
              <p key="cads-lang" className="cv-detail-line">
                <span {...jumpProps('language-0-language', 'Languages')}>
                  <strong>Languages:</strong>{' '}
                  {cv.languages
                    .map((l) => (l.proficiency ? `${l.language} (${l.proficiency})` : l.language))
                    .join(', ')}
                </span>
              </p>
            ),
          });
        }
        if (hasCombinedPersonal) {
          const persPage = getLeafPage('skills-personal', techPage);
          rows.push({
            key: 'cads-pers',
            page: persPage,
            node: (
              <p key="cads-pers" className="cv-detail-line">
                <span {...jumpProps('skills-personal-add', 'Personal Skills')}>
                  <strong>Personal:</strong>{' '}
                  {cv.skills.personal.map((p) => p.name).join(', ')}
                </span>
              </p>
            ),
          });
        }
      } else if (cv.skills.categories.length > 0) {
        cv.skills.categories.forEach((cat, idx) => {
          rows.push({
            key: cat.id,
            page: getLeafPage(`skills-category-${idx}`, 1),
            node: (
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
            ),
          });
        });
        if (cv.skills.technical.length > 0) {
          rows.push({
            key: 'custom-tech-additional',
            page: getLeafPage('skills-technical', 1),
            node: (
              <p key="custom-tech-additional" className="cv-skill-row">
                <span {...jumpProps('skills-technical-input', 'Additional Skills')}>
                  <strong className="cv-skill-cat-label">Additional</strong>
                  {cv.skills.technical.join(', ')}
                </span>
              </p>
            ),
          });
        }
      } else if (cv.skills.technical.length > 0) {
        rows.push({
          key: 'custom-tech-flat',
          page: getLeafPage('skills-technical', 1),
          node: (
            <p key="custom-tech-flat" className="cv-detail-line">
              <span {...jumpProps('skills-technical-input', 'Technical Skills')}>
                <strong>Technical:</strong> {cv.skills.technical.join(', ')}
              </span>
            </p>
          ),
        });
      }

      if (rows.length === 0) return null;
      const firstPage = Math.min(...rows.map((r) => r.page));
      const visibleRows = rows.filter((r) => r.page === pageNum);
      if (visibleRows.length === 0) return null;

      const baseTitle = isCads ? 'Skills' : 'Technical Skills';
      return (
        <section key="skills" className="cv-section">
          <h2 className={`cv-section-heading ${pageNum > firstPage ? 'cv-section-continued' : ''}`}>
            {pageNum > firstPage ? `${baseTitle} (continued)` : baseTitle}
          </h2>
          {visibleRows.map((r) => r.node)}
        </section>
      );
    }

    if (sectionKey === 'extracurriculars') {
      if (cv.extracurriculars.length === 0) return null;

      const entries = cv.extracurriculars.map((extra, idx) => {
        const headerPage = getEntryPage(`extra-${extra.id}`, 1);
        const bullets = extra.bullets.map((bullet, bIdx) => ({
          bullet,
          bIdx,
          page: getLeafPage(`extra-${extra.id}-bullet-${bIdx}`, headerPage),
        }));
        return { extra, idx, headerPage, bullets };
      });

      const firstPage = Math.min(
        ...entries.flatMap((e) => [e.headerPage, ...e.bullets.map((b) => b.page)]),
      );

      const visibleEntries = entries
        .map((e) => ({
          ...e,
          showHeader: e.headerPage === pageNum,
          pageBullets: e.bullets.filter((b) => b.page === pageNum),
        }))
        .filter((e) => e.showHeader || e.pageBullets.length > 0);

      if (visibleEntries.length === 0) return null;

      return (
        <section key="extracurriculars" className="cv-section">
          <h2 className={`cv-section-heading ${pageNum > firstPage ? 'cv-section-continued' : ''}`}>
            {pageNum > firstPage ? 'Extracurricular Activities (continued)' : 'Extracurricular Activities'}
          </h2>
          {visibleEntries.map(({ extra, idx, showHeader, pageBullets }) => (
            <div key={extra.id} className="cv-entry">
              {showHeader && (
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
              )}
              {pageBullets.length > 0 && (
                <ul className="cv-bullet-list">
                  {pageBullets.map(({ bullet, bIdx }) => (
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
      );
    }

    if (sectionKey === 'languages') {
      if (cv.languages.length === 0) return null;
      const langPage = getLeafPage('languages', 1);
      if (langPage !== pageNum) return null;
      return (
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
      );
    }

    const custom = cv.customSections.find((s) => s.id === sectionKey);
    if (!custom || custom.entries.length === 0) return null;

    const entries = custom.entries.map((entry, idx) => {
      const headerPage = getEntryPage(`custom-${custom.id}-${entry.id}`, 1);
      const bullets = entry.bullets.map((bullet, bIdx) => ({
        bullet,
        bIdx,
        page: getLeafPage(`custom-${custom.id}-${entry.id}-bullet-${bIdx}`, headerPage),
      }));
      return { entry, idx, headerPage, bullets };
    });

    const firstPage = Math.min(
      ...entries.flatMap((e) => [e.headerPage, ...e.bullets.map((b) => b.page)]),
    );

    const visibleEntries = entries
      .map((e) => ({
        ...e,
        showHeader: e.headerPage === pageNum,
        pageBullets: e.bullets.filter((b) => b.page === pageNum),
      }))
      .filter((e) => e.showHeader || e.pageBullets.length > 0);

    if (visibleEntries.length === 0) return null;

    return (
      <section key={custom.id} className="cv-section">
        <h2 className={`cv-section-heading ${pageNum > firstPage ? 'cv-section-continued' : ''}`}>
          <span {...jumpProps(`custom-${custom.id}-title`, custom.title)}>
            {pageNum > firstPage ? `${custom.title} (continued)` : custom.title}
          </span>
        </h2>
        {pageNum === firstPage && custom.sectionLinks && custom.sectionLinks.length > 0 && (
          renderMultiLinksInline(custom.sectionLinks, `custom-${custom.id}-seclink`, true)
        )}
        {visibleEntries.map(({ entry, idx, showHeader, pageBullets }) => {
          const entryLinksInline = shouldRenderLinksInline(
            entry.heading.length + entry.subheading.length,
            entry.date.length,
            entry.links,
            entry.linkLayout,
          );
          return (
            <div key={entry.id} className="cv-entry">
              {showHeader && (entry.heading || entry.subheading || entry.date) && (
                <>
                  <div
                    {...jumpProps(
                      `custom-${custom.id}-entry-${idx}-heading`,
                      `${custom.title} entry #${idx + 1}`,
                    )}
                    className="cv-entry-header cv-jump-target"
                  >
                    <span className="cv-entry-left">
                      {entry.titleLinkUrl && entry.heading ? (
                        <a href={entry.titleLinkUrl} tabIndex={-1}>
                          <strong>{entry.heading}</strong>
                        </a>
                      ) : (
                        <strong>{entry.heading}</strong>
                      )}
                      {entry.heading && entry.subheading ? ' — ' : ''}
                      <span>{entry.subheading}</span>
                      {entryLinksInline &&
                        renderMultiLinksInline(entry.links, `custom-${custom.id}-entry-${idx}`, false)}
                    </span>
                    {entry.date && <span className="cv-entry-date">{entry.date}</span>}
                  </div>
                  {!entryLinksInline &&
                    renderMultiLinksInline(entry.links, `custom-${custom.id}-entry-${idx}`, true)}
                </>
              )}
              {showHeader && !(entry.heading || entry.subheading || entry.date) && (
                renderMultiLinksInline(entry.links, `custom-${custom.id}-entry-${idx}`, true)
              )}
            {pageBullets.length > 0 && (
              <ul className="cv-bullet-list">
                {pageBullets.map(({ bullet, bIdx }) => (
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
          );
        })}
      </section>
    );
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

      {!isCheckingPageCount && pdfPageCount !== null && pdfPageCount > targetPageLimit && (
        <ShortenPanel
          pageCount={pdfPageCount}
          targetPageLimit={targetPageLimit}
          overflowLines={overflowLines}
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
        <div
          className="cv-pages-stack"
          role="article"
          aria-label="CV live preview"
        >
          {pageNumbers.map((pageNum) => (
            <div
              key={pageNum}
              className="cv-page-wrap"
              data-page={pageNum}
              aria-label={`Page ${pageNum} of ${totalPages}`}
            >
              <div className="cv-page-label">
                <span>
                  Page {pageNum} of {totalPages}
                </span>
                {pageNum > MAX_CV_PAGES && (
                  <span className="cv-page-overflow-tag">Over 2-page export limit</span>
                )}
              </div>
              <div
                className={`cv-sheet ${isCads ? 'cv-sheet-cads' : ''}${
                  pageNum > MAX_CV_PAGES ? ' is-overflow-page' : ''
                }`}
                style={
                  isCads
                    ? {
                        fontFamily:
                          cv.typography.fontFamily === 'Calibri'
                            ? `'Carlito', Calibri, sans-serif`
                            : `'Liberation Sans', Arial, sans-serif`,
                        fontSize: `${cv.typography.bodyFontSizePt}pt`,
                      }
                    : undefined
                }
              >
                {!hasAnyContent ? (
                  <div className="cv-sheet-empty">
                    <p>Start filling out the form or click “Load Example” to preview your CV here.</p>
                  </div>
                ) : (
                  <>
                    {pageNum === 1 && renderContactHeader()}
                    {cv.sectionOrder.map((sectionKey) =>
                      renderSectionForPage(sectionKey, pageNum),
                    )}
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
