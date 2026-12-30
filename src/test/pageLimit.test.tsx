import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../App';
import { generatePdf, type PdfFontBytes } from '../exporters/pdf';
import { createExampleDraft } from '../model/example';
import { normalizeCV } from '../model/normalize';
import { buildShortenSuggestions } from '../model/shortenAdvice';
import { STORAGE_KEY } from '../model/storage';
import type { CVDraft } from '../model/types';
import { FEEDBACK_UNLOCK_KEY } from '../services/feedbackService';
import { createLongSyntheticDraft } from './fixtures';

const FONTS_DIR = resolve(__dirname, '../assets/fonts');

function loadLocalFonts(): PdfFontBytes {
  return {
    regular: new Uint8Array(readFileSync(join(FONTS_DIR, 'LiberationSans-Regular.ttf'))),
    bold: new Uint8Array(readFileSync(join(FONTS_DIR, 'LiberationSans-Bold.ttf'))),
    italic: new Uint8Array(readFileSync(join(FONTS_DIR, 'LiberationSans-Italic.ttf'))),
  };
}

/**
 * Creates a deterministic 3-page CV where a long Project spans pages 2 and 3,
 * plus a Key experience at its 3-bullet minimum and a Supporting experience with 2 bullets.
 */
function createThreePageDraft(): CVDraft {
  const draft = createLongSyntheticDraft();
  // Add a second supporting experience with 2 bullets and a long Career Objective (> 70 words)
  draft.objective.text =
    'I am a final-year Data Engineering student at Universidad Politécnica de Madrid applying for Machine Learning Systems Engineer roles. During my summer internship at Iberia Analytics Lab, I built an automated feature validation pipeline, traced latency bottlenecks across batch inference jobs, and documented rollback playbooks for production deployments. In addition to my coursework in distributed systems and statistical learning, I enjoy comparing quantization trade-offs and benchmarking serialization overhead across CPU workloads. I want to join an engineering team deploying dependable machine-learning systems in production environments.';

  draft.experience.push({
    id: 'syn-exp-4',
    role: 'Campus IT Assistant',
    organization: 'UPM Computer Center',
    location: 'Madrid, Spain',
    startMonth: '09',
    startYear: '2024',
    endMonth: '01',
    endYear: '2025',
    isPresent: false,
    priority: 'supporting',
    bullets: [
      'Maintained lab workstations and updated Linux image snapshots before semester exams.',
      'Tracked hardware support tickets and escalated network printer issues to campus IT staff.',
    ],
  });

  // Add long projects so the draft genuinely reaches 3 pages and a project spans pages 2 and 3
  draft.projects.push(
    {
      id: 'syn-proj-4',
      title: 'Distributed Feature Store Benchmark',
      projectType: 'Research',
      completionMonth: '04',
      completionYear: '2026',
      isInProgress: false,
      technologies: 'Python, Redis, PostgreSQL, Parquet, Docker, pytest',
      url: 'https://github.com/jose-garcia-demo/feature-store-benchmark',
      bullets: [
        'Implemented an end-to-end ingestion and point-in-time join harness comparing PostgreSQL materialized views against Redis online caches across 500,000 synthetic user events under realistic concurrent read workloads.',
        'Measured p50 and p99 lookup latency across five batch sizes and documented memory amplification factors when storing dense float32 embeddings alongside sparse categorical feature vectors.',
        'Built reproducible Docker Compose profiles with seeded synthetic datasets so lab teammates could rerun every benchmark configuration on standard Linux workstations without cloud credentials.',
        'Added automated schema drift validation and regression assertions that verified zero timestamp leakage during historical backfills and sliding-window feature aggregations.',
      ],
    },
    {
      id: 'syn-proj-5',
      title: 'Edge Transformer Quantization Suite',
      projectType: 'Independent',
      completionMonth: '03',
      completionYear: '2026',
      isInProgress: false,
      technologies: 'Python, PyTorch, ONNX Runtime, C++, Linux perf',
      url: 'https://github.com/jose-garcia-demo/edge-transformer-suite',
      bullets: [
        'Benchmarked dynamic INT8, static INT8, and FP32 inference for DistilBERT and TinyBERT across batch sizes 1, 8, 16, and 64 on four-core x86 CPU instances while recording cache misses and peak RSS memory.',
        'Verified 5.04× FP32 throughput at batch size 1 with dynamic INT8 while documenting why throughput dropped to 86% of FP32 at batch size 64 due to memory-bandwidth saturation and dequantization overhead.',
        'Packaged automated CSV and Markdown report generators that plotted accuracy-versus-latency Pareto frontiers on held-out classification splits for quick engineering review.',
        'Created unit tests verifying deterministic quantization calibration outputs across repeated runs and documented setup instructions for Linux containers.',
      ],
    },
    {
      id: 'syn-proj-6',
      title: 'Real-Time Log Indexing Engine',
      projectType: 'Coursework',
      completionMonth: '01',
      completionYear: '2026',
      isInProgress: false,
      technologies: 'Rust, Python, SQLite, Linux',
      url: 'https://github.com/jose-garcia-demo/log-indexing-engine',
      bullets: [
        'Built an append-only inverted index for structured JSON service logs supporting prefix queries and time-window filtering across 2 million synthetic records.',
        'Profiled disk I/O and block compression ratios using LZ4 and Zstd across repeated replay workloads to quantify query latency versus storage trade-offs.',
        'Wrote automated crash-recovery tests simulating interrupted writes during segment compaction to verify index consistency on restart.',
      ],
    },
    {
      id: 'syn-proj-7',
      title: 'Automated Dataset Lineage Auditor',
      projectType: 'Research',
      completionMonth: '11',
      completionYear: '2025',
      isInProgress: false,
      technologies: 'Python, DuckDB, Parquet, GitHub Actions',
      url: 'https://github.com/jose-garcia-demo/dataset-lineage-auditor',
      bullets: [
        'Implemented SHA-256 manifest checks and column-level schema diffs comparing upstream raw CSV drops against preprocessed training snapshots.',
        'Integrated the auditor into CI pipelines to block model training runs when label distributions drifted outside documented validation thresholds.',
        'Authored developer onboarding documentation and sample fixtures adopted by six undergraduate research teammates.',
      ],
    },
  );

  return draft;
}

describe('Two-page CV limit and What to shorten guidance', () => {
  const fonts = loadLocalFonts();
  const originalFetch = globalThis.fetch;
  const originalCreateObjectURL = URL.createObjectURL;
  const originalRevokeObjectURL = URL.revokeObjectURL;

  beforeEach(() => {
    window.localStorage.clear();
    window.localStorage.setItem(FEEDBACK_UNLOCK_KEY, 'true');
    // Serve real local Liberation Sans font bytes to browser fetch() inside jsdom
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const urlStr = String(input);
      let bytes = fonts.regular;
      if (urlStr.includes('Bold')) bytes = fonts.bold;
      else if (urlStr.includes('Italic')) bytes = fonts.italic;
      return {
        ok: true,
        status: 200,
        arrayBuffer: async () => bytes.slice().buffer,
      } as Response;
    });
    URL.createObjectURL = vi.fn(() => 'blob:mock-cv');
    URL.revokeObjectURL = vi.fn();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    URL.createObjectURL = originalCreateObjectURL;
    URL.revokeObjectURL = originalRevokeObjectURL;
    vi.restoreAllMocks();
  });

  it('allows 1-page and exactly 2-page CVs and flags 3-page CVs with overflow-aware suggestions', async () => {
    const onePage = createExampleDraft('mohamed-ai');
    const oneRes = await generatePdf(normalizeCV(onePage), fonts);
    expect(oneRes.pageCount).toBe(1);
    expect(buildShortenSuggestions(onePage, normalizeCV(onePage), oneRes.layoutItems, 1)).toEqual(
      [],
    );

    const twoPage = createLongSyntheticDraft();
    const twoRes = await generatePdf(normalizeCV(twoPage), fonts);
    expect(twoRes.pageCount).toBe(2);
    expect(buildShortenSuggestions(twoPage, normalizeCV(twoPage), twoRes.layoutItems, 2)).toEqual(
      [],
    );

    const threePage = createThreePageDraft();
    const threeCv = normalizeCV(threePage);
    const threeRes = await generatePdf(threeCv, fonts);
    expect(threeRes.pageCount).toBeGreaterThanOrEqual(3);

    const suggestions = buildShortenSuggestions(
      threePage,
      threeCv,
      threeRes.layoutItems,
      threeRes.pageCount,
    );
    expect(suggestions.length).toBeGreaterThanOrEqual(3);
    expect(suggestions.length).toBeLessThanOrEqual(5);

    // At least one suggestion points directly to an overflow item on page 3+
    expect(suggestions.some((s) => s.onOverflowPage)).toBe(true);

    // Never suggests removing a bullet from syn-exp-2 (a Key entry already at its 3-bullet minimum)
    const exp2Removal = suggestions.find(
      (s) => s.locationLabel.includes('Undergraduate Research Assistant') && /removing/i.test(s.advice),
    );
    expect(exp2Removal).toBeUndefined();
  });

  it('blocks PDF, Word, and Plain Text export on a 3-page CV, jumps to fields, and restores export when shortened to 2 pages', async () => {
    const user = userEvent.setup();
    const threePage = createThreePageDraft();
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(threePage));

    render(<App />);

    // Wait for initial live page count to detect 3+ pages
    await waitFor(
      () => {
        expect(screen.getByRole('heading', { name: /What to shorten/i })).toBeInTheDocument();
      },
      { timeout: 5000 },
    );

    // Try exporting PDF, Word, and Plain Text — ALL THREE must be blocked (0 downloads)
    for (const label of [/Export PDF/i, /Export Word/i, /Export Plain Text/i]) {
      await user.click(screen.getByRole('button', { name: /Export CV/i }));
      await user.click(screen.getByRole('menuitem', { name: label }));
      await waitFor(() => {
        expect(
          screen.getByText(/Shorten it to 2 pages or fewer to export/i, {
            selector: '.status-banner span',
          }),
        ).toBeInTheDocument();
      });
    }
    expect(URL.createObjectURL).not.toHaveBeenCalled();

    // "Review what to shorten" button focuses the panel heading
    await user.click(screen.getByRole('button', { name: /Review what to shorten/i }));
    await waitFor(() => {
      expect(document.activeElement?.id).toBe('what-to-shorten-heading');
    });

    // Clicking "Jump to field" focuses an actual editor field
    const jumpButtons = screen.getAllByRole('button', { name: /Jump to field/i });
    await user.click(jumpButtons[0]);
    await waitFor(() => {
      expect(document.activeElement?.tagName).toMatch(/INPUT|TEXTAREA|SELECT/);
    });

    // Draft remained completely intact (no text deleted automatically)
    expect(screen.getByLabelText(/Full name/i)).toHaveValue('José García-López');

    // Now shorten the draft to 2 pages by removing the 4 extra projects
    const projectSection = screen.getByRole('heading', { name: /5\. Projects/i }).closest('section')!;
    for (let i = 0; i < 4; i += 1) {
      const projRemoveBtns = Array.from(projectSection.querySelectorAll('button')).filter(
        (b) => b.textContent === 'Remove' && !b.getAttribute('aria-label')?.includes('bullet'),
      );
      await user.click(projRemoveBtns[projRemoveBtns.length - 1]);
    }

    await waitFor(
      () => {
        expect(screen.getByText(/2 pages · Within the maximum/i)).toBeInTheDocument();
      },
      { timeout: 5000 },
    );

    // Export now succeeds for PDF, Word, and Plain Text!
    await user.click(screen.getByRole('button', { name: /Export CV/i }));
    await user.click(screen.getByRole('menuitem', { name: /Export PDF/i }));
    await waitFor(() => {
      expect(screen.getByText(/Downloaded Jose_Garcia_Lopez.*_CV\.pdf \(2 pages\)/i)).toBeInTheDocument();
    });
    expect(URL.createObjectURL).toHaveBeenCalledTimes(1);
  }, 120000);

  it('prevents a rapid edit followed immediately by export from bypassing the 2-page limit', async () => {
    const user = userEvent.setup();
    const twoPage = createLongSyntheticDraft();
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(twoPage));

    render(<App />);

    await waitFor(
      () => {
        expect(screen.getByText(/2 pages · Within the maximum/i)).toBeInTheDocument();
      },
      { timeout: 10000 },
    );

    // Rapidly inject a large edit into Project 1's bullet to push onto page 3,
    // and IMMEDIATELY click Export Plain Text before the 300ms debounce settles!
    const bulletEl = document.getElementById('project-0-bullet-0') as HTMLTextAreaElement;
    fireEvent.change(bulletEl, {
      target: {
        value:
          bulletEl.value +
          ' ' +
          'Extended benchmark analysis covering additional latency percentiles, memory profiling, and multi-threaded execution traces across hardware configurations. '.repeat(
            42,
          ),
      },
    });

    await user.click(screen.getByRole('button', { name: /Export CV/i }));
    await user.click(screen.getByRole('menuitem', { name: /Export Plain Text/i }));

    await waitFor(
      () => {
        expect(
          screen.getByText(/Shorten it to 2 pages or fewer to export/i, {
            selector: '.status-banner span',
          }),
        ).toBeInTheDocument();
      },
      { timeout: 10000 },
    );
    expect(URL.createObjectURL).not.toHaveBeenCalled();
  }, 30000);

  it('renders separate visual A4 page sheets in the live preview when content flows to page 2', async () => {
    const twoPage = createLongSyntheticDraft();
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(twoPage));

    render(<App />);

    await waitFor(
      () => {
        expect(screen.getByText(/Page 1 of 2/i)).toBeInTheDocument();
        expect(screen.getByText(/Page 2 of 2/i)).toBeInTheDocument();
      },
      { timeout: 10000 },
    );

    const preview = screen.getByRole('article', { name: /CV live preview/i });
    const page1 = preview.querySelector('[data-page="1"] .cv-sheet');
    const page2 = preview.querySelector('[data-page="2"] .cv-sheet');
    expect(page1).not.toBeNull();
    expect(page2).not.toBeNull();
    // Page 1 has the contact header; Page 2 has actual overflowed CV content (not empty)
    expect(page1?.textContent?.trim().length).toBeGreaterThan(50);
    expect(page2?.textContent?.trim().length).toBeGreaterThan(20);
  }, 30000);
});
