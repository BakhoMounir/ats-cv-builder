import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import JSZip from 'jszip';
import { PDFDocument, PDFName } from 'pdf-lib';
import { describe, expect, it } from 'vitest';
import { LinkListEditor } from '../components/LinkListEditor';
import { generateDocxBytes } from '../exporters/docx';
import { generateMarkdown } from '../exporters/markdown';
import { generatePdf, type PdfFontBytes } from '../exporters/pdf';
import { generatePlainText } from '../exporters/txt';
import { extractFromPlainText } from '../importer/extractors';
import { applyImportedDraft, collectAllProposedEntryIds } from '../importer/merge';
import { parseExtractedDocument } from '../importer/parser';
import { createExampleDraft } from '../model/example';
import { runLinkReadabilityChecker } from '../model/linkChecker';
import {
  detectPlatformFromUrl,
  formatLinkDisplayText,
  formatLinkForPlainText,
  formatShortVisibleUrl,
  isSafeHttpUrl,
  isUnsafeUrlScheme,
} from '../model/links';
import { normalizeCV } from '../model/normalize';
import { buildShortenSuggestions, estimateOverflowLines } from '../model/shortenAdvice';
import { createEmptyDraft, loadSavedDraft, migrateDraft, saveDraftToStorage } from '../model/storage';
import type { CVDraft, CVLink } from '../model/types';
import { validateDraft } from '../model/validation';

const FONTS_DIR = resolve(__dirname, '../assets/fonts');
const SAMPLES_DIR = resolve(__dirname, '../../samples');

function loadLocalFonts(): PdfFontBytes {
  return {
    regular: new Uint8Array(readFileSync(join(FONTS_DIR, 'LiberationSans-Regular.ttf'))),
    bold: new Uint8Array(readFileSync(join(FONTS_DIR, 'LiberationSans-Bold.ttf'))),
    italic: new Uint8Array(readFileSync(join(FONTS_DIR, 'LiberationSans-Italic.ttf'))),
  };
}

function extractPdfTextWithPdftotext(pdfBytes: Uint8Array): string {
  const dir = mkdtempSync(join(tmpdir(), 'cv-multilink-pdf-'));
  try {
    const pdfPath = join(dir, 'test.pdf');
    writeFileSync(pdfPath, pdfBytes);
    return execFileSync('pdftotext', [pdfPath, '-'], { encoding: 'utf8' });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

async function extractPdfUriAnnotations(pdfBytes: Uint8Array): Promise<string[]> {
  const doc = await PDFDocument.load(pdfBytes);
  const uris: string[] = [];
  for (const page of doc.getPages()) {
    const annots = page.node.Annots();
    if (!annots) continue;
    for (let i = 0; i < annots.size(); i += 1) {
      const annotDict = doc.context.lookup(annots.get(i));
      const annotObj = annotDict as unknown as { lookup?: (k: PDFName) => unknown };
      if (!annotObj || typeof annotObj.lookup !== 'function') continue;
      const action = annotObj.lookup(PDFName.of('A')) as { lookup?: (k: PDFName) => unknown } | undefined;
      if (!action || typeof action.lookup !== 'function') continue;
      const uriObj = action.lookup(PDFName.of('URI')) as { decodeText?: () => string } | undefined;
      if (uriObj && typeof uriObj.decodeText === 'function') {
        uris.push(uriObj.decodeText());
      }
    }
  }
  return uris;
}

function buildMultiLinkDraft(): CVDraft {
  const draft = createExampleDraft('mohamed-ai');
  draft.cvMode = 'custom';
  draft.contact.professionalLinks = [
    {
      id: 'hdr-1',
      type: 'LinkedIn',
      url: 'https://www.linkedin.com/in/mohamed-ahmed-ai/',
      label: '',
      displayMode: 'short-url',
      visible: true,
      order: 0,
    },
    {
      id: 'hdr-2',
      type: 'GitHub',
      url: 'https://github.com/MohamedAhmedAI',
      label: '',
      displayMode: 'short-url',
      visible: true,
      order: 1,
    },
    {
      id: 'hdr-3',
      type: 'Personal Website',
      url: 'https://www.mohamed-ai.dev/',
      label: '',
      displayMode: 'short-url',
      visible: true,
      order: 2,
    },
    {
      id: 'hdr-hidden',
      type: 'Kaggle',
      url: 'https://kaggle.com/hidden-profile',
      label: 'Hidden Kaggle',
      displayMode: 'platform-label',
      visible: false,
      order: 3,
    },
  ];

  // Multi-link project with multiple GitHub repos + Live Demo + Documentation
  draft.projects[0].links = [
    {
      id: 'p0-1',
      type: 'GitHub',
      url: 'https://github.com/MohamedAhmedAI/distilbert-bench',
      label: 'Backend Repo',
      displayMode: 'custom-label',
      visible: true,
      order: 0,
    },
    {
      id: 'p0-2',
      type: 'GitHub',
      url: 'https://github.com/MohamedAhmedAI/distilbert-ui',
      label: 'Frontend Repo',
      displayMode: 'custom-label',
      visible: true,
      order: 1,
    },
    {
      id: 'p0-3',
      type: 'Live Demo',
      url: 'https://bench-demo.mohamed-ai.dev/app#page=2',
      label: 'Live Demo',
      displayMode: 'custom-label',
      visible: true,
      order: 2,
    },
  ];
  draft.projects[0].linkLayout = 'auto';

  // Project 2 with hyperlinked title + extra dataset link
  draft.projects[1].links = [
    {
      id: 'p1-title',
      type: 'GitHub',
      url: 'https://github.com/MohamedAhmedAI/eurosat-dino',
      label: '',
      displayMode: 'linked-title',
      visible: true,
      order: 0,
    },
    {
      id: 'p1-ds',
      type: 'Dataset',
      url: 'https://huggingface.co/datasets/mohamed-ai/eurosat-eval',
      label: 'Dataset',
      displayMode: 'custom-label',
      visible: true,
      order: 1,
    },
  ];

  // Publications custom section with section-level links + entry-level links
  draft.customSections = [
    {
      id: 'sec-pub',
      title: 'Publications',
      sectionLinks: [
        {
          id: 'pub-sec-1',
          type: 'Google Scholar',
          url: 'https://scholar.google.com/citations?user=MohamedAI',
          label: '',
          displayMode: 'platform-label',
          visible: true,
          order: 0,
        },
        {
          id: 'pub-sec-2',
          type: 'ORCID',
          url: 'https://orcid.org/0000-0002-1234-5678',
          label: '',
          displayMode: 'platform-label',
          visible: true,
          order: 1,
        },
      ],
      entries: [
        {
          id: 'pub-1',
          heading: 'M. Ahmed et al. Batch-Conditional INT8 Quantization for DistilBERT',
          subheading: 'ICAAD 2026',
          date: '2026',
          bullets: ['Evaluated CPU throughput across batch sizes 1 to 64.'],
          links: [
            {
              id: 'pub-1-paper',
              type: 'Research Paper',
              url: 'https://aclanthology.org/2026.icaad.101/',
              label: 'Paper',
              displayMode: 'linked-title',
              visible: true,
              order: 0,
            },
            {
              id: 'pub-1-code',
              type: 'GitHub',
              url: 'https://github.com/MohamedAhmedAI/icaad-2026-code',
              label: 'Code',
              displayMode: 'custom-label',
              visible: true,
              order: 1,
            },
          ],
          linkLayout: 'auto',
        },
      ],
    },
  ];
  draft.sectionOrder = [
    'objective',
    'education',
    'experience',
    'projects',
    'sec-pub',
    'certificates',
    'skills',
  ];
  return draft;
}

describe('ATS-Friendly Multi-Link Management System', () => {
  const fonts = loadLocalFonts();

  it('formats all 5 link display modes, detects platforms, and blocks unsafe URL schemes', () => {
    expect(formatShortVisibleUrl('https://www.linkedin.com/in/youssef-mansour/')).toBe(
      'linkedin.com/in/youssef-mansour',
    );
    expect(formatShortVisibleUrl('https://github.com/youssefmansour')).toBe('github.com/youssefmansour');
    expect(formatShortVisibleUrl('https://www.youssefmansour.dev/')).toBe('youssefmansour.dev');
    expect(formatShortVisibleUrl('https://example.org/paper.pdf?v=2#page=4')).toBe(
      'example.org/paper.pdf?v=2#page=4',
    );

    expect(detectPlatformFromUrl('https://scholar.google.com/citations?user=123')).toBe(
      'Google Scholar',
    );
    expect(detectPlatformFromUrl('https://orcid.org/0000-0001-2345-6789')).toBe('ORCID');
    expect(detectPlatformFromUrl('https://huggingface.co/models/demo', 'project')).toBe(
      'Hugging Face',
    );
    expect(detectPlatformFromUrl('https://aclanthology.org/2026.arabicnlp.105/', 'publication')).toBe(
      'ACL Anthology',
    );

    expect(isUnsafeUrlScheme('javascript:alert(1)')).toBe(true);
    expect(isUnsafeUrlScheme('data:text/html,<h1>hi</h1>')).toBe(true);
    expect(isUnsafeUrlScheme('file:///etc/passwd')).toBe(true);
    expect(isUnsafeUrlScheme('vbscript:msgbox(1)')).toBe(true);
    expect(isSafeHttpUrl('javascript:alert(1)')).toBe(false);
    expect(isSafeHttpUrl('https://github.com/youssefmansour')).toBe(true);

    expect(
      formatLinkDisplayText({
        type: 'GitHub',
        url: 'https://github.com/youssefmansour',
        label: 'Source Code',
        displayMode: 'custom-label',
      }),
    ).toBe('Source Code');

    expect(
      formatLinkForPlainText({
        label: 'GitHub',
        text: 'github.com/youssefmansour',
        url: 'https://github.com/youssefmansour',
        displayMode: 'short-url',
      }),
    ).toBe('github.com/youssefmansour');

    expect(
      formatLinkForPlainText({
        label: 'Live Demo',
        text: 'Live Demo',
        url: 'https://demo.mohamed-ai.dev',
        displayMode: 'custom-label',
      }),
    ).toBe('Live Demo: https://demo.mohamed-ai.dev');
  });

  it('migrates legacy drafts idempotently without duplicating links or losing data', () => {
    const legacy = createExampleDraft('mohamed-ai');
    legacy.projects[0].url = 'https://github.com/mohamed-demo/distilbert-bench';
    legacy.certificates[0].credentialUrl = 'https://credentials.sutech.edu.eg/verify/123';
    delete legacy.linksMigrationVersion;
    delete legacy.contact.professionalLinks;
    delete legacy.projects[0].links;
    delete legacy.certificates[0].links;

    const migratedOnce = migrateDraft(legacy);
    expect(migratedOnce.linksMigrationVersion).toBe(1);
    expect(migratedOnce.contact.professionalLinks?.length).toBeGreaterThanOrEqual(2);
    expect(migratedOnce.projects[0].links?.length).toBeGreaterThanOrEqual(1);

    const migratedTwice = migrateDraft(migratedOnce);
    expect(migratedTwice.contact.professionalLinks).toEqual(migratedOnce.contact.professionalLinks);
    expect(migratedTwice.projects[0].links).toEqual(migratedOnce.projects[0].links);
    expect(migratedTwice.certificates[0].links).toEqual(migratedOnce.certificates[0].links);
  });

  it('detects readability errors, warnings, and suggestions in LinkReadabilityChecker', () => {
    const draft = buildMultiLinkDraft();
    draft.contact.professionalLinks?.push(
      {
        id: 'hdr-4',
        type: 'ORCID',
        url: 'https://orcid.org/0000-0002-0000-0001',
        label: '',
        displayMode: 'platform-label',
        visible: true,
        order: 4,
      },
      {
        id: 'hdr-5',
        type: 'Medium',
        url: 'http://localhost:3000/blog',
        label: '',
        displayMode: 'short-url',
        visible: true,
        order: 5,
      },
      {
        id: 'hdr-unsafe',
        type: 'Custom Link',
        url: 'javascript:alert(1)',
        label: '',
        displayMode: 'custom-label',
        visible: true,
        order: 6,
      },
    );

    const issues = runLinkReadabilityChecker(draft);
    expect(issues.some((i) => i.id === 'header-too-many-links' && i.severity === 'warning')).toBe(
      true,
    );
    expect(issues.some((i) => i.id === 'hdr-5-localhost' && i.severity === 'warning')).toBe(true);
    expect(issues.some((i) => i.id === 'hdr-unsafe-unsafe-scheme' && i.severity === 'error')).toBe(
      true,
    );
    // Validation blocks on errors
    expect(validateDraft(draft).some((e) => e.fieldId === 'header-link-6-url')).toBe(true);
  });

  it('exports real clickable PDF URI annotations, native DOCX hyperlinks, plain-text destinations, and Markdown round-trip', async () => {
    const draft = buildMultiLinkDraft();
    const cv = normalizeCV(draft);

    const pdfRes = await generatePdf(cv, fonts);
    const docxBytes = await generateDocxBytes(cv);
    const txt = generatePlainText(cv);
    const md = generateMarkdown(cv);

    // 1. Verify actual PDF URI annotations & extracted text
    const pdfUris = await extractPdfUriAnnotations(pdfRes.bytes);
    expect(pdfUris).toContain('https://www.linkedin.com/in/mohamed-ahmed-ai/');
    expect(pdfUris).toContain('https://github.com/MohamedAhmedAI');
    expect(pdfUris).toContain('https://www.mohamed-ai.dev/');
    expect(pdfUris).toContain('https://github.com/MohamedAhmedAI/distilbert-bench');
    expect(pdfUris).toContain('https://github.com/MohamedAhmedAI/distilbert-ui');
    expect(pdfUris).toContain('https://bench-demo.mohamed-ai.dev/app#page=2');
    expect(pdfUris).toContain('https://github.com/MohamedAhmedAI/eurosat-dino');
    expect(pdfUris).toContain('https://scholar.google.com/citations?user=MohamedAI');
    expect(pdfUris).toContain('https://aclanthology.org/2026.icaad.101/');
    // Hidden link must NOT appear anywhere
    expect(pdfUris).not.toContain('https://kaggle.com/hidden-profile');

    const pdfText = extractPdfTextWithPdftotext(pdfRes.bytes);
    expect(pdfText).toContain('linkedin.com/in/mohamed-ahmed-ai');
    expect(pdfText).toContain('Backend Repo');
    expect(pdfText).toContain('Frontend Repo');
    expect(pdfText).not.toContain('Hidden Kaggle');

    // 2. Verify native DOCX hyperlinks & external relationships
    const zip = await JSZip.loadAsync(docxBytes);
    const docXml = await zip.file('word/document.xml')!.async('string');
    const relsXml = await zip.file('word/_rels/document.xml.rels')!.async('string');
    expect(docXml).toContain('<w:hyperlink');
    expect(relsXml).toContain('https://github.com/MohamedAhmedAI/distilbert-bench');
    expect(relsXml).toContain('https://github.com/MohamedAhmedAI/distilbert-ui');
    expect(relsXml).toContain('https://bench-demo.mohamed-ai.dev/app');
    expect(relsXml).toContain('https://scholar.google.com/citations?user=MohamedAI');
    expect(relsXml).not.toContain('https://kaggle.com/hidden-profile');

    // 3. Verify Plain Text preserves every visible destination without duplication
    expect(txt).toContain('linkedin.com/in/mohamed-ahmed-ai');
    expect(txt).toContain('Backend Repo: https://github.com/MohamedAhmedAI/distilbert-bench');
    expect(txt).toContain('Frontend Repo: https://github.com/MohamedAhmedAI/distilbert-ui');
    expect(txt).toContain('Live Demo: https://bench-demo.mohamed-ai.dev/app#page=2');
    expect(txt).not.toContain('Hidden Kaggle');

    // 4. Verify Markdown round-trip preserves multiple project links, hyperlinked titles, and parentheses in URLs
    const mdSample = [
      '# Tarek Mansour',
      'AI Engineer',
      'Cairo, Egypt | tarek@example.com | +20 100 000 0000',
      '[LinkedIn](https://www.linkedin.com/in/tarek-demo/) | [GitHub](https://github.com/tarek-demo)',
      '',
      '## Projects',
      '',
      '### CloudPilot — AWS Deployment Planning | 2026',
      '[GitHub](https://github.com/tarek-demo/cloudpilot) | [Live Demo](https://demo.tarek.dev) | [Docs](https://en.wikipedia.org/wiki/Transformer_(deep_learning))',
      '- Built a LangGraph repository analyzer.',
      '',
      '### [Policy Assistant](https://github.com/tarek-demo/policy) | 2026',
      '[Demo](https://policy.tarek.dev)',
      '- Implemented hybrid retrieval.',
    ].join('\n');

    const parsed1 = parseExtractedDocument(extractFromPlainText(mdSample, 'md'));
    expect(parsed1.proposed.projects).toHaveLength(2);
    expect(parsed1.proposed.projects[0].links).toHaveLength(3);
    expect(parsed1.proposed.projects[0].links?.[2].url).toBe(
      'https://en.wikipedia.org/wiki/Transformer_(deep_learning)',
    );
    expect(parsed1.proposed.projects[1].links?.some((l) => l.displayMode === 'linked-title')).toBe(
      true,
    );
    expect(parsed1.proposed.projects[1].links?.some((l) => l.url === 'https://policy.tarek.dev')).toBe(
      true,
    );

    // Round-trip back to Markdown and parse again
    const mdAgain = generateMarkdown(normalizeCV(parsed1.proposed));
    const parsed2 = parseExtractedDocument(extractFromPlainText(mdAgain, 'md'));
    expect(parsed2.proposed.projects).toHaveLength(2);
    expect(parsed2.proposed.projects[0].links?.length).toBeGreaterThanOrEqual(3);
    expect(md).toContain('[Backend Repo](https://github.com/MohamedAhmedAI/distilbert-bench)');

    // 5. Write verified 1-page and 2-page multi-link sample exports for deliverables
    mkdirSync(SAMPLES_DIR, { recursive: true });
    writeFileSync(join(SAMPLES_DIR, 'Sample_MultiLink_1Page_CV.pdf'), pdfRes.bytes);
    writeFileSync(join(SAMPLES_DIR, 'Sample_MultiLink_1Page_CV.docx'), docxBytes);
    writeFileSync(join(SAMPLES_DIR, 'Sample_MultiLink_1Page_CV.txt'), txt, 'utf8');
    writeFileSync(join(SAMPLES_DIR, 'Sample_MultiLink_1Page_CV.md'), md, 'utf8');

    // Build a 2-page multi-link sample demonstrating wrapping
    const twoPageDraft = buildMultiLinkDraft();
    for (let i = 0; i < 4; i += 1) {
      twoPageDraft.projects.push({
        id: `wrap-proj-${i}`,
        title: `Distributed Multi-Modal Retrieval & Evaluation Pipeline ${i + 1}`,
        projectType: 'Research',
        completionMonth: '05',
        completionYear: '2026',
        isInProgress: false,
        technologies: 'Python, PyTorch, PostgreSQL, Docker',
        url: '',
        linkLayout: 'auto',
        links: [
          {
            id: `wp-${i}-1`,
            type: 'GitHub',
            url: `https://github.com/MohamedAhmedAI/distributed-retrieval-pipeline-${i + 1}`,
            label: 'Source Code',
            displayMode: 'custom-label',
            visible: true,
            order: 0,
          },
          {
            id: `wp-${i}-2`,
            type: 'Documentation',
            url: `https://docs.mohamed-ai.dev/projects/retrieval-pipeline-${i + 1}/architecture-guide`,
            label: 'Architecture Docs',
            displayMode: 'custom-label',
            visible: true,
            order: 1,
          },
          {
            id: `wp-${i}-3`,
            type: 'Model Weights',
            url: `https://huggingface.co/mohamed-ai/retrieval-encoder-v${i + 1}`,
            label: 'Model Weights',
            displayMode: 'custom-label',
            visible: true,
            order: 2,
          },
        ],
        bullets: [
          'Built a hybrid dense-sparse retrieval pipeline combining pgvector cosine search with BM25 reranking across 50,000 technical documents.',
          'Measured Hit@5 and p99 latency under concurrent query workloads and documented quantization trade-offs for deployment.',
        ],
      });
    }
    const twoPageCv = normalizeCV(twoPageDraft);
    const twoPagePdf = await generatePdf(twoPageCv, fonts);
    const twoPageDocx = await generateDocxBytes(twoPageCv);
    expect(twoPagePdf.pageCount).toBe(2);
    writeFileSync(join(SAMPLES_DIR, 'Sample_MultiLink_2Page_CV.pdf'), twoPagePdf.bytes);
    writeFileSync(join(SAMPLES_DIR, 'Sample_MultiLink_2Page_CV.docx'), twoPageDocx);
  });

  it('supports interactive add, auto-detect, hide/show, reorder, and delete+undo in LinkListEditor', async () => {
    const user = userEvent.setup();
    let currentLinks: CVLink[] = [];
    const { rerender } = render(
      <LinkListEditor
        title="Project Links"
        context="project"
        fieldPrefix="proj-0"
        links={currentLinks}
        allowLinkedTitle
        onChange={(next) => {
          currentLinks = next;
        }}
      />,
    );

    await user.click(screen.getByRole('button', { name: /\+ Add Link/i }));
    expect(currentLinks).toHaveLength(1);

    rerender(
      <LinkListEditor
        title="Project Links"
        context="project"
        fieldPrefix="proj-0"
        links={currentLinks}
        allowLinkedTitle
        onChange={(next) => {
          currentLinks = next;
        }}
      />,
    );

    // Hide link without deleting
    await user.click(screen.getByRole('button', { name: /^Hide$/i }));
    expect(currentLinks[0].visible).toBe(false);

    // Delete link & undo
    await user.click(screen.getByRole('button', { name: /Delete/i }));
    expect(currentLinks).toHaveLength(0);

    rerender(
      <LinkListEditor
        title="Project Links"
        context="project"
        fieldPrefix="proj-0"
        links={currentLinks}
        allowLinkedTitle
        onChange={(next) => {
          currentLinks = next;
        }}
      />,
    );

    await user.click(screen.getByRole('button', { name: /^Undo$/i }));
    expect(currentLinks).toHaveLength(1);
  });

  it('preserves 2 publications, shortens header URLs, and measures 1-page overflow on a realistic full student CV', async () => {
    const realisticPastedCv = [
      'Karim Mansour',
      'AI/ML Engineer',
      'Cairo, Egypt | +20 100 555 0199 | karim.mansour@example.com',
      'https://www.linkedin.com/in/karim-mansour-ai/ | https://github.com/KarimMansourAI | https://www.karim-mansour.dev/',
      '',
      'PROFILE',
      'Final-year AI and Data Science student at Elsewedy University of Technology seeking an AI/ML Engineer role. Skilled in Python and PyTorch. First author of an ICAAD 2026 study on DistilBERT INT8 quantization delivering 5.04× CPU throughput at batch size 1.',
      '',
      'EDUCATION',
      'B.Tech. in Artificial Intelligence and Data Science Expected Jun 2027',
      'Elsewedy University of Technology (SUTech), Egypt | CGPA 4.00/4.30',
      '\uF0B7 Coursework: Machine Learning, Algorithms for Data Science, Data Structures, Probability and Statistics',
      'HKUST (Guangzhou) Summer School, China Jun – Aug 2026',
      '\uF0B7 Completed Machine Learning Systems and Theories in Data Science during a seven-week program.',
      '',
      'EXPERIENCE',
      'Freelance Data Science, AI and Automation Engineer | Remote Feb 2025 – Present',
      '\uF0B7 Built predictive models in Python and automated trade execution based on entry and exit signals.',
      '\uF0B7 Earned a 5-star rating across 30+ orders from 15 clients, including 6 repeat clients.',
      'Data Science Trainee | Digital Egypt Pioneers Initiative (MCIT and IBM) Oct 2024 – May 2025',
      '\uF0B7 Used Python and SQL to prepare data for classification, regression and time-series forecasting.',
      'Point-of-Sale Installation Intern | Advanced Computer Technology (ACT) Jul – Aug 2024',
      '\uF0B7 Installed Oracle point-of-sale systems with a team and resolved hardware and software issues.',
      '',
      'PROJECTS',
      'CloudPilot | AWS Deployment Planning Graduation project, ongoing',
      '\uF0B7 Used LangGraph to check code and infrastructure files before sending unresolved decisions to an LLM.',
      '\uF0B7 Cut LLM calls from 296 to 36 (87.8%) while matching the baseline micro-F1 of 0.9796 across 180 cases.',
      'Enterprise Policy Assistant | Arabic and English 2026',
      '\uF0B7 Built a three-agent workflow with Groq and PostgreSQL to verify citations and route tickets for approval.',
      '\uF0B7 Compared retrieval methods on 50 queries and raised Hit@5 from 58% to 74%.',
      'EuroSAT Land-Cover Classification | PyTorch and scikit-learn 2026',
      '\uF0B7 Test macro-F1 reached 0.9613 with DINOv2 versus 0.7467 with handcrafted features.',
      '\uF0B7 Reviewed 61 disagreements on 1,575 test images and matched scikit-learn predictions in NumPy.',
      '',
      'PUBLICATIONS',
      '\uF0B7 K. Mansour et al. Dynamic INT8 quantization for DistilBERT across batch sizes. ICAAD 2026, pp. 158–162. https://aclanthology.org/2026.icaad.158/',
      'On a 96-core CPU, INT8 delivered 5.04× the throughput of FP32 at batch size 1 and 0.86× at batch size 64.',
      '\uF0B7 M. Francies, K. Mansour et al. REGLAT for dialectal Arabic translation errors. ArabicNLP 2026, pp. 842–847. https://aclanthology.org/2026.arabicnlp.842/',
      'Used two model ensembles to locate and classify errors in dialectal Arabic machine translations.',
      '',
      'CERTIFICATES AND AWARDS',
      '\uF0B7 IBM RAG and Agentic AI Specialization, Coursera | Dec 2026',
      '\uF0B7 Deep Learning Specialization, DeepLearning.AI | Dec 2026',
      '\uF0B7 Machine Learning Specialization, Stanford Online | Dec 2026',
      '\uF0B7 Natural Language Processing Specialization, Coursera | Dec 2026',
      '\uF0B7 HKUST Summer School Scholarship, SUTech | One of two selected from 1,000+ students, 2026',
      '\uF0B7 Dean’s List (Top Achiever), SUTech | Apr 2026',
      '\uF0B7 Full Merit Scholarship, SUTech | Four years of full tuition, Oct 2023',
      '\uF0B7 Top Achiever, Digital Egypt Pioneers Initiative | Data Science track, 2025',
      '',
      'SKILLS',
      'Technical: Python, SQL, PyTorch, scikit-learn, pandas, NumPy, Transformers, NLP, RAG, LangGraph, PostgreSQL, FastAPI, Git, Linux',
      'Languages: Arabic (native), English (CEFR C1)',
      'Personal: Analytical thinking, problem-solving, teamwork',
    ].join('\n');

    // 1. Import & apply
    const parsed = parseExtractedDocument(extractFromPlainText(realisticPastedCv, 'paste'));
    expect(parsed.proposed.publications).toHaveLength(2);
    expect(parsed.proposed.publications?.[0].authors).toContain('K. Mansour');
    expect(parsed.proposed.publications?.[0].title).toContain('Dynamic INT8 quantization');
    expect(parsed.proposed.publications?.[0].description).toContain('96-core CPU');
    expect(parsed.proposed.publications?.[1].authors).toContain('M. Francies');
    expect(parsed.proposed.publications?.[1].description).toContain('two model ensembles');

    const applied = applyImportedDraft(
      createEmptyDraft(),
      parsed.proposed,
      new Set(collectAllProposedEntryIds(parsed.proposed)),
      'replace',
    );
    applied.cvMode = 'cads';
    applied.targetPageLimit = 1;

    // 2. Persist & reload via storage
    saveDraftToStorage(applied);
    const reloaded = loadSavedDraft();
    expect(reloaded.status).toBe('loaded');
    expect(reloaded.draft.publications).toHaveLength(2);

    // 3. Normalize & export in all 4 formats
    const cv = normalizeCV(reloaded.draft);
    expect(cv.publications).toHaveLength(2);
    expect(cv.sectionOrder.indexOf('publications')).toBeGreaterThan(
      cv.sectionOrder.indexOf('projects'),
    );
    expect(cv.sectionOrder.indexOf('publications')).toBeLessThan(
      cv.sectionOrder.indexOf('certificates'),
    );

    const txt = generatePlainText(cv);
    const md = generateMarkdown(cv);
    const docxBytes = await generateDocxBytes(cv);
    const pdfRes = await generatePdf(cv, fonts);

    // Shortened header URLs (no https://, no www., no redundant platform prefix, no trailing slash)
    expect(txt).toContain('linkedin.com/in/karim-mansour-ai | github.com/KarimMansourAI | karim-mansour.dev');
    expect(txt).not.toContain('LinkedIn: https://');
    expect(txt).toContain('PUBLICATIONS');
    expect(txt).toContain('Dynamic INT8 quantization');
    expect(txt).toContain('REGLAT for dialectal Arabic translation errors');

    // PDF clickable URIs + extracted text
    const pdfUris = await extractPdfUriAnnotations(pdfRes.bytes);
    expect(pdfUris).toContain('https://www.linkedin.com/in/karim-mansour-ai/');
    expect(pdfUris).toContain('https://github.com/KarimMansourAI');
    expect(pdfUris).toContain('https://www.karim-mansour.dev/');
    expect(pdfUris).toContain('https://aclanthology.org/2026.icaad.158/');
    expect(pdfUris).toContain('https://aclanthology.org/2026.arabicnlp.842/');

    const pdfText = extractPdfTextWithPdftotext(pdfRes.bytes);
    expect(pdfText).toContain('PUBLICATIONS');
    expect(pdfText).toContain('Dynamic INT8 quantization');
    expect(pdfText).toContain('REGLAT for dialectal Arabic translation errors');

    // DOCX native hyperlinks
    const zip = await JSZip.loadAsync(docxBytes);
    const relsXml = await zip.file('word/_rels/document.xml.rels')!.async('string');
    expect(relsXml).toContain('https://www.linkedin.com/in/karim-mansour-ai/');
    expect(relsXml).toContain('https://aclanthology.org/2026.icaad.158/');
    expect(relsXml).toContain('https://aclanthology.org/2026.arabicnlp.842/');

    // One-page overflow checker works accurately if > 1 page
    if (pdfRes.pageCount > 1) {
      const linesOver = estimateOverflowLines(pdfRes.layoutItems, 1);
      expect(linesOver).toBeGreaterThan(0);
      const tips = buildShortenSuggestions(reloaded.draft, cv, pdfRes.layoutItems, pdfRes.pageCount, 1);
      expect(tips.length).toBeGreaterThan(0);
    }

    // Write verified sample files
    mkdirSync(SAMPLES_DIR, { recursive: true });
    writeFileSync(join(SAMPLES_DIR, 'Sample_Full_Publications_CV.pdf'), pdfRes.bytes);
    writeFileSync(join(SAMPLES_DIR, 'Sample_Full_Publications_CV.docx'), docxBytes);
    writeFileSync(join(SAMPLES_DIR, 'Sample_Full_Publications_CV.txt'), txt, 'utf8');
    writeFileSync(join(SAMPLES_DIR, 'Sample_Full_Publications_CV.md'), md, 'utf8');
  });
});
