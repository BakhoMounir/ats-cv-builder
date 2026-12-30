import {
  AlignmentType,
  BorderStyle,
  Document,
  ExternalHyperlink,
  HeadingLevel,
  Packer,
  Paragraph,
  TabStopType,
  TextRun,
  convertMillimetersToTwip,
} from 'docx';
import { formatCertificateBulletLine, formatPublicationCitation } from '../model/normalize';
import type { LinkLayout, NormalizedCV, NormalizedLink } from '../model/types';

// A4 portrait: 210mm x 297mm, CADS 20mm margins -> 170mm content width
const PAGE_WIDTH_TWIP = convertMillimetersToTwip(210);
const PAGE_HEIGHT_TWIP = convertMillimetersToTwip(297);

interface DocxPalette {
  fontFamily: string;
  bodyHalfPt: number;
  headingHalfPt: number;
  nameHalfPt: number;
  roleHalfPt: number;
  contactHalfPt: number;
  marginTwip: number;
  contentWidthTwip: number;
  headingInk: string;
  text: string;
  muted: string;
  accent: string;
  link: string;
  rule: string;
}

function resolveDocxPalette(cv: NormalizedCV): DocxPalette {
  const isCads = cv.cvMode === 'cads';
  const bodyPt = Math.max(10, Math.min(12, cv.typography?.bodyFontSizePt ?? 11));
  const marginMm = isCads ? 15 : 15;
  return {
    fontFamily: cv.typography?.fontFamily ?? (isCads ? 'Arial' : 'Calibri'),
    bodyHalfPt: Math.round(bodyPt * 2),
    headingHalfPt: Math.round((bodyPt + 1) * 2),
    nameHalfPt: isCads ? 36 : 40,
    roleHalfPt: Math.round((bodyPt + 0.5) * 2),
    contactHalfPt: Math.round((bodyPt - 0.5) * 2),
    marginTwip: convertMillimetersToTwip(marginMm),
    contentWidthTwip: convertMillimetersToTwip(210 - marginMm * 2),
    headingInk: isCads ? '000000' : '102433',
    text: isCads ? '111111' : '1F2937',
    muted: isCads ? '333333' : '526473',
    accent: isCads ? '000000' : '0F6E66',
    link: isCads ? '000000' : '0F6E66',
    rule: isCads ? '444444' : 'A8C9C6',
  };
}

function makeSectionHeading(title: string, p: DocxPalette): Paragraph {
  return new Paragraph({
    heading: HeadingLevel.HEADING_2,
    keepNext: true,
    spacing: { before: 190, after: 85 },
    border: {
      bottom: {
        color: p.rule,
        space: 2,
        style: BorderStyle.SINGLE,
        size: 6,
      },
    },
    children: [
      new TextRun({
        text: title.toUpperCase(),
        bold: true,
        font: p.fontFamily,
        size: p.headingHalfPt,
        color: p.accent,
      }),
    ],
  });
}

function makeMultiLinkParagraph(
  links: ReadonlyArray<NormalizedLink>,
  p: DocxPalette,
): Paragraph {
  const runs: Array<TextRun | ExternalHyperlink> = [];
  links.forEach((link, idx) => {
    if (idx > 0) {
      runs.push(
        new TextRun({
          text: ' | ',
          font: p.fontFamily,
          size: p.bodyHalfPt,
          color: p.muted,
        }),
      );
    }
    runs.push(
      new ExternalHyperlink({
        link: link.url,
        children: [
          new TextRun({
            text: link.text.trim() || link.label.trim() || link.url,
            font: p.fontFamily,
            size: p.bodyHalfPt,
            color: p.link,
            underline: {},
          }),
        ],
      }),
    );
  });
  return new Paragraph({
    spacing: { before: 0, after: 35 },
    children: runs,
  });
}

function makeEntryHeader(
  titlePart: string,
  orgPart: string,
  datePart: string,
  p: DocxPalette,
  titleUrl?: string,
  inlineLinks?: ReadonlyArray<NormalizedLink>,
  linkLayout: LinkLayout = 'auto',
): Paragraph[] {
  const children: Array<TextRun | ExternalHyperlink> = [];
  if (titlePart) {
    const titleRun = new TextRun({
      text: titlePart,
      bold: true,
      font: p.fontFamily,
      size: p.bodyHalfPt,
      color: titleUrl ? p.link : p.headingInk,
      ...(titleUrl ? { underline: {} } : {}),
    });
    children.push(
      titleUrl
        ? new ExternalHyperlink({ link: titleUrl, children: [titleRun] })
        : titleRun,
    );
  }
  if (titlePart && orgPart) {
    children.push(
      new TextRun({
        text: ' — ',
        font: p.fontFamily,
        size: p.bodyHalfPt,
        color: p.text,
      }),
    );
  }
  if (orgPart) {
    children.push(
      new TextRun({
        text: orgPart,
        font: p.fontFamily,
        size: p.bodyHalfPt,
        color: p.text,
      }),
    );
  }

  const hasLinks = Boolean(inlineLinks && inlineLinks.length > 0);
  const combinedLen =
    titlePart.length +
    orgPart.length +
    datePart.length +
    (inlineLinks ?? []).reduce((s, l) => s + (l.text || l.label).length + 3, 0);
  const renderInline = hasLinks && (linkLayout === 'inline' || (linkLayout === 'auto' && combinedLen <= 78));

  if (renderInline && inlineLinks) {
    for (const lnk of inlineLinks) {
      children.push(
        new TextRun({
          text: ' | ',
          font: p.fontFamily,
          size: p.bodyHalfPt,
          color: p.muted,
        }),
      );
      children.push(
        new ExternalHyperlink({
          link: lnk.url,
          children: [
            new TextRun({
              text: lnk.text.trim() || lnk.label.trim() || lnk.url,
              font: p.fontFamily,
              size: p.bodyHalfPt,
              color: p.link,
              underline: {},
            }),
          ],
        }),
      );
    }
  }

  if (datePart) {
    children.push(
      new TextRun({
        text: `\t${datePart}`,
        font: p.fontFamily,
        size: p.contactHalfPt,
        color: p.muted,
      }),
    );
  }

  const paragraphs: Paragraph[] = [
    new Paragraph({
      keepNext: true,
      spacing: { before: 80, after: 30 },
      tabStops: [
        {
          type: TabStopType.RIGHT,
          position: p.contentWidthTwip,
        },
      ],
      children,
    }),
  ];

  if (hasLinks && !renderInline && inlineLinks) {
    paragraphs.push(makeMultiLinkParagraph(inlineLinks, p));
  }

  return paragraphs;
}

function makeBodyParagraph(text: string, p: DocxPalette, color?: string): Paragraph {
  return new Paragraph({
    alignment: AlignmentType.JUSTIFIED,
    spacing: { before: 0, after: 40 },
    children: [
      new TextRun({
        text,
        font: p.fontFamily,
        size: p.bodyHalfPt,
        color: color ?? p.text,
      }),
    ],
  });
}

function makeLabeledParagraph(
  label: string,
  value: string,
  p: DocxPalette,
  separator = ': ',
  afterSpacing = 40,
): Paragraph {
  return new Paragraph({
    alignment: AlignmentType.JUSTIFIED,
    spacing: { before: 0, after: afterSpacing },
    children: [
      new TextRun({
        text: `${label}${separator}`,
        bold: true,
        font: p.fontFamily,
        size: p.bodyHalfPt,
        color: p.headingInk,
      }),
      new TextRun({
        text: value,
        font: p.fontFamily,
        size: p.bodyHalfPt,
        color: p.text,
      }),
    ],
  });
}

function makeLinkParagraph(label: string, url: string, p: DocxPalette): Paragraph {
  return new Paragraph({
    spacing: { before: 0, after: 40 },
    children: [
      new TextRun({
        text: `${label}: `,
        font: p.fontFamily,
        size: p.bodyHalfPt,
        color: p.text,
      }),
      new ExternalHyperlink({
        link: url,
        children: [
          new TextRun({
            text: url,
            font: p.fontFamily,
            size: p.bodyHalfPt,
            color: p.link,
            underline: {},
          }),
        ],
      }),
    ],
  });
}

function makeBulletParagraph(text: string, p: DocxPalette, url?: string): Paragraph {
  const run = new TextRun({
    text,
    font: p.fontFamily,
    size: p.bodyHalfPt,
    color: url ? p.link : p.text,
    ...(url ? { underline: {} } : {}),
  });
  return new Paragraph({
    alignment: AlignmentType.JUSTIFIED,
    bullet: { level: 0 },
    spacing: { before: 0, after: 30 },
    children: [url ? new ExternalHyperlink({ link: url, children: [run] }) : run],
  });
}

export function buildDocxDocument(cv: NormalizedCV): Document {
  const p = resolveDocxPalette(cv);
  const isCads = cv.cvMode === 'cads';
  const children: Paragraph[] = [];

  // 1. Contact Header (in main document body — no header/footer or tables)
  if (cv.contact.fullName) {
    children.push(
      new Paragraph({
        heading: HeadingLevel.HEADING_1,
        alignment: AlignmentType.LEFT,
        spacing: { before: 0, after: 45 },
        children: [
          new TextRun({
            text: cv.contact.fullName,
            bold: true,
            font: p.fontFamily,
            size: p.nameHalfPt,
            color: p.headingInk,
          }),
        ],
      }),
    );
  }

  if (cv.contact.targetRole) {
    children.push(
      new Paragraph({
        alignment: AlignmentType.LEFT,
        spacing: { before: 0, after: 45 },
        children: [
          new TextRun({
            text: cv.contact.targetRole,
            bold: true,
            font: p.fontFamily,
            size: p.roleHalfPt,
            color: p.accent,
          }),
        ],
      }),
    );
  }

  const contactDetails = [
    cv.contact.location,
    cv.contact.email,
    cv.contact.phone,
  ].filter(Boolean);
  if (contactDetails.length > 0) {
    children.push(
      new Paragraph({
        alignment: AlignmentType.LEFT,
        spacing: { before: 0, after: 35 },
        children: [
          new TextRun({
            text: contactDetails.join(' | '),
            font: p.fontFamily,
            size: p.contactHalfPt,
            color: p.text,
          }),
        ],
      }),
    );
  }

  if (cv.contact.links.length > 0) {
    const linkRuns: Array<TextRun | ExternalHyperlink> = [];
    cv.contact.links.forEach((link, idx) => {
      if (idx > 0) {
        linkRuns.push(
          new TextRun({
            text: ' | ',
            font: p.fontFamily,
            size: p.contactHalfPt,
            color: p.muted,
          }),
        );
      }
      if (!link.id) {
        linkRuns.push(
          new TextRun({
            text: `${link.label}: `,
            font: p.fontFamily,
            size: p.contactHalfPt,
            color: p.muted,
          }),
        );
      }
      linkRuns.push(
        new ExternalHyperlink({
          link: link.url,
          children: [
            new TextRun({
              text: link.text,
              font: p.fontFamily,
              size: p.contactHalfPt,
              color: p.link,
            }),
          ],
        }),
      );
    });
    children.push(
      new Paragraph({
        alignment: AlignmentType.LEFT,
        spacing: { before: 0, after: 90 },
        children: linkRuns,
      }),
    );
  }

  const customById = new Map(cv.customSections.map((s) => [s.id, s]));

  for (const sectionKey of cv.sectionOrder) {
    if (sectionKey === 'objective') {
      if (cv.objective) {
        children.push(makeSectionHeading(isCads ? 'Profile' : 'Career Objective', p));
        children.push(makeBodyParagraph(cv.objective, p));
      }
      continue;
    }

    if (sectionKey === 'education') {
      if (cv.education.length > 0) {
        children.push(makeSectionHeading('Education', p));
        cv.education.forEach((edu) => {
          if (edu.degreeName) {
            children.push(
              ...makeEntryHeader(
                edu.degreeName,
                '',
                edu.dateLabel,
                p,
                edu.titleLinkUrl ?? undefined,
                edu.links,
                edu.linkLayout ?? 'auto',
              ),
            );
            const subLine = [edu.universityName, edu.gpaText].filter(Boolean).join(' | ');
            if (subLine) {
              children.push(makeBodyParagraph(subLine, p));
            }
          } else {
            children.push(
              ...makeEntryHeader(
                edu.universityName,
                '',
                edu.dateLabel,
                p,
                edu.titleLinkUrl ?? undefined,
                edu.links,
                edu.linkLayout ?? 'auto',
              ),
            );
            if (edu.gpaText) {
              children.push(makeBodyParagraph(edu.gpaText, p));
            }
          }
          if (edu.relevantCoursework) {
            children.push(makeLabeledParagraph('Relevant Coursework', edu.relevantCoursework, p));
          }
          if (edu.academicActivities) {
            children.push(makeBulletParagraph(edu.academicActivities, p));
          }
        });
      }
      continue;
    }

    if (sectionKey === 'experience') {
      if (cv.experience.length > 0) {
        children.push(makeSectionHeading('Experience', p));
        cv.experience.forEach((exp) => {
          children.push(
            ...makeEntryHeader(
              exp.role,
              exp.organizationLine,
              exp.dateLabel,
              p,
              exp.titleLinkUrl ?? undefined,
              exp.links,
              exp.linkLayout ?? 'auto',
            ),
          );
          exp.bullets.forEach((bullet) => {
            children.push(makeBulletParagraph(bullet, p));
          });
        });
      }
      continue;
    }

    if (sectionKey === 'projects') {
      if (cv.projects.length > 0) {
        children.push(makeSectionHeading('Projects', p));
        cv.projects.forEach((proj) => {
          const hasStructuredLinks = Boolean(proj.links && proj.links.length > 0);
          const effectiveTitleUrl =
            proj.titleLinkUrl || (isCads && !hasStructuredLinks ? (proj.url ?? undefined) : undefined);
          children.push(
            ...makeEntryHeader(
              proj.titleLine,
              '',
              proj.dateLabel,
              p,
              effectiveTitleUrl,
              proj.links,
              proj.linkLayout ?? 'auto',
            ),
          );
          if (proj.technologies) {
            children.push(makeLabeledParagraph('Technologies', proj.technologies, p));
          }
          if (!isCads && !hasStructuredLinks && proj.url) {
            children.push(makeLinkParagraph('Link', proj.url, p));
          }
          if (!hasStructuredLinks && proj.portfolioUrl && proj.portfolioUrl !== proj.url) {
            children.push(makeLinkParagraph('Repository / Portfolio', proj.portfolioUrl, p));
          }
          proj.bullets.forEach((bullet) => {
            children.push(makeBulletParagraph(bullet, p));
          });
        });
      }
      continue;
    }

    if (sectionKey === 'publications') {
      if (cv.publications.length > 0) {
        children.push(makeSectionHeading('Publications', p));
        if (cv.publicationLinks.length > 0) {
          children.push(makeMultiLinkParagraph(cv.publicationLinks, p));
        }
        cv.publications.forEach((pub) => {
          const citation = formatPublicationCitation(pub);
          const fullBullet = pub.description ? `${citation} ${pub.description}` : citation;
          if (fullBullet) {
            children.push(makeBulletParagraph(fullBullet, p, pub.titleLinkUrl ?? undefined));
          }
          if (pub.links && pub.links.length > 0) {
            children.push(makeMultiLinkParagraph(pub.links, p));
          }
        });
      }
      continue;
    }

    if (sectionKey === 'certificates') {
      if (cv.certificates.length > 0) {
        children.push(makeSectionHeading('Certificates and awards', p));
        cv.certificates.forEach((cert) => {
          const bulletLine = formatCertificateBulletLine(cert);
          const certTitleUrl =
            cert.titleLinkUrl || (isCads ? (cert.credentialUrl ?? undefined) : undefined);
          if (bulletLine) {
            children.push(makeBulletParagraph(bulletLine, p, certTitleUrl));
          }
          if (!isCads && cert.credentialUrl && (!cert.links || cert.links.length === 0)) {
            children.push(makeLinkParagraph('Credential', cert.credentialUrl, p));
          }
          if (cert.links && cert.links.length > 0) {
            children.push(makeMultiLinkParagraph(cert.links, p));
          }
        });
      }
      continue;
    }

    if (sectionKey === 'skills') {
      const hasTech = cv.skills.categories.length > 0 || cv.skills.technical.length > 0;
      const hasCombinedLang = isCads && cv.languages.length > 0;
      const hasCombinedPersonal = isCads && cv.skills.personal.length > 0;
      if (hasTech || hasCombinedLang || hasCombinedPersonal) {
        children.push(makeSectionHeading(isCads ? 'Skills' : 'Technical Skills', p));
        if (isCads) {
          const allTechnical = [
            ...cv.skills.categories.flatMap((c) => c.items),
            ...cv.skills.technical,
          ];
          if (allTechnical.length > 0) {
            children.push(makeLabeledParagraph('Technical', allTechnical.join(', '), p));
          }
        } else if (cv.skills.categories.length > 0) {
          cv.skills.categories.forEach((cat) => {
            const joined = cat.items.join(', ');
            if (cat.name) {
              children.push(makeLabeledParagraph(cat.name, joined, p, '  ', 55));
            } else {
              children.push(makeBodyParagraph(joined, p));
            }
          });
          if (cv.skills.technical.length > 0) {
            children.push(
              makeLabeledParagraph('Additional', cv.skills.technical.join(', '), p, '  ', 55),
            );
          }
        } else if (cv.skills.technical.length > 0) {
          children.push(makeLabeledParagraph('Technical', cv.skills.technical.join(', '), p));
        }
        if (hasCombinedLang) {
          const langText = cv.languages
            .map((l) => (l.proficiency ? `${l.language} (${l.proficiency})` : l.language))
            .join(', ');
          children.push(makeLabeledParagraph('Languages', langText, p));
        }
        if (hasCombinedPersonal) {
          children.push(
            makeLabeledParagraph(
              'Personal',
              cv.skills.personal.map((ps) => ps.name).join(', '),
              p,
            ),
          );
        }
      }
      continue;
    }

    if (sectionKey === 'extracurriculars') {
      if (cv.extracurriculars.length > 0) {
        children.push(makeSectionHeading('Extracurricular Activities', p));
        cv.extracurriculars.forEach((extra) => {
          children.push(
            ...makeEntryHeader(
              extra.role,
              extra.organization,
              extra.dateLabel,
              p,
              extra.titleLinkUrl ?? undefined,
              extra.links,
              extra.linkLayout ?? 'auto',
            ),
          );
          extra.bullets.forEach((bullet) => {
            children.push(makeBulletParagraph(bullet, p));
          });
        });
      }
      continue;
    }

    if (sectionKey === 'languages') {
      if (cv.languages.length > 0) {
        children.push(makeSectionHeading('Languages', p));
        const langText = cv.languages
          .map((l) => (l.proficiency ? `${l.language} (${l.proficiency})` : l.language))
          .join(' | ');
        children.push(makeBodyParagraph(langText, p));
      }
      continue;
    }

    const custom = customById.get(sectionKey);
    if (custom && custom.entries.length > 0) {
      children.push(makeSectionHeading(custom.title, p));
      if (custom.sectionLinks && custom.sectionLinks.length > 0) {
        children.push(makeMultiLinkParagraph(custom.sectionLinks, p));
      }
      custom.entries.forEach((entry) => {
        if (entry.heading || entry.subheading || entry.date) {
          children.push(
            ...makeEntryHeader(
              entry.heading,
              entry.subheading,
              entry.date,
              p,
              entry.titleLinkUrl ?? undefined,
              entry.links,
              entry.linkLayout ?? 'auto',
            ),
          );
        } else if (entry.links && entry.links.length > 0) {
          children.push(makeMultiLinkParagraph(entry.links, p));
        }
        entry.bullets.forEach((bullet) => {
          children.push(makeBulletParagraph(bullet, p));
        });
      });
    }
  }

  return new Document({
    creator: 'ATS CV Builder',
    title: cv.contact.fullName ? `${cv.contact.fullName} — CV` : 'Student CV',
    description: 'ATS-friendly student CV generated locally in the browser.',
    styles: {
      default: {
        document: {
          run: {
            font: p.fontFamily,
            size: p.bodyHalfPt,
            color: p.text,
          },
        },
      },
    },
    sections: [
      {
        properties: {
          page: {
            size: {
              width: PAGE_WIDTH_TWIP,
              height: PAGE_HEIGHT_TWIP,
            },
            margin: {
              top: p.marginTwip,
              right: p.marginTwip,
              bottom: p.marginTwip,
              left: p.marginTwip,
            },
          },
        },
        children,
      },
    ],
  });
}

export async function generateDocxBytes(cv: NormalizedCV): Promise<Uint8Array> {
  const doc = buildDocxDocument(cv);
  const buffer = await Packer.toArrayBuffer(doc);
  return new Uint8Array(buffer);
}

export async function generateDocxBlob(cv: NormalizedCV): Promise<Blob> {
  const bytes = await generateDocxBytes(cv);
  return new Blob([bytes.buffer as ArrayBuffer], {
    type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  });
}
