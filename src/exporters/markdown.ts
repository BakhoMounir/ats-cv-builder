import type { NormalizedCV, NormalizedLink } from '../model/types';
import { formatCertificateBulletLine, formatPublicationCitation } from '../model/normalize';

function formatMdLink(link: NormalizedLink): string {
  const text = link.text.trim() || link.label.trim() || link.url;
  return `[${text}](${link.url})`;
}

function formatMdLinkRow(links: ReadonlyArray<NormalizedLink> | undefined): string {
  if (!links || links.length === 0) return '';
  return links.map(formatMdLink).join(' | ');
}

/**
 * Exports a normalized CV to clean, round-trip-compatible Markdown (.md)
 * preserving all multi-link headers, hyperlinked titles, section-level links, and entry links.
 */
export function generateMarkdown(cv: NormalizedCV): string {
  const lines: string[] = [];
  const isCads = cv.cvMode === 'cads';

  if (cv.contact.fullName) {
    lines.push(`# ${cv.contact.fullName}`);
  }
  if (cv.contact.targetRole) {
    lines.push('');
    lines.push(cv.contact.targetRole);
  }
  const contactDetails = [cv.contact.location, cv.contact.email, cv.contact.phone].filter(Boolean);
  if (contactDetails.length > 0) {
    lines.push('');
    lines.push(contactDetails.join(' | '));
  }
  if (cv.contact.links.length > 0) {
    lines.push('');
    lines.push(formatMdLinkRow(cv.contact.links));
  }

  const customById = new Map(cv.customSections.map((s) => [s.id, s]));

  for (const sectionKey of cv.sectionOrder) {
    if (sectionKey === 'objective' && cv.objective) {
      lines.push('');
      lines.push(`## ${isCads ? 'Profile' : 'Career Objective'}`);
      lines.push('');
      lines.push(cv.objective);
      continue;
    }

    if (sectionKey === 'education' && cv.education.length > 0) {
      lines.push('');
      lines.push('## Education');
      for (const edu of cv.education) {
        lines.push('');
        const titleRaw = edu.degreeName || edu.universityName;
        const titleText = edu.titleLinkUrl ? `[${titleRaw}](${edu.titleLinkUrl})` : titleRaw;
        const header = [titleText, edu.dateLabel].filter(Boolean).join(' | ');
        if (header) lines.push(`### ${header}`);
        if (edu.degreeName) {
          const sub = [edu.universityName, edu.gpaText].filter(Boolean).join(' | ');
          if (sub) lines.push(sub);
        } else if (edu.gpaText) {
          lines.push(edu.gpaText);
        }
        const linkRow = formatMdLinkRow(edu.links);
        if (linkRow) lines.push(linkRow);
        if (edu.relevantCoursework) lines.push(`- Relevant Coursework: ${edu.relevantCoursework}`);
        if (edu.academicActivities) lines.push(`- ${edu.academicActivities}`);
      }
      continue;
    }

    if (sectionKey === 'experience' && cv.experience.length > 0) {
      lines.push('');
      lines.push('## Experience');
      for (const exp of cv.experience) {
        lines.push('');
        const roleText = exp.titleLinkUrl ? `[${exp.role}](${exp.titleLinkUrl})` : exp.role;
        const left = [roleText, exp.organizationLine].filter(Boolean).join(' — ');
        const header = [left, exp.dateLabel].filter(Boolean).join(' | ');
        if (header) lines.push(`### ${header}`);
        const linkRow = formatMdLinkRow(exp.links);
        if (linkRow) lines.push(linkRow);
        for (const bullet of exp.bullets) {
          lines.push(`- ${bullet}`);
        }
      }
      continue;
    }

    if (sectionKey === 'projects' && cv.projects.length > 0) {
      lines.push('');
      lines.push('## Projects');
      for (const proj of cv.projects) {
        lines.push('');
        const titleUrl = proj.titleLinkUrl || (isCads ? proj.url : null);
        const titleText = titleUrl ? `[${proj.titleLine}](${titleUrl})` : proj.titleLine;
        const header = [titleText, proj.dateLabel].filter(Boolean).join(' | ');
        if (header) lines.push(`### ${header}`);
        const projLinks =
          proj.links && proj.links.length > 0
            ? proj.links
            : !titleUrl && proj.url
              ? [{ label: 'Link', text: proj.url, url: proj.url }]
              : [];
        const linkRow = formatMdLinkRow(projLinks);
        if (linkRow) lines.push(linkRow);
        if (proj.technologies) lines.push(`Technologies: ${proj.technologies}`);
        for (const bullet of proj.bullets) {
          lines.push(`- ${bullet}`);
        }
      }
      continue;
    }

    if (sectionKey === 'publications' && cv.publications.length > 0) {
      lines.push('');
      lines.push('## Publications');
      const secLinkRow = formatMdLinkRow(cv.publicationLinks);
      if (secLinkRow) {
        lines.push('');
        lines.push(secLinkRow);
      }
      lines.push('');
      for (const pub of cv.publications) {
        const citation = formatPublicationCitation(pub);
        const rendered = pub.titleLinkUrl ? `[${citation}](${pub.titleLinkUrl})` : citation;
        const extraRow = formatMdLinkRow(pub.links);
        lines.push(`- ${rendered}${extraRow ? ` | ${extraRow}` : ''}`);
        if (pub.description) {
          lines.push(`  ${pub.description}`);
        }
      }
      continue;
    }

    if (sectionKey === 'certificates' && cv.certificates.length > 0) {
      lines.push('');
      lines.push('## Certificates and Awards');
      lines.push('');
      for (const cert of cv.certificates) {
        const bulletLine = formatCertificateBulletLine(cert);
        const titleUrl = cert.titleLinkUrl || cert.credentialUrl;
        const rendered = titleUrl ? `[${bulletLine}](${titleUrl})` : bulletLine;
        const extraRow = formatMdLinkRow(cert.links);
        lines.push(`- ${rendered}${extraRow ? ` | ${extraRow}` : ''}`);
      }
      continue;
    }

    if (sectionKey === 'skills') {
      const hasTech = cv.skills.categories.length > 0 || cv.skills.technical.length > 0;
      const hasCombinedLang = isCads && cv.languages.length > 0;
      const hasCombinedPersonal = isCads && cv.skills.personal.length > 0;
      if (hasTech || hasCombinedLang || hasCombinedPersonal) {
        lines.push('');
        lines.push(`## ${isCads ? 'Skills' : 'Technical Skills'}`);
        lines.push('');
        if (isCads) {
          const allTech = [
            ...cv.skills.categories.flatMap((c) => c.items),
            ...cv.skills.technical,
          ];
          if (allTech.length > 0) lines.push(`- **Technical:** ${allTech.join(', ')}`);
        } else if (cv.skills.categories.length > 0) {
          for (const cat of cv.skills.categories) {
            lines.push(
              cat.name ? `- **${cat.name}:** ${cat.items.join(', ')}` : `- ${cat.items.join(', ')}`,
            );
          }
          if (cv.skills.technical.length > 0) {
            lines.push(`- **Additional:** ${cv.skills.technical.join(', ')}`);
          }
        } else if (cv.skills.technical.length > 0) {
          lines.push(`- **Technical:** ${cv.skills.technical.join(', ')}`);
        }
        if (hasCombinedLang) {
          lines.push(
            `- **Languages:** ${cv.languages
              .map((l) => (l.proficiency ? `${l.language} (${l.proficiency})` : l.language))
              .join(', ')}`,
          );
        }
        if (hasCombinedPersonal) {
          lines.push(`- **Personal:** ${cv.skills.personal.map((p) => p.name).join(', ')}`);
        }
      }
      continue;
    }

    if (sectionKey === 'extracurriculars' && cv.extracurriculars.length > 0) {
      lines.push('');
      lines.push('## Extracurricular Activities');
      for (const extra of cv.extracurriculars) {
        lines.push('');
        const roleText = extra.titleLinkUrl ? `[${extra.role}](${extra.titleLinkUrl})` : extra.role;
        const left = [roleText, extra.organization].filter(Boolean).join(' — ');
        const header = [left, extra.dateLabel].filter(Boolean).join(' | ');
        if (header) lines.push(`### ${header}`);
        const linkRow = formatMdLinkRow(extra.links);
        if (linkRow) lines.push(linkRow);
        for (const bullet of extra.bullets) {
          lines.push(`- ${bullet}`);
        }
      }
      continue;
    }

    if (sectionKey === 'languages' && cv.languages.length > 0) {
      lines.push('');
      lines.push('## Languages');
      lines.push('');
      lines.push(
        cv.languages
          .map((l) => (l.proficiency ? `${l.language} (${l.proficiency})` : l.language))
          .join(' | '),
      );
      continue;
    }

    const custom = customById.get(sectionKey);
    if (custom && custom.entries.length > 0) {
      lines.push('');
      lines.push(`## ${custom.title}`);
      const secLinkRow = formatMdLinkRow(custom.sectionLinks);
      if (secLinkRow) {
        lines.push('');
        lines.push(secLinkRow);
      }
      for (const entry of custom.entries) {
        lines.push('');
        const headText = entry.titleLinkUrl && entry.heading
          ? `[${entry.heading}](${entry.titleLinkUrl})`
          : entry.heading;
        const left = [headText, entry.subheading].filter(Boolean).join(' — ');
        const header = [left, entry.date].filter(Boolean).join(' | ');
        if (header) lines.push(`### ${header}`);
        const entryLinkRow = formatMdLinkRow(entry.links);
        if (entryLinkRow) lines.push(entryLinkRow);
        for (const bullet of entry.bullets) {
          lines.push(`- ${bullet}`);
        }
      }
    }
  }

  return `${lines.join('\n')}\n`;
}
