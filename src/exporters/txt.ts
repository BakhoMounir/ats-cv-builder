import type { NormalizedCV } from '../model/types';

export function generatePlainText(cv: NormalizedCV): string {
  const lines: string[] = [];

  // 1. Contact header
  if (cv.contact.fullName) {
    lines.push(cv.contact.fullName);
  }
  if (cv.contact.targetRole) {
    lines.push(cv.contact.targetRole);
  }
  const contactDetails = [
    cv.contact.location,
    cv.contact.email,
    cv.contact.phone,
  ].filter(Boolean);
  if (contactDetails.length > 0) {
    lines.push(contactDetails.join(' | '));
  }
  if (cv.contact.links.length > 0) {
    lines.push(cv.contact.links.map((l) => `${l.label}: ${l.text}`).join(' | '));
  }

  const isCads = cv.cvMode === 'cads';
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
          const left = [edu.degreeName, edu.universityName].filter(Boolean).join(' — ');
          const header = [left, edu.dateLabel].filter(Boolean).join(' | ');
          if (header) lines.push(header);
          if (edu.gpaText) lines.push(edu.gpaText);
          if (edu.relevantCoursework) {
            lines.push(`Relevant Coursework: ${edu.relevantCoursework}`);
          }
          if (edu.academicActivities) {
            lines.push(`Activities: ${edu.academicActivities}`);
          }
        });
        if (isCads && cv.extracurriculars.length > 0) {
          cv.extracurriculars.forEach((extra) => {
            const left = [extra.role, extra.organization].filter(Boolean).join(', ');
            const header = [left, extra.dateLabel].filter(Boolean).join(' | ');
            const summary = extra.bullets.length > 0 ? ` — ${extra.bullets.join('; ')}` : '';
            if (header || summary) {
              lines.push(`Activities: ${header}${summary}`);
            }
          });
        }
      }
      continue;
    }

    if (sectionKey === 'experience') {
      if (cv.experience.length > 0) {
        lines.push('');
        lines.push('EXPERIENCE');
        cv.experience.forEach((exp, idx) => {
          if (idx > 0) lines.push('');
          const left = [exp.role, exp.organizationLine].filter(Boolean).join(' — ');
          const header = [left, exp.dateLabel].filter(Boolean).join(' | ');
          if (header) lines.push(header);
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
          if (proj.technologies) {
            lines.push(`Technologies: ${proj.technologies}`);
          }
          if (proj.url) {
            lines.push(`Link: ${proj.url}`);
          }
          if (proj.portfolioUrl && proj.portfolioUrl !== proj.url) {
            lines.push(`Repository / Portfolio: ${proj.portfolioUrl}`);
          }
          proj.bullets.forEach((bullet) => {
            lines.push(`- ${bullet}`);
          });
        });
      }
      continue;
    }

    if (sectionKey === 'certificates') {
      if (cv.certificates.length > 0) {
        lines.push('');
        lines.push('CERTIFICATES AND AWARDS');
        cv.certificates.forEach((cert, idx) => {
          if (idx > 0) lines.push('');
          const left = [cert.titleLine, cert.organization].filter(Boolean).join(' — ');
          const header = [left, cert.dateLabel || cert.year].filter(Boolean).join(' | ');
          if (header) lines.push(header);
          const combinedDetail = [cert.detail, cert.competitiveScale].filter(Boolean).join(' · ');
          if (combinedDetail) lines.push(combinedDetail);
          if (cert.credentialUrl) lines.push(`Credential: ${cert.credentialUrl}`);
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
      custom.entries.forEach((entry, idx) => {
        if (idx > 0) lines.push('');
        const left = [entry.heading, entry.subheading].filter(Boolean).join(' — ');
        const header = [left, entry.date].filter(Boolean).join(' | ');
        if (header) lines.push(header);
        entry.bullets.forEach((bullet) => {
          lines.push(`- ${bullet}`);
        });
      });
    }
  }

  return `${lines.join('\n')}\n`;
}
