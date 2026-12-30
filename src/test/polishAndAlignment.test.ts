import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import JSZip from 'jszip';
import { PDFDocument, PDFName } from 'pdf-lib';
import { describe, expect, it } from 'vitest';
import { generateDocxBytes } from '../exporters/docx';
import { generateMarkdown } from '../exporters/markdown';
import { generatePdf, type PdfFontBytes } from '../exporters/pdf';
import {
  extractFromDocxBytes,
  extractFromPdfBytes,
  extractFromPlainText,
} from '../importer/extractors';
import {
  applyImportedDraft,
  collectAllProposedEntryIds,
  findDuplicateEntryIds,
} from '../importer/merge';
import { parseExtractedDocument } from '../importer/parser';
import { reviewBulletHeuristic } from '../model/bulletReview';
import { canonicalizeLinkDestination, normalizeLinkList } from '../model/links';
import { resolveLayoutTokens } from '../model/layoutTokens';
import {
  buildCadsFilename,
  normalizeCV,
  splitAuthorsWithCandidateBold,
} from '../model/normalize';
import {
  findRecurringAwardGroups,
  mergeRecurringAwardGroup,
  normalizeSafePunctuationSpacing,
  runProofreadingChecks,
} from '../model/proofread';
import { buildShortenSuggestions } from '../model/shortenAdvice';
import { createEmptyDraft } from '../model/storage';
import type { CVDraft } from '../model/types';
import { validateDraft } from '../model/validation';

const LIBERATION_FONTS: PdfFontBytes = {
  regular: new Uint8Array(
    fs.readFileSync(path.resolve(process.cwd(), 'src/assets/fonts/LiberationSans-Regular.ttf')),
  ),
  bold: new Uint8Array(
    fs.readFileSync(path.resolve(process.cwd(), 'src/assets/fonts/LiberationSans-Bold.ttf')),
  ),
  italic: new Uint8Array(
    fs.readFileSync(path.resolve(process.cwd(), 'src/assets/fonts/LiberationSans-Italic.ttf')),
  ),
};

const CARLITO_FONTS: PdfFontBytes = {
  regular: new Uint8Array(
    fs.readFileSync(path.resolve(process.cwd(), 'src/assets/fonts/Carlito-Regular.ttf')),
  ),
  bold: new Uint8Array(
    fs.readFileSync(path.resolve(process.cwd(), 'src/assets/fonts/Carlito-Bold.ttf')),
  ),
  italic: new Uint8Array(
    fs.readFileSync(path.resolve(process.cwd(), 'src/assets/fonts/Carlito-Italic.ttf')),
  ),
};

/**
 * Anonymized equivalent of a dense 1-page AI/ML Engineer student CV:
 * 1 target role, 3 header links, 3-sentence profile, 2 education entries (incl. summer school),
 * 6 courses, 3 experience entries, 3 projects x 2 bullets, 2 publications, 4 certificates,
 * 3 awards, Technical/Languages/Personal skills, and 8 distinct hyperlink destinations.
 */
function buildAnonymizedReferenceCv(fontFamily: 'Arial' | 'Calibri' = 'Arial'): CVDraft {
  const draft = createEmptyDraft();
  draft.cvMode = 'cads';
  draft.targetPageLimit = 1;
  draft.typography = { bodyFontSizePt: 10.5, fontFamily };
  draft.contact = {
    fullName: 'Youssef Tarek Nabil Mansour',
    targetRole: 'AI/ML Engineer',
    city: 'Cairo',
    country: 'Egypt',
    email: 'youssef.mansour@example.com',
    phone: '+20 100 555 0199',
    linkedinUrl: 'https://www.linkedin.com/in/youssef-mansour',
    githubUrl: '',
    portfolioUrl: '',
    otherLinks: [],
    professionalLinks: [
      {
        id: 'h-li',
        type: 'LinkedIn',
        url: 'https://www.linkedin.com/in/youssef-mansour',
        displayMode: 'short-url',
        visible: true,
        order: 0,
      },
      {
        id: 'h-gh',
        type: 'GitHub',
        url: 'https://github.com/youssefmansour',
        displayMode: 'short-url',
        visible: true,
        order: 1,
      },
      {
        id: 'h-web',
        type: 'Portfolio',
        url: 'https://youssefmansour.github.io',
        displayMode: 'short-url',
        visible: true,
        order: 2,
      },
    ],
  };
  draft.objective.text =
    'Final-year AI and Data Science student ranked second in my department, with international experience at HKUST (Guangzhou). Completed 30+ freelance projects in AI and automation. Published two papers on DistilBERT inference optimization and error detection in dialectal Arabic translations.';
  draft.education = [
    {
      id: 'edu-1',
      degreeName: 'B.Tech. in Artificial Intelligence and Data Science',
      programme: 'AI and Data Science',
      universityName: 'Elsewedy University of Technology (SUTech), Egypt',
      graduationMonth: '06',
      graduationYear: '2027',
      isExpectedGraduation: true,
      gpaStatus: 'include',
      gpaEarned: '4.00',
      gpaScale: '4.30',
      relevantCoursework:
        'Agentic AI, Deep Learning, Machine Learning, Algorithms for Data Science, Data Structures and Algorithms, Probability and Statistics',
      academicActivities:
        'IEEE SUTech AI instructor, ATS CV Builder developer and Python Bootcamp teaching assistant',
    },
    {
      id: 'edu-2',
      degreeName: 'HKUST (Guangzhou) Summer School',
      programme: '',
      universityName: 'Hong Kong University of Science and Technology (Guangzhou), China',
      startMonth: '06',
      startYear: '2026',
      graduationMonth: '08',
      graduationYear: '2026',
      isExpectedGraduation: false,
      gpaStatus: 'unavailable',
      gpaEarned: '',
      gpaScale: '',
      relevantCoursework: '',
      academicActivities:
        'Completed Machine Learning Systems and Theories in Data Science during a seven-week program.',
    },
  ];
  draft.experience = [
    {
      id: 'exp-1',
      role: 'Freelance Data Science, AI and Automation Engineer',
      organization: 'Self-employed',
      location: 'Remote',
      startMonth: '02',
      startYear: '2025',
      endMonth: '',
      endYear: '',
      isPresent: true,
      priority: 'key',
      bullets: [
        'Build predictive models in Python and automate trade execution to reduce manual market monitoring.',
        'Maintain a 5-star rating across 30+ Python and ML projects for 15 clients, including 9 repeat clients.',
      ],
    },
    {
      id: 'exp-2',
      role: 'Data Science Trainee',
      organization: 'Digital Egypt Pioneers Initiative (DEPI), MCIT and IBM',
      location: 'Cairo',
      startMonth: '10',
      startYear: '2024',
      endMonth: '05',
      endYear: '2025',
      isPresent: false,
      priority: 'supporting',
      bullets: [
        'Used Python, SQL and scikit-learn for modeling and forecasting, earning a Top Achiever award.',
        'Completed five freelance projects during DEPI while training in client communication.',
      ],
    },
    {
      id: 'exp-3',
      role: 'Point-of-Sale Installation Intern',
      organization: 'Advanced Computer Technology (ACT)',
      location: 'Giza',
      startMonth: '07',
      startYear: '2024',
      endMonth: '08',
      endYear: '2024',
      isPresent: false,
      priority: 'supporting',
      bullets: [
        'Installed and configured Oracle Simphony POS terminals and resolved hardware and software issues.',
      ],
    },
  ];
  draft.projects = [
    {
      id: 'proj-1',
      title: 'CloudPilot',
      projectType: 'Graduation project',
      completionMonth: '',
      completionYear: '',
      isInProgress: true,
      technologies: 'AWS Deployment Planning',
      url: 'https://github.com/youssefmansour/cloudpilot',
      bullets: [
        'Built a Python and LangGraph pipeline to analyze repositories and generate AWS deployment plans.',
        'Cut LLM calls by 87.8% through selective routing while maintaining 0.9796 micro-F1 across 180 cases.',
      ],
    },
    {
      id: 'proj-2',
      title: 'Enterprise Policy Assistant',
      projectType: 'Personal project',
      completionMonth: '',
      completionYear: '2026',
      isInProgress: false,
      technologies: 'Arabic and English',
      url: 'https://github.com/youssefmansour/policy-assistant',
      bullets: [
        'Built a three-agent system with OpenAI Agents SDK, Groq, FastMCP and PostgreSQL. It passed all 14 tests and produced no fabricated citations in adversarial testing.',
        'Improved Hit@5 from 58% to 74% using fixed hybrid retrieval weights across 50 queries.',
      ],
    },
    {
      id: 'proj-3',
      title: 'EuroSAT Land-Cover Classification',
      projectType: 'Coursework',
      completionMonth: '',
      completionYear: '2026',
      isInProgress: false,
      technologies: 'PyTorch and scikit-learn',
      url: 'https://github.com/youssefmansour/eurosat-classification',
      bullets: [
        'Achieved a test macro-F1 of 0.9613 with DINOv2 versus 0.7467 with handcrafted features.',
        'Analyzed 61 model disagreements and reproduced scikit-learn’s validation predictions in NumPy.',
      ],
    },
  ];
  draft.publications = [
    {
      id: 'pub-1',
      authors: 'Y. Mansour et al.',
      title: 'Batch-Conditional Gains of Dynamic INT8 Quantization for DistilBERT Inference on a Multi-Core CPU',
      shortTitle: 'Dynamic INT8 Quantization for DistilBERT Inference',
      venue: 'ICAAD 2026, pp. 158–162',
      date: '2026',
      description: '',
      visible: true,
      links: [
        {
          id: 'pub-1-link',
          type: 'Paper',
          url: 'https://doi.org/10.1000/icaad-2026-int8',
          displayMode: 'linked-title',
          visible: true,
          order: 0,
        },
      ],
    },
    {
      id: 'pub-2',
      authors: 'M. Francies, Y. Mansour et al.',
      title: 'REGLAT at AlexandriaX-2026: Two-Stage Multi-Encoder Framework for Dialectal Arabic MT Error Detection',
      shortTitle: 'REGLAT for Dialectal Arabic MT Error Detection',
      venue: 'ArabicNLP 2026, pp. 842–847',
      date: '2026',
      description: '',
      visible: true,
      links: [
        {
          id: 'pub-2-link',
          type: 'ACL Anthology',
          url: 'https://aclanthology.org/2026.arabicnlp-1.842',
          displayMode: 'linked-title',
          visible: true,
          order: 0,
        },
      ],
    },
  ];
  draft.certificates = [
    { id: 'c1', category: 'Professional certification', name: 'IBM RAG and Agentic AI Specialization', organization: 'Coursera', month: '12', year: '2026', credentialUrl: '', detail: '' },
    { id: 'c2', category: 'Course certificate', name: 'Deep Learning Specialization', organization: 'DeepLearning.AI', month: '12', year: '2026', credentialUrl: '', detail: '' },
    { id: 'c3', category: 'Course certificate', name: 'Machine Learning Specialization', organization: 'Stanford Online and DeepLearning.AI', month: '12', year: '2026', credentialUrl: '', detail: '' },
    { id: 'c4', category: 'Course certificate', name: 'Natural Language Processing Specialization', organization: 'Coursera', month: '12', year: '2026', credentialUrl: '', detail: '' },
    { id: 'a1', category: 'Scholarship', name: 'HKUST(GZ) Summer School Scholarship', organization: 'SUTech', month: '', year: '2026', credentialUrl: '', detail: 'One of two selected from 1,000+ students' },
    { id: 'a2', category: "Dean's List", name: "Dean's List", organization: 'SUTech', month: '', year: '2026', credentialUrl: '', detail: 'Apr 2026 and Apr 2025' },
    { id: 'a3', category: 'Scholarship', name: 'Full Merit Scholarship', organization: 'SUTech', month: '10', year: '2023', credentialUrl: '', detail: 'Four years of full tuition' },
  ];
  draft.skills = {
    technical: [
      'Python', 'SQL', 'PyTorch', 'scikit-learn', 'pandas', 'NumPy', 'Hugging Face Transformers',
      'NLP', 'INT8 quantization', 'retrieval-augmented generation (RAG)', 'LangGraph',
      'PostgreSQL', 'FastAPI', 'Docker', 'Git', 'Linux',
    ],
    categories: [],
    personal: [
      { id: 'p1', name: 'Analytical thinking' },
      { id: 'p2', name: 'problem-solving' },
      { id: 'p3', name: 'teamwork' },
    ],
  };
  draft.languages = [
    { id: 'l1', language: 'Arabic', proficiency: 'Native' },
    { id: 'l2', language: 'English', proficiency: 'CEFR C1' },
  ];
  return draft;
}

describe('Final CADS Production Polish & Regression Verification', () => {
  it('clamps legacy 10pt to 10.5pt in CADS mode and uses Navy #1F3A5F layout tokens', () => {
    const tokens = resolveLayoutTokens('cads', { bodyFontSizePt: 10, fontFamily: 'Arial' });
    expect(tokens.bodyPt).toBe(10.5);
    expect(tokens.colors.accentHex).toBe('1F3A5F');
    expect(tokens.namePt).toBeGreaterThanOrEqual(18);
    expect(tokens.namePt).toBeLessThanOrEqual(19);
  });

  it('recognizes specialized technologies & qualitative outcomes without false-positive digit hits', () => {
    const simphony = reviewBulletHeuristic(
      'Installed and configured Oracle Simphony POS terminals and resolved hardware and software issues.',
    );
    expect(simphony.hasStrongActionVerb).toBe(true);
    expect(simphony.hasToolOrMethod).toBe(true);
    expect(simphony.hasObservableResult).toBe(true);
    expect(simphony.level).toBe('strong');

    const policyAgent = reviewBulletHeuristic(
      'Built a three-agent system with OpenAI Agents SDK, Groq, FastMCP and PostgreSQL. It passed all 14 tests and produced no fabricated citations.',
    );
    expect(policyAgent.hasToolOrMethod).toBe(true);
    expect(policyAgent.hasObservableResult).toBe(true);
    expect(policyAgent.level).toBe('strong');

    const qualitative = reviewBulletHeuristic(
      'Analyzed model disagreements and reproduced validation predictions in NumPy.',
    );
    expect(qualitative.hasToolOrMethod).toBe(true);
    expect(qualitative.hasObservableResult).toBe(true);

    // Year / version / model name containing digits must NOT falsely count as measurable result
    const yearOnly = reviewBulletHeuristic('Studied DINOv2 in CS301 during 2026 using Python 3.12.');
    expect(yearOnly.hasQuantitativeEvidence).toBe(false);
    expect(yearOnly.hasObservableResult).toBe(false);
  });

  it('detects punctuation spacing, near-duplicate skills, repeated words, and recurring awards', () => {
    expect(normalizeSafePunctuationSpacing('Agentic AI ,Deep Learning')).toBe(
      'Agentic AI, Deep Learning',
    );

    const draft = buildAnonymizedReferenceCv();
    draft.skills.technical.push('python', 'Agentic AI ,Deep Learning');
    draft.skills.personal?.push({ id: 'p-typo', name: 'Anaytical Thinking' });
    draft.objective.text = 'Built the the pipeline in Python.';
    draft.certificates.push({
      id: 'a2-dup',
      category: "Dean's List",
      name: "Dean's List",
      organization: 'SUTech',
      month: '04',
      year: '2025',
      credentialUrl: '',
      detail: '',
    });

    const issues = runProofreadingChecks(draft);
    expect(issues.some((i) => i.category === 'duplicate_skill')).toBe(true);
    expect(issues.some((i) => i.category === 'near_duplicate_skill')).toBe(true);
    expect(issues.some((i) => i.category === 'punctuation_spacing')).toBe(true);
    expect(issues.some((i) => i.category === 'repeated_word')).toBe(true);
    expect(issues.some((i) => i.category === 'recurring_award')).toBe(true);

    const groups = findRecurringAwardGroups(draft.certificates);
    expect(groups).toHaveLength(1);
    const merged = mergeRecurringAwardGroup(draft.certificates, groups[0]);
    expect(merged.length).toBe(draft.certificates.length - 1);

    const shorten = buildShortenSuggestions(draft, normalizeCV(draft), [], 2, 1);
    expect(shorten.some((s) => s.id.startsWith('merge-award-'))).toBe(true);
  });

  it('selectively bolds the candidate name in publication author lists', () => {
    const segs = splitAuthorsWithCandidateBold(
      'M. Francies, Y. Mansour et al.',
      'Youssef Tarek Nabil Mansour',
    );
    expect(segs.some((s) => s.bold && s.text.includes('Y. Mansour'))).toBe(true);
    expect(segs.some((s) => !s.bold && s.text.includes('M. Francies'))).toBe(true);
  });

  it('exports the dense anonymized reference CV on 1 A4 page at 10.5pt (Arial & Calibri) with all 8 hyperlinks preserved', async () => {
    const expectedUrls = [
      'https://www.linkedin.com/in/youssef-mansour',
      'https://github.com/youssefmansour',
      'https://youssefmansour.github.io',
      'https://github.com/youssefmansour/cloudpilot',
      'https://github.com/youssefmansour/policy-assistant',
      'https://github.com/youssefmansour/eurosat-classification',
      'https://doi.org/10.1000/icaad-2026-int8',
      'https://aclanthology.org/2026.arabicnlp-1.842',
    ];

    for (const [family, fonts] of [
      ['Arial', LIBERATION_FONTS],
      ['Calibri', CARLITO_FONTS],
    ] as const) {
      const draft = buildAnonymizedReferenceCv(family);
      expect(validateDraft(draft)).toEqual([]);
      const cv = normalizeCV(draft);
      expect(buildCadsFilename(cv, 'pdf')).toBe('Youssef_Mansour_AI_ML_Engineer_CV.pdf');
      expect(cv.education[1].dateLabel).toBe('Jun – Aug 2026');

      const pdfRes = await generatePdf(cv, fonts);
      expect(pdfRes.pageCount).toBe(1);

      // Inspect actual PDF URI link annotations
      const parsedPdf = await PDFDocument.load(pdfRes.bytes);
      const page0 = parsedPdf.getPage(0);
      const annots = page0.node.Annots();
      expect(annots).toBeDefined();
      const pdfUris: string[] = [];
      if (annots) {
        for (let i = 0; i < annots.size(); i += 1) {
          const annotDict = parsedPdf.context.lookup(annots.get(i));
          const action = (annotDict as { lookup?: (k: PDFName) => unknown })?.lookup?.(
            PDFName.of('A'),
          );
          const uriObj = (action as { lookup?: (k: PDFName) => { decodeText?: () => string } })?.lookup?.(
            PDFName.of('URI'),
          );
          if (uriObj?.decodeText) {
            pdfUris.push(uriObj.decodeText());
          }
        }
      }
      for (const u of expectedUrls) {
        expect(pdfUris).toContain(u);
      }

      // Inspect Standard Word & ATS Word (.docx) relationships and formatting
      for (const atsPlainDocx of [false, true]) {
        const docxBytes = await generateDocxBytes(cv, { atsPlainDocx });
        const zip = await JSZip.loadAsync(docxBytes);
        const relsXml = await zip.file('word/_rels/document.xml.rels')!.async('string');
        const docXml = await zip.file('word/document.xml')!.async('string');
        for (const u of expectedUrls) {
          expect(relsXml).toContain(u);
        }
        expect(docXml).toContain(family);
        expect(docXml).toContain('<w:i/>'); // italic org/university
        expect(docXml).toContain('<w:tab'); // right-aligned tab stops for dates
        expect(docXml).not.toContain('<w:tbl');
        if (!atsPlainDocx) {
          expect(docXml).toContain('1F3A5F');
        }
      }
    }
  });

  it('deduplicates equivalent publication links while preserving distinct parameters and PDF page fragments', () => {
    expect(canonicalizeLinkDestination('https://www.example.org/paper/')).toBe(
      canonicalizeLinkDestination('http://example.org/paper'),
    );
    expect(canonicalizeLinkDestination('https://example.org/proc.pdf#page=180')).not.toBe(
      canonicalizeLinkDestination('https://example.org/proc.pdf#page=195'),
    );
    expect(canonicalizeLinkDestination('https://example.org/paper?v=1')).not.toBe(
      canonicalizeLinkDestination('https://example.org/paper?v=2'),
    );

    const normalized = normalizeLinkList(
      [
        {
          id: 'l1',
          type: 'Proceedings',
          url: 'https://example.org/proc.pdf#page=180',
          label: '',
          displayMode: 'linked-title',
          visible: true,
          order: 0,
        },
        {
          id: 'l2',
          type: 'Custom Link',
          url: 'https://www.example.org/proc.pdf#page=180',
          label: 'Custom Link',
          displayMode: 'platform-label',
          visible: true,
          order: 1,
        },
        {
          id: 'l3',
          type: 'GitHub',
          url: 'https://github.com/youssefmansour/int8-code',
          label: 'Code',
          displayMode: 'platform-label',
          visible: true,
          order: 2,
        },
      ],
      undefined,
      undefined,
      'publication',
    );

    expect(normalized.titleLinkUrl).toBe('https://example.org/proc.pdf#page=180');
    expect(normalized.links).toHaveLength(1);
    expect(normalized.links[0].url).toBe('https://github.com/youssefmansour/int8-code');
  });

  it('preserves publications without duplicated links and all sections across 3 consecutive PDF round-trips plus DOCX and Markdown', async () => {
    let draft = buildAnonymizedReferenceCv('Arial');
    for (let cycle = 1; cycle <= 3; cycle += 1) {
      const cv = normalizeCV({
        ...draft,
        cvMode: 'cads',
        typography: { fontFamily: 'Arial', bodyFontSizePt: 10.5 },
      });
      const pdfRes = await generatePdf(cv, LIBERATION_FONTS);
      expect(pdfRes.pageCount, `Cycle ${cycle} PDF page count`).toBe(1);

      const extracted = await extractFromPdfBytes(pdfRes.bytes);
      const parsed = parseExtractedDocument(extracted);

      expect(parsed.proposed.education.length, `Cycle ${cycle} education`).toBe(2);
      expect(parsed.proposed.experience.length, `Cycle ${cycle} experience`).toBe(3);
      expect(parsed.proposed.projects.length, `Cycle ${cycle} projects`).toBe(3);
      expect((parsed.proposed.publications ?? []).length, `Cycle ${cycle} publications`).toBe(2);
      for (const pub of parsed.proposed.publications ?? []) {
        expect((pub.links ?? []).length, `Cycle ${cycle} pub links`).toBe(1);
        expect(pub.links?.[0].displayMode).toBe('linked-title');
      }
      expect(parsed.proposed.certificates.length, `Cycle ${cycle} certificates`).toBe(7);
      expect(parsed.proposed.languages.length, `Cycle ${cycle} languages`).toBe(2);
      expect((parsed.proposed.skills.personal ?? []).length, `Cycle ${cycle} personal skills`).toBe(3);

      draft = {
        ...parsed.proposed,
        cvMode: 'cads',
        typography: { fontFamily: 'Arial', bodyFontSizePt: 10.5 },
      };
    }

    // Also verify DOCX and Markdown round-trips
    const cvBase = normalizeCV(buildAnonymizedReferenceCv('Arial'));
    const docxParsed = parseExtractedDocument(await extractFromDocxBytes(await generateDocxBytes(cvBase)));
    expect(docxParsed.proposed.education.length).toBe(2);
    expect(docxParsed.proposed.experience.length).toBe(3);
    expect(docxParsed.proposed.projects.length).toBe(3);
    expect((docxParsed.proposed.publications ?? []).length).toBe(2);
    for (const pub of docxParsed.proposed.publications ?? []) {
      expect((pub.links ?? []).length).toBe(1);
    }

    const mdParsed = parseExtractedDocument(extractFromPlainText(generateMarkdown(cvBase), 'md'));
    expect(mdParsed.proposed.education.length).toBe(2);
    expect(mdParsed.proposed.experience.length).toBe(3);
    expect((mdParsed.proposed.publications ?? []).length).toBe(2);
  });

  it('fits the dense anonymized reference CV on 1 A4 page at default 11pt (Arial & Calibri) and preserves Replace vs Merge isolation', async () => {
    for (const [family, fonts] of [
      ['Arial', LIBERATION_FONTS],
      ['Calibri', CARLITO_FONTS],
    ] as const) {
      const draft11 = buildAnonymizedReferenceCv(family);
      draft11.typography = { fontFamily: family, bodyFontSizePt: 11 };
      const cv11 = normalizeCV(draft11);
      const pdf11 = await generatePdf(cv11, fonts);
      expect(pdf11.pageCount, `${family} 11pt should fit on 1 A4 page`).toBe(1);
    }

    // Verify Replace mode preserves every valid entry when replacing a populated draft with itself,
    // and Merge mode does not duplicate entries or professional links on repeated imports.
    const populated = buildAnonymizedReferenceCv('Arial');
    const allIds = new Set(collectAllProposedEntryIds(populated));
    const replaced = applyImportedDraft(populated, populated, allIds, 'replace');
    expect(replaced.education).toHaveLength(2);
    expect(replaced.experience).toHaveLength(3);
    expect(replaced.projects).toHaveLength(3);
    expect(replaced.publications).toHaveLength(2);
    expect(replaced.certificates).toHaveLength(7);
    expect(replaced.skills.personal).toHaveLength(3);

    const dupes = findDuplicateEntryIds(populated, populated);
    const nonDupeIds = new Set(collectAllProposedEntryIds(populated).filter((id) => !dupes.has(id)));
    const merged = applyImportedDraft(populated, populated, nonDupeIds, 'fill');
    expect(merged.education).toHaveLength(2);
    expect(merged.experience).toHaveLength(3);
    expect(merged.projects).toHaveLength(3);
    expect(merged.publications).toHaveLength(2);
    expect(merged.certificates).toHaveLength(7);
    expect(merged.skills.personal).toHaveLength(3);
    expect(merged.contact.professionalLinks?.length).toBe(populated.contact.professionalLinks?.length);

    // Verify wrapped multi-word skills (e.g. "INT8\nquantization") stay as one skill and "et al." stays in authors
    const wrappedSkillsDoc = parseExtractedDocument(
      extractFromPlainText(
        [
          'Youssef Mansour',
          'AI/ML Engineer',
          'Cairo, Egypt | +20 100 000 0000 | youssef@example.com',
          '',
          'PUBLICATIONS',
          '- M. Francies, Y. Mansour et al. REGLAT for Dialectal Arabic MT Error Detection. ArabicNLP 2026, pp. 842–847.',
          '',
          'SKILLS',
          'Technical: Python, PyTorch, NLP, INT8',
          'quantization, LangGraph, PostgreSQL',
          'Languages: Arabic (Native), English (CEFR C1)',
          'Personal: Analytical thinking, problem-solving, teamwork',
        ].join('\n'),
        'paste',
      ),
    );
    expect(wrappedSkillsDoc.proposed.skills.technical).toContain('INT8 quantization');
    expect(wrappedSkillsDoc.proposed.skills.technical).not.toContain('INT8');
    expect(wrappedSkillsDoc.proposed.publications?.[0].authors).toContain('et al');
    expect(wrappedSkillsDoc.proposed.skills.personal?.map((p) => p.name)).toEqual([
      'Analytical thinking',
      'problem-solving',
      'teamwork',
    ]);
  });

  const hasLibreOffice = (() => {
    try {
      execFileSync('which', ['libreoffice'], { stdio: 'pipe' });
      return true;
    } catch {
      return false;
    }
  })();

  it.skipIf(!hasLibreOffice)(
    'produces 1-page DOCX exports in LibreOffice across Arial and Calibri at both 11pt and 10.5pt',
    async () => {
      const dir = fs.mkdtempSync(path.join(process.cwd(), '.lo-docx-reg-'));
      try {
        for (const family of ['Arial', 'Calibri'] as const) {
          for (const bodyFontSizePt of [11, 10.5] as const) {
            const draft = buildAnonymizedReferenceCv(family);
            draft.typography = { fontFamily: family, bodyFontSizePt };
            const cv = normalizeCV(draft);
            const docxBytes = await generateDocxBytes(cv);

            const zip = await JSZip.loadAsync(docxBytes);
            const docXml = await zip.file('word/document.xml')!.async('string');
            expect(docXml).toContain('w:lineRule="exact"');
            expect(docXml).toContain('w:hanging="180"');
            expect(docXml).not.toContain('<w:tbl');

            const docxPath = path.join(dir, `ref_${family}_${bodyFontSizePt}.docx`);
            fs.writeFileSync(docxPath, docxBytes);
            execFileSync(
              'libreoffice',
              ['--headless', '--convert-to', 'pdf', '--outdir', dir, docxPath],
              { stdio: 'pipe', timeout: 30000 },
            );
            const pdfPath = path.join(dir, `ref_${family}_${bodyFontSizePt}.pdf`);
            const convertedPdf = await PDFDocument.load(new Uint8Array(fs.readFileSync(pdfPath)));
            expect(
              convertedPdf.getPageCount(),
              `LibreOffice DOCX ${family} ${bodyFontSizePt}pt page count`,
            ).toBe(1);
          }
        }
      } finally {
        fs.rmSync(dir, { recursive: true, force: true });
      }
    },
    60000,
  );
});
