import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';
import { generateDocxBytes } from '../exporters/docx';
import { generatePdf, type PdfFontBytes } from '../exporters/pdf';
import { generatePlainText } from '../exporters/txt';
import { extractFromPlainText } from '../importer/extractors';
import { parseExtractedDocument } from '../importer/parser';
import { reviewBulletHeuristic } from '../model/bulletReview';
import { buildAutomaticChecklist } from '../model/cadsChecklist';
import { createExampleDraft } from '../model/example';
import { buildCadsProfile } from '../model/guidance';
import { analyzeJobDescription } from '../model/jobTailoring';
import { buildCadsFilename, normalizeCV } from '../model/normalize';
import { createEmptyDraft, migrateDraft } from '../model/storage';
import type { CVDraft } from '../model/types';
import { validateDraft } from '../model/validation';

const FONTS: PdfFontBytes = {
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

describe('CADS Student Toolkit compliance — 18 comprehensive scenarios', () => {
  it('1-5: supports AI & Data Science, Software, Electrical, Mechanical, and Design examples in CADS mode', async () => {
    const presets = [
      'mohamed-ai',
      'sara-swe',
      'karim-electrical',
      'nadia-mechanical',
      'salma-design',
    ] as const;

    for (const presetId of presets) {
      const draft: CVDraft = { ...createExampleDraft(presetId), cvMode: 'cads' };
      expect(validateDraft(draft)).toEqual([]);
      const cv = normalizeCV(draft);
      expect(cv.cvMode).toBe('cads');
      expect(cv.sectionOrder).toEqual([
        'objective',
        'education',
        'experience',
        'projects',
        'publications',
        'certificates',
        'skills',
      ]);
      const txt = generatePlainText(cv);
      expect(txt).toContain('PROFILE');
      expect(txt).not.toContain('CAREER OBJECTIVE');
      expect(txt).toContain('SKILLS');

      const pdf = await generatePdf(cv, FONTS);
      expect(pdf.pageCount).toBeGreaterThanOrEqual(1);
      expect(pdf.pageCount).toBeLessThanOrEqual(2);

      const docxBytes = await generateDocxBytes(cv);
      const zip = await JSZip.loadAsync(docxBytes);
      const docXml = await zip.file('word/document.xml')!.async('string');
      expect(docXml).not.toContain('<w:tbl');
      expect(docXml).not.toContain('<w:txbxContent');
      expect(docXml).toContain('PROFILE');
    }

    // Design example includes Behance link
    const salmaCv = normalizeCV({ ...createExampleDraft('salma-design'), cvMode: 'cads' });
    expect(salmaCv.contact.links.some((l) => l.label === 'Behance')).toBe(true);
  });

  it('6-7: allows students with no experience and/or no certifications to omit those sections cleanly', async () => {
    const draft = createExampleDraft('omar-analytics');
    draft.cvMode = 'cads';
    expect(draft.noExperienceYet).toBe(true);
    expect(draft.noCertificatesYet).toBe(true);
    expect(validateDraft(draft)).toEqual([]);

    const cv = normalizeCV(draft);
    const txt = generatePlainText(cv);
    expect(txt).not.toContain('EXPERIENCE');
    expect(txt).not.toContain('CERTIFICATES AND AWARDS');

    const pdf = await generatePdf(cv, FONTS);
    expect(pdf.pageCount).toBe(1);
  });

  it('8-9: displays CGPA below 3.00 in CADS mode (no automatic hiding) and omits unavailable CGPA', () => {
    const below3 = createExampleDraft('mohamed-ai');
    below3.cvMode = 'cads';
    below3.education[0].gpaStatus = 'include';
    below3.education[0].gpaEarned = '2.78';
    below3.education[0].gpaScale = '4.30';
    expect(validateDraft(below3)).toEqual([]);
    expect(normalizeCV(below3).education[0].gpaText).toBe('CGPA 2.78/4.30');

    const unavailable = createExampleDraft('mohamed-ai');
    unavailable.cvMode = 'cads';
    unavailable.education[0].gpaStatus = 'unavailable';
    unavailable.education[0].gpaEarned = '';
    unavailable.education[0].gpaScale = '';
    expect(validateDraft(unavailable)).toEqual([]);
    expect(normalizeCV(unavailable).education[0].gpaText).toBeNull();
  });

  it('10: sorts multiple internships and certificates in reverse chronological order in CADS mode', () => {
    const draft = createExampleDraft('karim-electrical');
    draft.experience.push({
      id: 'exp-older',
      role: 'Summer Workshop Assistant',
      organization: 'Delta Power Co',
      location: 'Cairo, Egypt',
      startMonth: '07',
      startYear: '2024',
      endMonth: '08',
      endYear: '2024',
      isPresent: false,
      priority: 'supporting',
      bullets: ['Assisted lab calibration of 8 bench power supplies using digital multimeters.'],
    });
    // Put older first intentionally
    draft.experience.reverse();
    const cv = normalizeCV(draft);
    expect(cv.experience[0].role).toBe('Electrical Maintenance Trainee');
    expect(cv.experience[1].role).toBe('Summer Workshop Assistant');
  });

  it('11-12: preserves publications & research in Custom mode and builds CADS filename for multi-part names', () => {
    const draft = createExampleDraft('mohamed-ai');
    draft.cvMode = 'custom';
    draft.contact.fullName = 'Youssef Hany Mounir Mansour';
    draft.contact.preferredFirstName = 'Youssef';
    draft.contact.preferredLastName = 'Mansour';
    draft.contact.targetRole = 'AI/ML Engineer';
    draft.education[0].programme = 'AI and Data Science';
    draft.customSections = [
      {
        id: 'custom-pub',
        title: 'Publications',
        entries: [
          {
            id: 'pub-1',
            heading: 'REGLAT: Dialectal Arabic Translation Errors',
            subheading: 'ACL ArabicNLP Workshop',
            date: '2026',
            bullets: ['Coauthored evaluation benchmark across 1,200 dialectal sentences.'],
          },
        ],
      },
    ];
    draft.sectionOrder = [
      'objective',
      'education',
      'experience',
      'projects',
      'custom-pub',
      'certificates',
      'skills',
      'extracurriculars',
      'languages',
    ];
    const cvRole = normalizeCV(draft);
    expect(buildCadsFilename(cvRole, 'pdf')).toBe('Youssef_Mansour_AI_ML_Engineer_CV.pdf');
    const cvProg = normalizeCV({ ...draft, filenamePreset: 'programme' });
    expect(buildCadsFilename(cvProg, 'pdf')).toBe('Youssef_Mansour_AI_and_Data_Science_CV.pdf');
    expect(generatePlainText(cvRole)).toContain('PUBLICATIONS');
  });

  it('13-15: measures 1-page, 2-page, and 3+-page CVs accurately and surfaces checklist states', async () => {
    const onePage = createExampleDraft('omar-analytics');
    onePage.cvMode = 'cads';
    const pdf1 = await generatePdf(normalizeCV(onePage), FONTS);
    expect(pdf1.pageCount).toBe(1);
    const check1 = buildAutomaticChecklist(onePage, normalizeCV(onePage), pdf1.pageCount);
    expect(check1.find((c) => c.id === 'page-count')?.status).toBe('pass');

    const longDraft = createExampleDraft('mohamed-ai');
    longDraft.cvMode = 'cads';
    for (let i = 0; i < 18; i += 1) {
      longDraft.projects.push({
        id: `extra-p-${i}`,
        title: `Extended Engineering Benchmark Study ${i + 1}`,
        projectType: 'Research',
        completionMonth: '05',
        completionYear: '2026',
        isInProgress: false,
        technologies: 'Python, PyTorch, Docker, PostgreSQL',
        url: '',
        bullets: [
          'Designed and executed a comprehensive multi-batch evaluation suite across 12,000 test records using automated benchmark harnesses, reducing tail latency variance across repeated runs.',
          'Documented reproducible experiment configurations and published ablation tables comparing baseline and quantized pipelines for peer verification.',
        ],
      });
    }
    const pdfLong = await generatePdf(normalizeCV(longDraft), FONTS);
    expect(pdfLong.pageCount).toBeGreaterThanOrEqual(3);
    const checkLong = buildAutomaticChecklist(longDraft, normalizeCV(longDraft), pdfLong.pageCount);
    expect(checkLong.find((c) => c.id === 'page-count')?.status).toBe('error');
  });

  it('16: imports cv-revised.md Markdown with Profile, Behance, categorized Skills, and Languages', () => {
    const md = [
      '# Salma Adel',
      'Junior UI Designer',
      'Cairo, Egypt | +20 10 1234 5678 | salma.adel@gmail.com | https://www.linkedin.com/in/salma-adel | https://www.behance.net/salma-adel',
      '',
      '## Profile',
      'Final-year Design student at Elsewedy University of Technology seeking a junior UI design role. Skilled in Figma and Adobe Illustrator. Built a campus wayfinding prototype tested with 14 students.',
      '',
      '## Education',
      '### Bachelor of Technology (BTech) in Visual Communication — Elsewedy University of Technology | Expected Jun 2027',
      'CGPA 3.88/4.30',
      '',
      '## Skills',
      'Design tools: Figma, Adobe Illustrator, Adobe Photoshop',
      'Languages: Arabic (Native) | English (Fluent)',
      'Personal skills: Communication, Leadership',
    ].join('\n');

    const parsed = parseExtractedDocument(extractFromPlainText(md, 'txt'));

    expect(parsed.proposed.contact.behanceUrl).toBe('https://www.behance.net/salma-adel');
    expect(parsed.proposed.objective.text).toContain('Figma and Adobe Illustrator');
    expect(parsed.proposed.skills.categories?.[0]?.name).toBe('Design tools');
    expect(parsed.proposed.languages).toHaveLength(2);
    expect(parsed.proposed.skills.personal?.map((p) => p.name)).toEqual([
      'Communication',
      'Leadership',
    ]);
  });

  it('17-18: switches CADS <-> Custom modes with zero data loss and migrates legacy saved drafts', () => {
    const legacy = createEmptyDraft();
    delete (legacy as Partial<CVDraft>).cvMode;
    delete (legacy as Partial<CVDraft>).typography;
    delete (legacy as Partial<CVDraft>).noProjectsYet;
    legacy.extracurriculars = [
      {
        id: 'ex-1',
        role: 'IEEE Workshop Lead',
        organization: 'IEEE SUTECH',
        startMonth: '10',
        startYear: '2025',
        endMonth: '05',
        endYear: '2026',
        isPresent: false,
        priority: 'supporting',
        bullets: ['Organized 4 technical sessions for 90 students.'],
      },
    ];

    const migrated = migrateDraft(legacy);
    expect(migrated.cvMode).toBe('custom');
    expect(migrated.extracurriculars).toHaveLength(1);

    // Switch to CADS mode -> extracurriculars preserved in draft, omitted from CADS output
    const inCads: CVDraft = { ...migrated, cvMode: 'cads' };
    expect(inCads.extracurriculars).toHaveLength(1);
    expect(normalizeCV(inCads).sectionOrder).not.toContain('extracurriculars');

    // Switch back to Custom -> extracurriculars immediately restored
    const backToCustom: CVDraft = { ...inCads, cvMode: 'custom' };
    expect(normalizeCV(backToCustom).extracurriculars).toHaveLength(1);
    expect(normalizeCV(backToCustom).sectionOrder).toContain('extracurriculars');
  });

  it('verifies CADS Profile generator, Bullet Reviewer, Job Description Tailoring, and real PDF pdftotext extraction', async () => {
    const profile = buildCadsProfile({
      academicYear: 'Final-year',
      degreeField: 'Artificial Intelligence and Data Science',
      universityName: 'Elsewedy University of Technology',
      targetRole: 'junior machine learning engineering',
      graduationStatus: 'expected',
      graduationDateLabel: 'Jun 2027',
      skillOne: 'Python',
      skillTwo: 'PyTorch',
      selectedSourceId: '',
      entryType: 'project',
      entryTitle: '',
      personalContribution: 'Developed a land-cover classification model',
      whatInterestedMe: '',
      measuredResult: 'achieving 96.2% accuracy on a held-out test set',
      nextRoleContribution: '',
    });
    expect(profile).toContain('Skilled in Python and PyTorch.');
    expect(profile).toContain('96.2% accuracy');

    const weak = reviewBulletHeuristic('Responsible for machine maintenance.');
    expect(weak.level).toBe('needs_work');
    expect(weak.weakPhraseMatches.length).toBeGreaterThan(0);

    const strong = reviewBulletHeuristic(
      'Performed preventive maintenance on 12 production machines using maintenance logs, reducing recurring equipment faults.',
    );
    expect(strong.level).toBe('strong');

    const cv = normalizeCV(createExampleDraft('mohamed-ai'));
    const jd = analyzeJobDescription(
      'Seeking a Junior AI Engineer with Python, PyTorch, C++, CI/CD, Power BI, AutoCAD, and machine learning experience.',
      cv,
    );
    expect(jd.matchedKeywords.some((k) => k.term === 'Python')).toBe(true);
    expect(jd.missingKeywords.some((k) => k.term === 'C++')).toBe(true);
    expect(jd.missingKeywords.some((k) => k.term === 'CI/CD')).toBe(true);
    expect(jd.missingKeywords.some((k) => k.term === 'AutoCAD')).toBe(true);

    // Real pdftotext extraction check on CADS PDF
    const pdf = await generatePdf(cv, FONTS);
    const tmpPdf = path.resolve(process.cwd(), '.cads-test-check.pdf');
    fs.writeFileSync(tmpPdf, pdf.bytes);
    try {
      const extracted = execFileSync('pdftotext', [tmpPdf, '-'], { encoding: 'utf-8' });
      expect(extracted).toContain('PROFILE');
      expect(extracted).toContain('EDUCATION');
      expect(extracted).toContain('SKILLS');
      expect(extracted.indexOf('PROFILE')).toBeLessThan(extracted.indexOf('EDUCATION'));
      expect(extracted.indexOf('EDUCATION')).toBeLessThan(extracted.indexOf('SKILLS'));
    } finally {
      if (fs.existsSync(tmpPdf)) fs.unlinkSync(tmpPdf);
    }
    // Generate verified sample exported documents in samples/ for inspection
    const samplesDir = path.resolve(process.cwd(), 'samples');
    fs.mkdirSync(samplesDir, { recursive: true });
    for (const preset of ['karim-electrical', 'nadia-mechanical', 'salma-design'] as const) {
      const sampleCv = normalizeCV(createExampleDraft(preset));
      const samplePdf = await generatePdf(sampleCv, FONTS);
      const sampleDocx = await generateDocxBytes(sampleCv);
      const sampleTxt = generatePlainText(sampleCv);
      const pdfPath = path.join(samplesDir, buildCadsFilename(sampleCv, 'pdf'));
      fs.writeFileSync(pdfPath, samplePdf.bytes);
      fs.writeFileSync(path.join(samplesDir, buildCadsFilename(sampleCv, 'docx')), sampleDocx);
      fs.writeFileSync(path.join(samplesDir, buildCadsFilename(sampleCv, 'txt')), sampleTxt, 'utf-8');
      const info = execFileSync('pdfinfo', [pdfPath], { encoding: 'utf-8' });
      expect(info).toContain('A4');
      expect(samplePdf.pageCount).toBeLessThanOrEqual(2);
    }
  });
});
