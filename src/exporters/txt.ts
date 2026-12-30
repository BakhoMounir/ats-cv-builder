import { formatLinkForPlainText } from '../model/links';
import { formatCertificateBulletLine, formatPublicationCitation } from '../model/normalize';
import type { NormalizedCV, NormalizedLink } from '../model/types';

function pushEntryLinksTxt(lines: string[], links: ReadonlyArray<NormalizedLink> | undefined): void {
  if (!links || links.length === 0) return;
  for (const link of links) {
    const formatted = formatLinkForPlainText(link);
    if (formatted) lines.push(formatted);
  }
}

export function generatePlainText(cv: NormalizedCV): string {
  const lines: string[] = [];

  const isCads = cv.cvMode === 'cads';

  // 1. Contact header
  if (cv.contact.fullName) {
    lines.push(isCads ? cv.contact.fullName.toUpperCase() : cv.contact.fullName);
  }
  if (cv.contact.targetRole) {
    lines.push(cv.contact.targetRole);
  }
  const contactDetails = [
    cv.contact.location,
    cv.contact.phone,
    cv.contact.email,
  ].filter(Boolean);
  if (contactDetails.length > 0) {
    lines.push(contactDetails.join(' | '));
  }
  if (cv.contact.links.length > 0) {
    lines.push(
      cv.contact.links
        .map((l) => (l.id ? formatLinkForPlainText(l) : `${l.label}: ${l.text}`))
        .join(' | '),
    );
  }

  const customById = new Map(cv.customSections.map((s) => [s.id, s]));

  for (const sectionKey of cv.sectionOrder) {
    if (sectionKey === 'objective') {
      if (cv.objective) {
        lines.push('');
        lines.push(isCads ? 'PROFILE' : 'CAREER OBJECTIVE');
        lines.push(cv.objective);
      }
      continue;
    }

    if (sectionKey === 'education') {
      if (cv.education.length > 0) {
        lines.push('');
        lines.push('EDUCATION');
        cv.education.forEach((edu, idx) => {
          if (idx > 0) lines.push('');
          if (edu.degreeName) {
            const header = [edu.degreeName, edu.dateLabel].filter(Boolean).join(' | ');
            if (header) lines.push(header);
            const subLine = [edu.universityName, edu.gpaText].filter(Boolean).join(' | ');
            if (subLine) lines.push(subLine);
          } else {
            const header = [edu.universityName, edu.dateLabel].filter(Boolean).join(' | ');
            if (header) lines.push(header);
            if (edu.gpaText) lines.push(edu.gpaText);
          }
          if (edu.relevantCoursework) {
            lines.push(isCads ? `- Coursework: ${edu.relevantCoursework}` : `Coursework: ${edu.relevantCoursework}`);
          }
          pushEntryLinksTxt(lines, edu.links);
          if (edu.academicActivities) {
            const isActivitiesLabeled =
              isCads && !/^completed\b/i.test(edu.academicActivities) && idx === 0;
            lines.push(isActivitiesLabeled ? `- Activities: ${edu.academicActivities}` : `- ${edu.academicActivities}`);
          }
        });
      }
      continue;
    }

    if (sectionKey === 'experience') {
      if (cv.experience.length > 0) {
        lines.push('');
        lines.push('EXPERIENCE');
        cv.experience.forEach((exp, idx) => {
          if (idx > 0) lines.push('');
          if (isCads) {
            const inlineRemote = !exp.organization && exp.location;
            const headerTitle = inlineRemote ? `${exp.role} | ${exp.location}` : exp.role;
            const header = [headerTitle, exp.dateLabel].filter(Boolean).join(' | ');
            if (header) lines.push(header);
            if (!inlineRemote && exp.organizationLine) {
              lines.push(exp.organizationLine);
            }
          } else {
            const left = [exp.role, exp.organizationLine].filter(Boolean).join(' — ');
            const header = [left, exp.dateLabel].filter(Boolean).join(' | ');
            if (header) lines.push(header);
          }
          pushEntryLinksTxt(lines, exp.links);
          exp.bullets.forEach((bullet) => {
            lines.push(`- ${bullet}`);
          });
        });
      }
      continue;
    }

    if (sectionKey === 'projects') {
      if (cv.projects.length > 0) {
        lines.push('');
        lines.push('PROJECTS');
        cv.projects.forEach((proj, idx) => {
          if (idx > 0) lines.push('');
          const header = [proj.titleLine, proj.dateLabel].filter(Boolean).join(' | ');
          if (header) lines.push(header);
          if (!isCads && proj.technologies) {
            lines.push(`Technologies: ${proj.technologies}`);
          }
          if (!isCads && proj.url && (!proj.links || proj.links.length === 0)) {
            lines.push(`Link: ${proj.url}`);
          }
          if (proj.portfolioUrl && proj.portfolioUrl !== proj.url && (!proj.links || proj.links.length === 0)) {
            lines.push(`Repository / Portfolio: ${proj.portfolioUrl}`);
          }
          pushEntryLinksTxt(lines, proj.links);
          proj.bullets.forEach((bullet) => {
            lines.push(`- ${bullet}`);
          });
        });
      }
      continue;
    }

    if (sectionKey === 'publications') {
      if (cv.publications.length > 0) {
        lines.push('');
        lines.push('PUBLICATIONS');
        if (cv.publicationLinks.length > 0) {
          lines.push(cv.publicationLinks.map(formatLinkForPlainText).join(' | '));
        }
        cv.publications.forEach((pub) => {
          const citation = formatPublicationCitation(pub);
          const fullBullet = pub.description ? `${citation} ${pub.description}` : citation;
          if (fullBullet) lines.push(`- ${fullBullet}`);
          if (pub.titleLinkUrl) lines.push(`Link: ${pub.titleLinkUrl}`);
          pushEntryLinksTxt(lines, pub.links);
        });
      }
      continue;
    }

    if (sectionKey === 'certificates') {
      if (cv.certificates.length > 0) {
        lines.push('');
        lines.push('CERTIFICATES AND AWARDS');
        cv.certificates.forEach((cert) => {
          const bulletLine = formatCertificateBulletLine(cert);
          if (bulletLine) lines.push(`- ${bulletLine}`);
          if (!isCads && cert.credentialUrl && (!cert.links || cert.links.length === 0)) {
            lines.push(`Credential: ${cert.credentialUrl}`);
          }
          pushEntryLinksTxt(lines, cert.links);
        });
      }
      continue;
    }

    if (sectionKey === 'skills') {
      const hasTech = cv.skills.categories.length > 0 || cv.skills.technical.length > 0;
      const hasCombinedLang = isCads && cv.languages.length > 0;
      const hasCombinedPersonal = isCads && cv.skills.personal.length > 0;
      if (hasTech || hasCombinedLang || hasCombinedPersonal) {
        lines.push('');
        lines.push(isCads ? 'SKILLS' : 'TECHNICAL SKILLS');
        if (isCads) {
          const allTechnical = [
            ...cv.skills.categories.flatMap((c) => c.items),
            ...cv.skills.technical,
          ];
          if (allTechnical.length > 0) {
            lines.push(`Technical: ${allTechnical.join(', ')}`);
          }
        } else if (cv.skills.categories.length > 0) {
          cv.skills.categories.forEach((cat) => {
            const joined = cat.items.join(', ');
            lines.push(cat.name ? `${cat.name}  ${joined}` : joined);
          });
          if (cv.skills.technical.length > 0) {
            lines.push(`Additional  ${cv.skills.technical.join(', ')}`);
          }
        } else if (cv.skills.technical.length > 0) {
          lines.push(`Technical: ${cv.skills.technical.join(', ')}`);
        }
        if (hasCombinedLang) {
          lines.push(
            `Languages: ${cv.languages
              .map((l) => (l.proficiency ? `${l.language} (${l.proficiency})` : l.language))
              .join(', ')}`,
          );
        }
        if (hasCombinedPersonal) {
          lines.push(
            `Personal: ${cv.skills.personal.map((p) => p.name).join(', ')}`,
          );
        }
      }
      continue;
    }

    if (sectionKey === 'extracurriculars') {
      if (cv.extracurriculars.length > 0) {
        lines.push('');
        lines.push('EXTRACURRICULAR ACTIVITIES');
        cv.extracurriculars.forEach((extra, idx) => {
          if (idx > 0) lines.push('');
          const left = [extra.role, extra.organization].filter(Boolean).join(' — ');
          const header = [left, extra.dateLabel].filter(Boolean).join(' | ');
          if (header) lines.push(header);
          pushEntryLinksTxt(lines, extra.links);
          extra.bullets.forEach((bullet) => {
            lines.push(`- ${bullet}`);
          });
        });
      }
      continue;
    }

    if (sectionKey === 'languages') {
      if (cv.languages.length > 0) {
        lines.push('');
        lines.push('LANGUAGES');
        lines.push(
          cv.languages
            .map((l) => (l.proficiency ? `${l.language} (${l.proficiency})` : l.language))
            .join(' | '),
        );
      }
      continue;
    }

    const custom = customById.get(sectionKey);
    if (custom && custom.entries.length > 0) {
      lines.push('');
      lines.push(custom.title.toUpperCase());
      if (custom.sectionLinks && custom.sectionLinks.length > 0) {
        lines.push(custom.sectionLinks.map(formatLinkForPlainText).join(' | '));
      }
      custom.entries.forEach((entry, idx) => {
        if (idx > 0) lines.push('');
        const left = [entry.heading, entry.subheading].filter(Boolean).join(' — ');
        const header = [left, entry.date].filter(Boolean).join(' | ');
        if (header) lines.push(header);
        pushEntryLinksTxt(lines, entry.links);
        entry.bullets.forEach((bullet) => {
          lines.push(`- ${bullet}`);
        });
      });
    }
  }

  return `${lines.join('\n')}\n`;
}
