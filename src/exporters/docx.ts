import {
  AlignmentType,
  BorderStyle,
  Document,
  ExternalHyperlink,
  HeadingLevel,
  LineRuleType,
  Packer,
  Paragraph,
  TabStopType,
  TextRun,
  convertMillimetersToTwip,
} from 'docx';
import { A4_HEIGHT_MM, A4_WIDTH_MM, resolveLayoutTokens } from '../model/layoutTokens';
import {
  formatCertificateBulletLine,
  splitAuthorsWithCandidateBold,
} from '../model/normalize';
import type { LinkLayout, NormalizedCV, NormalizedLink } from '../model/types';

const PAGE_WIDTH_TWIP = convertMillimetersToTwip(A4_WIDTH_MM);
const PAGE_HEIGHT_TWIP = convertMillimetersToTwip(A4_HEIGHT_MM);

interface DocxPalette {
  fontFamily: string;
  bodyHalfPt: number;
  headingHalfPt: number;
  nameHalfPt: number;
  roleHalfPt: number;
  contactHalfPt: number;
  marginVerticalTwip: number;
  marginHorizontalTwip: number;
  contentWidthTwip: number;
  sectionBeforeTwip: number;
  sectionAfterTwip: number;
  entryGapTwip: number;
  lineHeightTwip: number;
  bulletGapTwip: number;
  headingInk: string;
  text: string;
  muted: string;
  accent: string;
  link: string;
  rule: string;
}

function resolveDocxPalette(cv: NormalizedCV, atsPlainDocx = false): DocxPalette {
  const t = resolveLayoutTokens(cv.cvMode, cv.typography, { atsPlainDocx });
  // Compensate slightly (~0.8mm) for OOXML Heading2 border + list geometry so Word/LibreOffice
  // pagination matches the authoritative A4 PDF without shrinking font size or clipping.
  const docxMarginVerticalMm = t.isCads && t.bodyPt <= 11 ? Math.max(10.5, t.marginVerticalMm - 0.8) : t.marginVerticalMm;
  return {
    fontFamily: t.fontFamily,
    bodyHalfPt: Math.round(t.bodyPt * 2),
    headingHalfPt: Math.round(t.sectionHeadingPt * 2),
    nameHalfPt: Math.round(t.namePt * 2),
    roleHalfPt: Math.round(t.rolePt * 2),
    contactHalfPt: Math.round(t.contactPt * 2),
    marginVerticalTwip: convertMillimetersToTwip(docxMarginVerticalMm),
    marginHorizontalTwip: convertMillimetersToTwip(t.marginHorizontalMm),
    contentWidthTwip: convertMillimetersToTwip(A4_WIDTH_MM - t.marginHorizontalMm * 2),
    sectionBeforeTwip: Math.round(Math.max(2.5, t.sectionBeforePt - 0.6) * 20),
    sectionAfterTwip: Math.round(t.sectionAfterPt * 20),
    entryGapTwip: Math.round(t.entryGapPt * 20),
    lineHeightTwip: Math.round(t.lineHeightBodyPt * 20),
    bulletGapTwip: Math.round(t.bulletGapPt * 20),
    headingInk: t.colors.headingHex,
    text: t.colors.bodyHex,
    muted: t.colors.mutedHex,
    accent: t.colors.accentHex,
    link: t.colors.linkHex,
    rule: t.colors.ruleHex,
  };
}

function makeSectionHeading(title: string, p: DocxPalette): Paragraph {
  return new Paragraph({
    heading: HeadingLevel.HEADING_2,
    keepNext: true,
    spacing: {
      before: p.sectionBeforeTwip,
      after: 10,
      line: Math.round(p.headingHalfPt * 10.2),
      lineRule: LineRuleType.AT_LEAST,
    },
    border: {
      bottom: {
        color: p.rule,
        space: 1,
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
    spacing: { before: 0, after: 30 },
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
  isFirstInSection = false,
): Paragraph[] {
  const children: Array<TextRun | ExternalHyperlink> = [];
  if (titlePart) {
    const titleRun = new TextRun({
      text: titlePart,
      bold: true,
      font: p.fontFamily,
      size: p.bodyHalfPt,
      color: titleUrl ? p.link : p.text,
      ...(titleUrl ? { underline: {} } : {}),
    });
    children.push(
      titleUrl ? new ExternalHyperlink({ link: titleUrl, children: [titleRun] }) : titleRun,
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
  const renderInline =
    hasLinks && (linkLayout === 'inline' || (linkLayout === 'auto' && combinedLen <= 78));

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
        size: p.bodyHalfPt,
        color: p.text,
      }),
    );
  }

  const paragraphs: Paragraph[] = [
    new Paragraph({
      keepNext: true,
      spacing: {
        before: isFirstInSection ? 0 : p.entryGapTwip,
        after: 0,
        line: p.lineHeightTwip,
        lineRule: LineRuleType.EXACT,
      },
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

function makeItalicSubLine(
  italicPart: string,
  regularSuffix: string,
  p: DocxPalette,
): Paragraph {
  const runs: TextRun[] = [];
  if (italicPart) {
    runs.push(
      new TextRun({
        text: italicPart,
        italics: true,
        font: p.fontFamily,
        size: p.bodyHalfPt,
        color: p.text,
      }),
    );
  }
  if (italicPart && regularSuffix) {
    runs.push(
      new TextRun({
        text: ' | ',
        font: p.fontFamily,
        size: p.bodyHalfPt,
        color: p.text,
      }),
    );
  }
  if (regularSuffix) {
    runs.push(
      new TextRun({
        text: regularSuffix,
        font: p.fontFamily,
        size: p.bodyHalfPt,
        color: p.text,
      }),
    );
  }
  return new Paragraph({
    keepNext: true,
    spacing: { before: 0, after: 0, line: p.lineHeightTwip, lineRule: LineRuleType.EXACT },
    children: runs,
  });
}

function makeBodyParagraph(text: string, p: DocxPalette, color?: string): Paragraph {
  return new Paragraph({
    spacing: { before: 0, after: 0, line: p.lineHeightTwip, lineRule: LineRuleType.EXACT },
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
  _afterSpacing = 30,
  asBullet = false,
): Paragraph {
  void _afterSpacing;
  return new Paragraph({
    ...(asBullet ? { bullet: { level: 0 }, indent: { left: 280, hanging: 180 } } : {}),
    spacing: { before: 0, after: 0, line: p.lineHeightTwip, lineRule: LineRuleType.EXACT },
    children: [
      new TextRun({
        text: `${label}${separator}`,
        bold: true,
        font: p.fontFamily,
        size: p.bodyHalfPt,
        color: p.text,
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
    spacing: { before: 0, after: 30 },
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
    bullet: { level: 0 },
    indent: { left: 280, hanging: 180 },
    spacing: { before: 0, after: 0, line: p.lineHeightTwip, lineRule: LineRuleType.EXACT },
    children: [url ? new ExternalHyperlink({ link: url, children: [run] }) : run],
  });
}

function makePublicationBulletParagraph(
  pub: NormalizedCV['publications'][number],
  candidateFullName: string,
  p: DocxPalette,
): Paragraph {
  const children: Array<TextRun | ExternalHyperlink> = [];
  if (pub.authors) {
    const authText = pub.authors.endsWith('.') ? pub.authors : `${pub.authors}.`;
    for (const seg of splitAuthorsWithCandidateBold(authText, candidateFullName)) {
      children.push(
        new TextRun({
          text: seg.text,
          bold: seg.bold,
          font: p.fontFamily,
          size: p.bodyHalfPt,
          color: p.text,
        }),
      );
    }
    children.push(
      new TextRun({
        text: ' ',
        font: p.fontFamily,
        size: p.bodyHalfPt,
        color: p.text,
      }),
    );
  }
  const titleText = pub.displayTitle || pub.title;
  if (titleText) {
    const formattedTitle = titleText.endsWith('.') ? `${titleText} ` : `${titleText}. `;
    const titleRun = new TextRun({
      text: formattedTitle,
      font: p.fontFamily,
      size: p.bodyHalfPt,
      color: pub.titleLinkUrl ? p.link : p.text,
      ...(pub.titleLinkUrl ? { underline: {} } : {}),
    });
    children.push(
      pub.titleLinkUrl
        ? new ExternalHyperlink({ link: pub.titleLinkUrl, children: [titleRun] })
        : titleRun,
    );
  }
  const venueDate = [pub.venue, pub.date && !pub.venue.includes(pub.date) ? pub.date : '']
    .filter(Boolean)
    .join(', ');
  if (venueDate) {
    children.push(
      new TextRun({
        text: venueDate.endsWith('.') ? venueDate : `${venueDate}.`,
        font: p.fontFamily,
        size: p.bodyHalfPt,
        color: p.text,
      }),
    );
  }
  if (pub.description) {
    children.push(
      new TextRun({
        text: ` ${pub.description}`,
        font: p.fontFamily,
        size: p.bodyHalfPt,
        color: p.text,
      }),
    );
  }
  return new Paragraph({
    bullet: { level: 0 },
    indent: { left: 280, hanging: 180 },
    spacing: { before: 0, after: 0, line: p.lineHeightTwip, lineRule: LineRuleType.EXACT },
    children,
  });
}

export function buildDocxDocument(
  cv: NormalizedCV,
  options?: { atsPlainDocx?: boolean },
): Document {
  const p = resolveDocxPalette(cv, Boolean(options?.atsPlainDocx));
  const isCads = cv.cvMode === 'cads';
  const headerAlign = isCads ? AlignmentType.CENTER : AlignmentType.LEFT;
  const children: Paragraph[] = [];

  // 1. Contact Header (Centered in CADS mode, in main document body)
  if (cv.contact.fullName) {
    children.push(
      new Paragraph({
        heading: HeadingLevel.HEADING_1,
        alignment: headerAlign,
        spacing: {
          before: 0,
          after: 10,
          line: Math.round(p.nameHalfPt * 10.8),
          lineRule: LineRuleType.AT_LEAST,
        },
        children: [
          new TextRun({
            text: isCads ? cv.contact.fullName.toUpperCase() : cv.contact.fullName,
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
        alignment: headerAlign,
        spacing: {
          before: 0,
          after: 10,
          line: Math.round(p.roleHalfPt * 10.8),
          lineRule: LineRuleType.AT_LEAST,
        },
        children: [
          new TextRun({
            text: cv.contact.targetRole,
            bold: true,
            font: p.fontFamily,
            size: p.roleHalfPt,
            color: isCads ? p.text : p.accent,
          }),
        ],
      }),
    );
  }

  const contactDetails = [
    cv.contact.location,
    cv.contact.phone,
    cv.contact.email,
  ].filter(Boolean);
  if (contactDetails.length > 0) {
    children.push(
      new Paragraph({
        alignment: headerAlign,
        spacing: {
          before: 0,
          after: 10,
          line: Math.round(p.contactHalfPt * 11),
          lineRule: LineRuleType.AT_LEAST,
        },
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
        alignment: headerAlign,
        spacing: {
          before: 0,
          after: 20,
          line: Math.round(p.contactHalfPt * 11),
          lineRule: LineRuleType.AT_LEAST,
        },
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
        cv.education.forEach((edu, idx) => {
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
                idx === 0,
              ),
            );
            if (edu.universityName || edu.gpaText) {
              children.push(makeItalicSubLine(edu.universityName, edu.gpaText ?? '', p));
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
                idx === 0,
              ),
            );
            if (edu.gpaText) {
              children.push(makeBodyParagraph(edu.gpaText, p));
            }
          }
          if (edu.relevantCoursework) {
            children.push(makeLabeledParagraph('Coursework', edu.relevantCoursework, p, ': ', 25, isCads));
          }
          if (edu.academicActivities) {
            const isActivitiesLabeled =
              isCads && !/^completed\b/i.test(edu.academicActivities) && idx === 0;
            children.push(
              isActivitiesLabeled
                ? makeLabeledParagraph('Activities', edu.academicActivities, p, ': ', 25, true)
                : makeBulletParagraph(edu.academicActivities, p),
            );
          }
        });
      }
      continue;
    }

    if (sectionKey === 'experience') {
      if (cv.experience.length > 0) {
        children.push(makeSectionHeading('Experience', p));
        cv.experience.forEach((exp, idx) => {
          const inlineRemote = isCads && !exp.organization && exp.location;
          const headerTitle = inlineRemote ? `${exp.role} | ${exp.location}` : exp.role;
          children.push(
            ...makeEntryHeader(
              headerTitle,
              isCads ? '' : exp.organizationLine,
              exp.dateLabel,
              p,
              exp.titleLinkUrl ?? undefined,
              exp.links,
              exp.linkLayout ?? 'auto',
              idx === 0,
            ),
          );
          if (isCads && !inlineRemote && exp.organizationLine) {
            children.push(makeItalicSubLine(exp.organizationLine, '', p));
          }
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
        cv.projects.forEach((proj, idx) => {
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
              idx === 0,
            ),
          );
          if (!isCads && proj.technologies) {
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
          children.push(makePublicationBulletParagraph(pub, cv.contact.fullName, p));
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
              children.push(makeLabeledParagraph(cat.name, joined, p, '  ', 45));
            } else {
              children.push(makeBodyParagraph(joined, p));
            }
          });
          if (cv.skills.technical.length > 0) {
            children.push(
              makeLabeledParagraph('Additional', cv.skills.technical.join(', '), p, '  ', 45),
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
        cv.extracurriculars.forEach((extra, idx) => {
          children.push(
            ...makeEntryHeader(
              extra.role,
              extra.organization,
              extra.dateLabel,
              p,
              extra.titleLinkUrl ?? undefined,
              extra.links,
              extra.linkLayout ?? 'auto',
              idx === 0,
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
      custom.entries.forEach((entry, idx) => {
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
              idx === 0,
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
          paragraph: {
            spacing: {
              line: p.lineHeightTwip,
              lineRule: LineRuleType.AT_LEAST,
              before: 0,
              after: 0,
            },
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
              top: p.marginVerticalTwip,
              right: p.marginHorizontalTwip,
              bottom: p.marginVerticalTwip,
              left: p.marginHorizontalTwip,
            },
          },
        },
        children,
      },
    ],
  });
}

export async function generateDocxBytes(
  cv: NormalizedCV,
  options?: { atsPlainDocx?: boolean },
): Promise<Uint8Array> {
  const doc = buildDocxDocument(cv, options);
  const buffer = await Packer.toArrayBuffer(doc);
  return new Uint8Array(buffer);
}

export async function generateDocxBlob(
  cv: NormalizedCV,
  options?: { atsPlainDocx?: boolean },
): Promise<Blob> {
  const bytes = await generateDocxBytes(cv, options);
  return new Blob([bytes.buffer as ArrayBuffer], {
    type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  });
}
