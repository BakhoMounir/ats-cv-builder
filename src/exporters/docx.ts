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
import type { NormalizedCV } from '../model/types';

const FONT_FAMILY = 'Calibri';
const COLOR_HEADING_INK = '102433';
const COLOR_TEXT = '1F2937';
const COLOR_MUTED = '526473';
const COLOR_ACCENT = '0F6E66';
const COLOR_LINK = '0F6E66';
const COLOR_RULE = 'A8C9C6';

// A4 portrait: 210mm x 297mm, margins 15mm L/R -> 180mm content width
const PAGE_WIDTH_TWIP = convertMillimetersToTwip(210);
const PAGE_HEIGHT_TWIP = convertMillimetersToTwip(297);
const MARGIN_X_TWIP = convertMillimetersToTwip(15);
const MARGIN_Y_TWIP = convertMillimetersToTwip(14);
const CONTENT_WIDTH_TWIP = convertMillimetersToTwip(180);

function makeSectionHeading(title: string): Paragraph {
  return new Paragraph({
    heading: HeadingLevel.HEADING_2,
    keepNext: true,
    spacing: { before: 190, after: 85 },
    border: {
      bottom: {
        color: COLOR_RULE,
        space: 2,
        style: BorderStyle.SINGLE,
        size: 6,
      },
    },
    children: [
      new TextRun({
        text: title.toUpperCase(),
        bold: true,
        font: FONT_FAMILY,
        size: 20, // 10pt
        color: COLOR_ACCENT,
      }),
    ],
  });
}

function makeEntryHeader(titlePart: string, orgPart: string, datePart: string): Paragraph {
  const children: TextRun[] = [];
  if (titlePart) {
    children.push(
      new TextRun({
        text: titlePart,
        bold: true,
        font: FONT_FAMILY,
        size: 20, // 10pt
        color: COLOR_HEADING_INK,
      }),
    );
  }
  if (titlePart && orgPart) {
    children.push(
      new TextRun({
        text: ' — ',
        font: FONT_FAMILY,
        size: 20,
        color: COLOR_TEXT,
      }),
    );
  }
  if (orgPart) {
    children.push(
      new TextRun({
        text: orgPart,
        font: FONT_FAMILY,
        size: 20,
        color: COLOR_TEXT,
      }),
    );
  }
  if (datePart) {
    children.push(
      new TextRun({
        text: `\t${datePart}`,
        font: FONT_FAMILY,
        size: 18.5,
        color: COLOR_MUTED,
      }),
    );
  }

  return new Paragraph({
    keepNext: true,
    spacing: { before: 80, after: 30 },
    tabStops: [
      {
        type: TabStopType.RIGHT,
        position: CONTENT_WIDTH_TWIP,
      },
    ],
    children,
  });
}

function makeBodyParagraph(text: string, color = COLOR_TEXT): Paragraph {
  return new Paragraph({
    alignment: AlignmentType.JUSTIFIED,
    spacing: { before: 0, after: 40 },
    children: [
      new TextRun({
        text,
        font: FONT_FAMILY,
        size: 19.5,
        color,
      }),
    ],
  });
}

function makeLabeledParagraph(
  label: string,
  value: string,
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
        font: FONT_FAMILY,
        size: 19.5,
        color: COLOR_TEXT,
      }),
      new TextRun({
        text: value,
        font: FONT_FAMILY,
        size: 19.5,
        color: COLOR_TEXT,
      }),
    ],
  });
}

function makeLinkParagraph(label: string, url: string): Paragraph {
  return new Paragraph({
    spacing: { before: 0, after: 40 },
    children: [
      new TextRun({
        text: `${label}: `,
        font: FONT_FAMILY,
        size: 19.5,
        color: COLOR_TEXT,
      }),
      new ExternalHyperlink({
        link: url,
        children: [
          new TextRun({
            text: url,
            font: FONT_FAMILY,
            size: 19.5,
            color: COLOR_LINK,
            underline: {},
          }),
        ],
      }),
    ],
  });
}

function makeBulletParagraph(text: string): Paragraph {
  return new Paragraph({
    alignment: AlignmentType.JUSTIFIED,
    bullet: { level: 0 },
    spacing: { before: 0, after: 30 },
    children: [
      new TextRun({
        text,
        font: FONT_FAMILY,
        size: 19.5,
        color: COLOR_TEXT,
      }),
    ],
  });
}

export function buildDocxDocument(cv: NormalizedCV): Document {
  const children: Paragraph[] = [];

  // 1. Contact Header (Left-aligned modern style, in main document body — no header/footer or tables)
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
            font: FONT_FAMILY,
            size: 40, // 20pt
            color: COLOR_HEADING_INK,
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
            font: FONT_FAMILY,
            size: 22, // 11pt
            color: COLOR_ACCENT,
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
            font: FONT_FAMILY,
            size: 18.5,
            color: COLOR_TEXT,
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
            font: FONT_FAMILY,
            size: 18.5,
            color: COLOR_MUTED,
          }),
        );
      }
      linkRuns.push(
        new TextRun({
          text: `${link.label}: `,
          font: FONT_FAMILY,
          size: 18.5,
          color: COLOR_MUTED,
        }),
      );
      linkRuns.push(
        new ExternalHyperlink({
          link: link.url,
          children: [
            new TextRun({
              text: link.text,
              font: FONT_FAMILY,
              size: 18.5,
              color: COLOR_LINK,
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
        children.push(makeSectionHeading('Career Objective'));
        children.push(makeBodyParagraph(cv.objective));
      }
      continue;
    }

    if (sectionKey === 'education') {
      if (cv.education.length > 0) {
        children.push(makeSectionHeading('Education'));
        cv.education.forEach((edu) => {
          children.push(makeEntryHeader(edu.degreeName, edu.universityName, edu.dateLabel));
          if (edu.gpaText) {
            children.push(makeBodyParagraph(edu.gpaText));
          }
          if (edu.relevantCoursework) {
            children.push(makeLabeledParagraph('Relevant Coursework', edu.relevantCoursework));
          }
          if (edu.academicActivities) {
            children.push(makeLabeledParagraph('Academic Activities', edu.academicActivities));
          }
        });
      }
      continue;
    }

    if (sectionKey === 'experience') {
      if (cv.experience.length > 0) {
        children.push(makeSectionHeading('Experience'));
        cv.experience.forEach((exp) => {
          children.push(makeEntryHeader(exp.role, exp.organizationLine, exp.dateLabel));
          exp.bullets.forEach((bullet) => {
            children.push(makeBulletParagraph(bullet));
          });
        });
      }
      continue;
    }

    if (sectionKey === 'projects') {
      if (cv.projects.length > 0) {
        children.push(makeSectionHeading('Projects'));
        cv.projects.forEach((proj) => {
          children.push(makeEntryHeader(proj.titleLine, '', proj.dateLabel));
          if (proj.technologies) {
            children.push(makeLabeledParagraph('Technologies', proj.technologies));
          }
          if (proj.url) {
            children.push(makeLinkParagraph('Link', proj.url));
          }
          proj.bullets.forEach((bullet) => {
            children.push(makeBulletParagraph(bullet));
          });
        });
      }
      continue;
    }

    if (sectionKey === 'certificates') {
      if (cv.certificates.length > 0) {
        children.push(makeSectionHeading('Certificates and Awards'));
        cv.certificates.forEach((cert) => {
          children.push(makeEntryHeader(cert.titleLine, cert.organization, cert.year));
          if (cert.detail) {
            children.push(makeBodyParagraph(cert.detail, COLOR_MUTED));
          }
          if (cert.credentialUrl) {
            children.push(makeLinkParagraph('Credential', cert.credentialUrl));
          }
        });
      }
      continue;
    }

    if (sectionKey === 'skills') {
      if (cv.skills.categories.length > 0 || cv.skills.technical.length > 0) {
        children.push(makeSectionHeading('Technical Skills'));
        if (cv.skills.categories.length > 0) {
          cv.skills.categories.forEach((cat) => {
            const joined = cat.items.join(', ');
            if (cat.name) {
              children.push(makeLabeledParagraph(cat.name, joined, '  ', 55));
            } else {
              children.push(makeBodyParagraph(joined));
            }
          });
          if (cv.skills.technical.length > 0) {
            children.push(makeLabeledParagraph('Additional', cv.skills.technical.join(', '), '  ', 55));
          }
        } else {
          children.push(makeLabeledParagraph('Technical Skills', cv.skills.technical.join(', ')));
        }
      }
      continue;
    }

    if (sectionKey === 'extracurriculars') {
      if (cv.extracurriculars.length > 0) {
        children.push(makeSectionHeading('Extracurricular Activities'));
        cv.extracurriculars.forEach((extra) => {
          children.push(makeEntryHeader(extra.role, extra.organization, extra.dateLabel));
          extra.bullets.forEach((bullet) => {
            children.push(makeBulletParagraph(bullet));
          });
        });
      }
      continue;
    }

    if (sectionKey === 'languages') {
      if (cv.languages.length > 0) {
        children.push(makeSectionHeading('Languages'));
        const langText = cv.languages
          .map((l) => (l.proficiency ? `${l.language} (${l.proficiency})` : l.language))
          .join(' | ');
        children.push(makeBodyParagraph(langText));
      }
      continue;
    }

    const custom = customById.get(sectionKey);
    if (custom && custom.entries.length > 0) {
      children.push(makeSectionHeading(custom.title));
      custom.entries.forEach((entry) => {
        if (entry.heading || entry.subheading || entry.date) {
          children.push(makeEntryHeader(entry.heading, entry.subheading, entry.date));
        }
        entry.bullets.forEach((bullet) => {
          children.push(makeBulletParagraph(bullet));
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
            font: FONT_FAMILY,
            size: 19.5,
            color: COLOR_TEXT,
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
              top: MARGIN_Y_TWIP,
              right: MARGIN_X_TWIP,
              bottom: MARGIN_Y_TWIP,
              left: MARGIN_X_TWIP,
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
