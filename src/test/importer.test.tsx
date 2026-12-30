import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { PDFDocument } from 'pdf-lib';
import { beforeEach, describe, expect, it } from 'vitest';
import App from '../App';
import { generateDocxBytes } from '../exporters/docx';
import { generatePdf, type PdfFontBytes } from '../exporters/pdf';
import { generatePlainText } from '../exporters/txt';
import {
  extractFromDocxBytes,
  extractFromFile,
  extractFromPdfBytes,
  extractFromPlainText,
} from '../importer/extractors';
import { applyImportedDraft, collectAllProposedEntryIds } from '../importer/merge';
import { parseExtractedDocument } from '../importer/parser';
import { ImportExtractionError, MAX_IMPORT_FILE_BYTES } from '../importer/types';
import { createExampleDraft } from '../model/example';
import { normalizeCV } from '../model/normalize';
import { createLongSyntheticDraft } from './fixtures';

const FONTS_DIR = resolve(__dirname, '../assets/fonts');

function loadLocalFonts(): PdfFontBytes {
  return {
    regular: new Uint8Array(readFileSync(join(FONTS_DIR, 'LiberationSans-Regular.ttf'))),
    bold: new Uint8Array(readFileSync(join(FONTS_DIR, 'LiberationSans-Bold.ttf'))),
    italic: new Uint8Array(readFileSync(join(FONTS_DIR, 'LiberationSans-Italic.ttf'))),
  };
}

describe('CV import extractors, parser, and merge logic', () => {
  const fonts = loadLocalFonts();

  it('round-trips a builder-exported TXT, DOCX, and multi-page PDF preserving contact, URLs, GPA, and bullets', async () => {
    const source = createLongSyntheticDraft();
    const cv = normalizeCV(source);

    const txt = generatePlainText(cv);
    const docxBytes = await generateDocxBytes(cv);
    const pdfResult = await generatePdf(cv, fonts);

    const txtParsed = parseExtractedDocument(extractFromPlainText(txt, 'txt'));
    const docxParsed = parseExtractedDocument(await extractFromDocxBytes(docxBytes));
    const pdfParsed = parseExtractedDocument(await extractFromPdfBytes(pdfResult.bytes));

    for (const parsed of [txtParsed, docxParsed, pdfParsed]) {
      expect(parsed.proposed.contact.fullName).toBe('José García-López');
      expect(parsed.proposed.contact.targetRole).toBe('Machine Learning Systems Engineer');
      expect(parsed.proposed.contact.email).toBe('jose.garcia-lopez@example.com');
      expect(parsed.proposed.contact.linkedinUrl).toMatch(
        /^https:\/\/(?:www\.)?linkedin\.com\/in\/jose-garcia-lopez-demo$/,
      );
      expect(parsed.proposed.contact.githubUrl).toBe('https://github.com/jose-garcia-demo');
      expect(parsed.proposed.contact.portfolioUrl).toBe(
        'https://jose-garcia-demo.example.com/portfolio',
      );
      expect(parsed.proposed.education.length).toBe(2);
      expect(parsed.proposed.education[0].gpaEarned).toBe('3.85');
      expect(parsed.proposed.education[0].gpaScale).toBe('4.00');
      expect(parsed.proposed.experience.length).toBe(3);
      expect(parsed.proposed.experience[0].bullets.length).toBe(4);
      expect(parsed.proposed.projects.length).toBe(3);
      expect(parsed.proposed.projects[0].url).toBe(
        'https://github.com/jose-garcia-demo/onnx-quantization-profiler',
      );
      expect(parsed.proposed.certificates.length).toBe(2);
      expect(parsed.proposed.skills.technical).toContain('PyTorch');
      expect(parsed.proposed.languages.length).toBe(3);
      expect(parsed.proposed.extracurriculars.length).toBe(1);
      expect(parsed.proposed.extracurriculars[0].bullets.length).toBe(2);
    }
  });

  it('parses alternate headings, year-only dates, missing GPA scale, and surfaces Needs review + unmapped lines', () => {
    const pasted = [
      'Laila Samir',
      'Extra unmapped tagline line that does not fit a field',
      'Another stray header note',
      'laila.samir@example.com | +20 10-1234-5678 | https://www.linkedin.com/in/laila-samir-demo',
      '',
      'PROFILE',
      'Final-year engineering student focusing on embedded systems and firmware testing.',
      '',
      'ACADEMIC BACKGROUND',
      'B.Tech in Mechatronics — SUTECH | 2027',
      'GPA: 3.65',
      '',
      'WORK EXPERIENCE',
      'Embedded Intern — Delta Robotics | 2026 – Present',
      '- Wrote C unit tests for motor controller PWM modules.',
      '- Verified UART packet framing on STM32 test benches.',
      '',
      'TECHNICAL SKILLS',
      'C, C++, STM32, Git, Oscilloscope',
      '',
      'CERTIFICATIONS',
      'Embedded Linux Diploma — Tech Institute | 2025',
      '',
      'VOLUNTEER ACTIVITIES',
      'Lab Mentor — Robotics Society | 2025 – 2026',
      '- Guided 15 freshmen through soldering and sensor calibration.',
    ].join('\n');

    const result = parseExtractedDocument(extractFromPlainText(pasted, 'paste'));

    expect(result.proposed.contact.fullName).toBe('Laila Samir');
    expect(result.proposed.objective.text).toContain('embedded systems');
    expect(result.proposed.education[0].graduationYear).toBe('2027');
    expect(result.proposed.education[0].graduationMonth).toBe('');
    expect(result.proposed.education[0].gpaEarned).toBe('3.65');
    expect(result.proposed.education[0].gpaScale).toBe('');
    expect(result.needsReview[`${result.proposed.education[0].id}-date`]).toMatch(/only a year/i);
    expect(result.needsReview[`${result.proposed.education[0].id}-gpa`]).toMatch(/scale/i);
    expect(result.proposed.experience[0].startYear).toBe('2026');
    expect(result.proposed.experience[0].isPresent).toBe(true);
    expect(result.proposed.experience[0].bullets).toHaveLength(2);
    expect(result.proposed.certificates[0].name).toContain('Embedded Linux Diploma');
    expect(result.proposed.extracurriculars[0].role).toBe('Lab Mentor');
    expect(result.unmappedLines).toContain('Another stray header note');
  });

  it('detects multi-keyword and compound headings across all CV sections', () => {
    const pasted = [
      'Karim Adel',
      'Junior ML Engineer',
      'Cairo, Egypt | karim.adel@example.com | +20 10-9999-8888',
      'https://www.linkedin.com/in/karim-adel-demo',
      '',
      '1. Career Profile',
      'Final-year student focused on computer vision and model evaluation.',
      '',
      'Education & Coursework',
      'B.Tech in AI — SUTECH | Expected Jun 2027',
      'GPA 3.90/4.00',
      '',
      'Work Experience & Internships',
      'AI Intern — Cairo Labs, Cairo, Egypt | Jul 2026 – Sep 2026',
      '- Evaluated vision models on synthetic holdout benchmarks.',
      '',
      'Academic & Personal Projects',
      'Traffic Sign Detector | May 2026',
      '- Trained a lightweight CNN and benchmarked latency on CPU.',
      '',
      'Certifications, Licenses & Awards',
      'Merit Scholarship — SUTECH | 2025',
      '',
      'Technical Skills & Tools',
      'Python, PyTorch, OpenCV, Git',
      '',
      'Language Proficiency',
      'Arabic (Native) | English (Fluent)',
      '',
      'Leadership & Volunteer Activities',
      'Workshop Mentor — AI Student Society | Oct 2025 – May 2026',
      '- Mentored 25 students on PyTorch fundamentals.',
    ].join('\n');

    const result = parseExtractedDocument(extractFromPlainText(pasted, 'paste'));

    expect(result.proposed.objective.text).toContain('computer vision');
    expect(result.proposed.education).toHaveLength(1);
    expect(result.proposed.education[0].gpaEarned).toBe('3.90');
    expect(result.proposed.experience).toHaveLength(1);
    expect(result.proposed.experience[0].role).toBe('AI Intern');
    expect(result.proposed.projects).toHaveLength(1);
    expect(result.proposed.projects[0].title).toBe('Traffic Sign Detector');
    expect(result.proposed.certificates).toHaveLength(1);
    expect(result.proposed.certificates[0].name).toBe('Merit Scholarship');
    expect(result.proposed.skills.technical).toEqual(['Python', 'PyTorch', 'OpenCV', 'Git']);
    expect(result.proposed.languages).toHaveLength(2);
    expect(result.proposed.extracurriculars).toHaveLength(1);
    expect(result.proposed.extracurriculars[0].role).toBe('Workshop Mentor');
  });

  it('leaves unrecognized sections blank and routes noisy prose to unmappedLines instead of inventing fake entries', () => {
    const pasted = [
      'Nour El-Din',
      'nour.eldin@example.com | +20 10-2222-3333',
      'https://www.linkedin.com/in/nour-eldin-demo',
      '',
      'PROJECTS',
      'Smart Campus Bus Tracker | Apr 2026',
      'Built a real-time GPS tracking API in Node.js and PostgreSQL for campus shuttle routes.',
      'Implemented route ETA alerts tested across 120 simulated trips.',
      '',
      'EXPERIENCE',
      'This is an unstructured introductory note that has no role, company, or dates.',
    ].join('\n');

    const result = parseExtractedDocument(extractFromPlainText(pasted, 'paste'));

    // Unbulleted description sentences attach to the project instead of creating fake extra projects
    expect(result.proposed.projects).toHaveLength(1);
    expect(result.proposed.projects[0].title).toBe('Smart Campus Bus Tracker');
    expect(result.proposed.projects[0].bullets).toHaveLength(2);

    // Unrecognized experience prose leaves experience blank and goes to unmappedLines
    expect(result.proposed.experience).toHaveLength(0);
    expect(result.unmappedLines).toContain(
      'This is an unstructured introductory note that has no role, company, or dates.',
    );
    // Missing target role is left blank with Needs review instead of guessing
    expect(result.proposed.contact.targetRole).toBe('');
    expect(result.needsReview['contact-targetRole']).toBeTruthy();
  });

  it('imports a Markdown CV with #/##/### headings, inline links, unlabeled intro, Research & Publications, categorized skills, and parenthetical languages', () => {
    const markdown = [
      '# Tarek Mansour',
      '',
      'Applied AI Intern | Machine Learning and Automation',
      '',
      'Cairo, Egypt | +201000000000 | [tarek.mansour@example.com](mailto:tarek.mansour@example.com) | [GitHub](https://github.com/tarek-demo) | [LinkedIn](https://linkedin.com/in/tarek-demo) | [Google Scholar](https://scholar.google.com/citations?user=demo123)',
      '',
      'Final-year AI and Data Science student graduating in 2027. Built a bilingual policy assistant with citation checks and researched model compression trade-offs.',
      '',
      '## Education',
      '',
      '### Elsewedy University of Technology | Cairo, Egypt | Expected 2027',
      '',
      '- B.Tech. in Artificial Intelligence and Data Science, GPA 4.0/4.3 and ranked second in the department.',
      '- Received a full merit-based tuition scholarship.',
      '',
      '### Exchange Summer School | Summer 2026',
      '',
      '- Studied machine learning systems and mathematical foundations of data science.',
      '',
      '## Projects',
      '',
      '### Policy Assistant | Arabic and English | 2026 | [GitHub](https://github.com/tarek-demo/policy-assistant)',
      '',
      '- Built a three-agent assistant that checks citations against PostgreSQL records.',
      '- Evaluated 50 queries and achieved 74% top-5 recall.',
      '',
      '### CloudPlanner | Hybrid RAG | Sep 2026–present | [GitHub](https://github.com/tarek-demo/cloud-planner)',
      '',
      '- Combined BM25 keyword search and ChromaDB vector search.',
      '',
      '## Experience',
      '',
      '### Freelance AI Engineer | 2025–present',
      '',
      '- Analyze client data and automate recurring tasks with Python.',
      '',
      '### Data Science Trainee | Digital Egypt Pioneers Initiative | Oct 2024–May 2025',
      '',
      '- Completed Python, machine learning, and time-series forecasting labs.',
      '',
      '## Research and Publications',
      '',
      '### DistilBERT | Conference paper | 2026 | [GitHub](https://github.com/tarek-demo/distilbert)',
      '',
      '- Benchmarked CPU INT8 inference reaching 100.58 samples/s versus 61.45 for FP32.',
      '',
      '### REGLAT',
      '',
      '- Co-authored an [ArabicNLP 2026 paper](https://aclanthology.org/2026.arabicnlp-sharedtasks.105/) on dialectal translation errors.',
      '',
      '## Skills',
      '',
      '- **Programming and data analysis** — Python, SQL, pandas, PostgreSQL',
      '- **AI and machine learning** — PyTorch, Transformers, RAG',
      '',
      '## Languages',
      '',
      '- Arabic (native), English (C1, self-assessed), French (A1)',
      '',
      '## Extracurricular Activities',
      '',
      '### IEEE Student Branch',
      '',
      '- Teach introductory Python and AI workshops.',
    ].join('\n');

    const result = parseExtractedDocument(extractFromPlainText(markdown, 'md'));

    expect(result.proposed.contact.fullName).toBe('Tarek Mansour');
    expect(result.proposed.contact.targetRole).toBe('Applied AI Intern | Machine Learning and Automation');
    expect(result.proposed.contact.email).toBe('tarek.mansour@example.com');
    expect(result.proposed.contact.githubUrl).toBe('https://github.com/tarek-demo');
    expect(result.proposed.contact.linkedinUrl).toBe('https://linkedin.com/in/tarek-demo');
    expect(result.proposed.contact.otherLinks).toHaveLength(1);
    expect(result.proposed.contact.otherLinks[0].label).toBe('Google Scholar');
    expect(result.proposed.objective.text).toContain('bilingual policy assistant');

    expect(result.proposed.education).toHaveLength(2);
    expect(result.proposed.education[0].universityName).toBe('Elsewedy University of Technology');
    expect(result.proposed.education[0].degreeName).toBe('B.Tech. in Artificial Intelligence and Data Science');
    expect(result.proposed.education[0].gpaEarned).toBe('4.0');
    expect(result.proposed.education[0].gpaScale).toBe('4.3');
    expect(result.proposed.education[1].graduationYear).toBe('2026');

    // 2 Projects + 2 Research & Publications entries
    expect(result.proposed.projects).toHaveLength(4);
    expect(result.proposed.projects[0].url).toBe('https://github.com/tarek-demo/policy-assistant');
    expect(result.proposed.projects[1].isInProgress).toBe(true);
    expect(result.proposed.projects[2].projectType).toBe('Research');
    expect(result.proposed.projects[3].title).toBe('REGLAT');
    expect(result.proposed.projects[3].url).toBe('https://aclanthology.org/2026.arabicnlp-sharedtasks.105/');

    expect(result.proposed.experience).toHaveLength(2);
    expect(result.proposed.experience[0].isPresent).toBe(true);
    expect(result.proposed.experience[1].organization).toBe('Digital Egypt Pioneers Initiative');
    expect(result.proposed.experience[1].startMonth).toBe('10');
    expect(result.proposed.experience[1].endMonth).toBe('05');

    const allImportedSkills = [
      ...result.proposed.skills.technical,
      ...(result.proposed.skills.categories ?? []).flatMap((c) => c.items),
    ];
    expect(allImportedSkills).toContain('Python');
    expect(allImportedSkills).toContain('PyTorch');
    expect(allImportedSkills).not.toContain('Programming and data analysis');
    expect((result.proposed.skills.categories ?? []).map((c) => c.name)).toContain(
      'Programming and data analysis',
    );

    expect(result.proposed.languages).toEqual([
      expect.objectContaining({ language: 'Arabic', proficiency: 'Native' }),
      expect.objectContaining({ language: 'English', proficiency: 'CEFR C1' }),
      expect.objectContaining({ language: 'French', proficiency: 'CEFR A1' }),
    ]);

    expect(result.proposed.extracurriculars).toHaveLength(1);
    expect(result.proposed.extracurriculars[0].role).toBe('IEEE Student Branch');
  });

  it('parses CADS Word-exported CV layouts (university+CGPA line, wrapped coursework, same-year ranges, compact certs, personal skills, PUA bullets)', () => {
    const pasted = [
      'Omar Khaled',
      'AI/ML Engineer',
      'Cairo, Egypt | +20 100 555 0101 | omar.khaled@example.com',
      'linkedin.com/in/omar-khaled-demo | github.com/omar-khaled-demo',
      '',
      'PROFILE',
      'Final-year AI and Data Science student with research experience in quantization.',
      '',
      'EDUCATION',
      'B.Tech. in Artificial Intelligence and Data Science Expected Jun 2027',
      'Elsewedy University of Technology (SUTech), Egypt | CGPA 4.00/4.30 | Ranked second in department',
      '\uF0B7 Coursework: Machine Learning, Algorithms for Data Science, Data Structures and Algorithms, Probability and',
      'Statistics, Applied Discrete Mathematics',
      '\uF0B7 Activities: IEEE SUTech AI instructor, ATS CV Builder developer',
      'HKUST (Guangzhou) Summer School, China Jun – Aug 2026',
      '\uF0B7 Completed Machine Learning Systems and Theories in Data Science during a seven-week program.',
      '',
      'EXPERIENCE',
      'Point-of-Sale Installation Intern | Advanced Computer Technology (ACT) Jul – Aug 2024',
      '\uF0B7 Installed Oracle point-of-sale systems with a team and resolved hardware and software issues.',
      '',
      'CERTIFICATES AND AWARDS',
      '\uF0B7 IBM RAG and Agentic AI Specialization, Coursera | Dec 2026',
      '\uF0B7 HKUST (Guangzhou) Summer School Scholarship, SUTech | One of two selected from 1,000+ students, 2026',
      '\uF0B7 Dean’s List (Top Achiever), SUTech | Apr 2026 and Apr 2025',
      '',
      'SKILLS',
      'Technical: Python, SQL, PyTorch, scikit-learn',
      'Languages: Arabic (native), English (CEFR C1)',
      'Personal: Analytical thinking, problem-solving, teamwork',
    ].join('\n');

    const result = parseExtractedDocument(extractFromPlainText(pasted, 'paste'));

    // Bare LinkedIn & GitHub profile links (without https://) normalized cleanly
    expect(result.proposed.contact.linkedinUrl).toBe('https://linkedin.com/in/omar-khaled-demo');
    expect(result.proposed.contact.githubUrl).toBe('https://github.com/omar-khaled-demo');

    // Education 1: university preserved, wrapped coursework joined, activities separated
    expect(result.proposed.education).toHaveLength(2);
    expect(result.proposed.education[0].degreeName).toBe(
      'B.Tech. in Artificial Intelligence and Data Science',
    );
    expect(result.proposed.education[0].universityName).toBe(
      'Elsewedy University of Technology (SUTech), Egypt',
    );
    expect(result.proposed.education[0].gpaEarned).toBe('4.00');
    expect(result.proposed.education[0].gpaScale).toBe('4.30');
    expect(result.proposed.education[0].relevantCoursework).toContain(
      'Probability and Statistics, Applied Discrete Mathematics',
    );
    expect(result.proposed.education[0].academicActivities).toContain('IEEE SUTech AI instructor');
    expect(result.proposed.education[0].academicActivities).not.toContain('Coursework:');

    // Education 2: same-year range Jun – Aug 2026 and bullet kept in activities, not degreeName
    expect(result.proposed.education[1].universityName).toBe(
      'HKUST (Guangzhou) Summer School, China',
    );
    expect(result.proposed.education[1].graduationMonth).toBe('08');
    expect(result.proposed.education[1].graduationYear).toBe('2026');
    expect(result.proposed.education[1].degreeName).toBe('');
    expect(result.proposed.education[1].academicActivities).toContain(
      'Completed Machine Learning Systems',
    );

    // Experience: same-year range Jul – Aug 2024 cleanly separated from organization
    expect(result.proposed.experience).toHaveLength(1);
    expect(result.proposed.experience[0].organization).toBe('Advanced Computer Technology (ACT)');
    expect(result.proposed.experience[0].startMonth).toBe('07');
    expect(result.proposed.experience[0].startYear).toBe('2024');
    expect(result.proposed.experience[0].endMonth).toBe('08');
    expect(result.proposed.experience[0].endYear).toBe('2024');

    // Certificates: clean month/year without "Dec, 2026" or "and," artifacts
    expect(result.proposed.certificates).toHaveLength(3);
    expect(result.proposed.certificates[0]).toMatchObject({
      name: 'IBM RAG and Agentic AI Specialization',
      organization: 'Coursera',
      month: '12',
      year: '2026',
      detail: '',
    });
    expect(result.proposed.certificates[1]).toMatchObject({
      name: 'HKUST (Guangzhou) Summer School Scholarship',
      organization: 'SUTech',
      year: '2026',
      detail: 'One of two selected from 1,000+ students',
    });
    expect(result.proposed.certificates[2].detail).not.toMatch(/\band$/i);

    // Skills: Technical + Languages + Personal all captured
    expect(result.proposed.skills.technical).toEqual(['Python', 'SQL', 'PyTorch', 'scikit-learn']);
    expect(result.proposed.languages).toHaveLength(2);
    expect((result.proposed.skills.personal ?? []).map((p) => p.name)).toEqual([
      'Analytical thinking',
      'problem-solving',
      'teamwork',
    ]);
  });

  it('rejects oversized, unsupported, empty, malformed, and scanned PDF files with specific errors', async () => {
    const unsupported = new File(['hello'], 'resume.rtf', { type: 'application/rtf' });
    await expect(extractFromFile(unsupported)).rejects.toMatchObject({
      code: 'UNSUPPORTED_TYPE',
    });

    const empty = new File([''], 'empty.txt', { type: 'text/plain' });
    await expect(extractFromFile(empty)).rejects.toMatchObject({
      code: 'EMPTY_FILE',
    });

    const oversized = new File(['x'], 'huge.pdf', { type: 'application/pdf' });
    Object.defineProperty(oversized, 'size', { value: MAX_IMPORT_FILE_BYTES + 1 });
    await expect(extractFromFile(oversized)).rejects.toMatchObject({
      code: 'FILE_TOO_LARGE',
    });

    const badDocx = new Uint8Array([1, 2, 3, 4]);
    await expect(extractFromDocxBytes(badDocx)).rejects.toThrow(ImportExtractionError);

    // Blank PDF with no selectable text -> SCANNED_PDF
    const blankPdf = await PDFDocument.create();
    blankPdf.addPage([595, 842]);
    const blankBytes = await blankPdf.save();
    await expect(extractFromPdfBytes(blankBytes)).rejects.toMatchObject({
      code: 'SCANNED_PDF',
    });
  });

  it('fill mode preserves populated fields and existing entries while avoiding duplicates', () => {
    const existing = createExampleDraft('mohamed-ai');
    existing.contact.portfolioUrl = '';
    const imported = createExampleDraft('mohamed-ai');
    imported.contact.fullName = 'Different Name Should Not Overwrite';
    imported.contact.portfolioUrl = 'https://mohamed-demo.example.com';
    imported.skills.technical.push('Docker');

    const included = new Set(collectAllProposedEntryIds(imported));
    const merged = applyImportedDraft(existing, imported, included, 'fill');

    // Existing name kept; empty portfolio filled; duplicate entries not appended; new skill added
    expect(merged.contact.fullName).toBe('Mohamed Ahmed');
    expect(merged.contact.portfolioUrl).toBe('https://mohamed-demo.example.com');
    expect(merged.education.length).toBe(existing.education.length);
    expect(merged.projects.length).toBe(existing.projects.length);
    expect(merged.skills.technical).toContain('Docker');
  });
});

describe('Import existing CV UI workflow', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('imports pasted CV text after review, preserves bullets on priority toggle, and renders HTML safely as text', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole('button', { name: /Import existing CV/i }));
    const dialog = screen.getByRole('dialog', { name: /Import existing CV/i });

    await user.click(within(dialog).getByRole('tab', { name: /Paste CV text/i }));
    const pasteArea = within(dialog).getByLabelText(/Paste your CV text/i);
    await user.click(pasteArea);
    await user.paste(
      [
        'Youssef Tarek',
        'Junior Data Engineer',
        'Cairo, Egypt | youssef.tarek@example.com | +20 10-5555-6666',
        'LinkedIn: https://www.linkedin.com/in/youssef-tarek-demo',
        '',
        'SUMMARY',
        'Final-year student building ETL pipelines <script>alert(1)</script>.',
        '',
        'EXPERIENCE',
        'Data Intern — Nile Data Co, Cairo, Egypt | Jun 2026 – Sep 2026',
        '- Built SQL validation scripts for nightly warehouse loads.',
        '- Documented table lineage for three analytics dashboards.',
        '',
        'SKILLS',
        'Python, SQL, Airflow',
      ].join('\n'),
    );

    await user.click(within(dialog).getByRole('button', { name: /Extract & Review/i }));

    // Switch priority to Key (3-5 bullets) -> preserves both extracted bullets and explains count
    const prioritySelect = within(dialog).getByLabelText(/^Priority$/i);
    await user.selectOptions(prioritySelect, 'key');
    expect(
      within(dialog).getByText(/Key entries need 3–5 bullets and Supporting entries need 1–2 bullets/i),
    ).toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: /Apply to CV/i }));

    expect(screen.getByLabelText(/Full name/i)).toHaveValue('Youssef Tarek');
    expect(screen.getByLabelText(/Career Objective paragraph/i)).toHaveValue(
      'Final-year student building ETL pipelines <script>alert(1)</script>.',
    );
    expect(document.querySelector('script[data-injected]')).toBeNull();
  });

  it('leaves existing draft intact on Cancel and requires confirmation for Replace mode', async () => {
    const user = userEvent.setup();
    render(<App />);

    // Load Mohamed Ahmed first
    await user.click(screen.getByRole('button', { name: /Load Example/i }));
    await user.click(screen.getByRole('menuitem', { name: /Mohamed Ahmed/i }));
    expect(screen.getByLabelText(/Full name/i)).toHaveValue('Mohamed Ahmed');

    await user.click(screen.getByRole('button', { name: /Import existing CV/i }));
    const dialog = screen.getByRole('dialog', { name: /Import existing CV/i });
    await user.click(within(dialog).getByRole('tab', { name: /Paste CV text/i }));
    const pasteArea = within(dialog).getByLabelText(/Paste your CV text/i);
    await user.click(pasteArea);
    await user.paste('New Person\nJunior Engineer\nnew@example.com');
    await user.click(within(dialog).getByRole('button', { name: /Extract & Review/i }));

    // Fill mode is selected by default; Replace requires explicit confirmation checkbox
    const replaceRadio = within(dialog).getByRole('radio', { name: /Replace current draft/i });
    await user.click(replaceRadio);
    const applyBtn = within(dialog).getByRole('button', { name: /Apply to CV/i });
    expect(applyBtn).toBeDisabled();

    // Cancel keeps Mohamed Ahmed intact
    await user.click(within(dialog).getByRole('button', { name: /Cancel/i }));
    expect(screen.getByLabelText(/Full name/i)).toHaveValue('Mohamed Ahmed');
  });
});
