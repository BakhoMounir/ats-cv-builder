import type { NormalizedCV } from './types';

export interface KeywordMatchItem {
  term: string;
  count: number;
  matchedInCv: boolean;
  suggestedSections: string[];
}

export interface JobTailoringAnalysis {
  totalExtractedKeywords: number;
  matchedCount: number;
  coveragePercent: number;
  topKeywords: KeywordMatchItem[];
  matchedKeywords: KeywordMatchItem[];
  missingKeywords: KeywordMatchItem[];
}

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'are', 'will', 'you', 'your',
  'our', 'have', 'has', 'had', 'not', 'but', 'all', 'any', 'can', 'may', 'must',
  'should', 'would', 'could', 'about', 'into', 'over', 'after', 'before', 'between',
  'under', 'above', 'such', 'more', 'most', 'other', 'some', 'than', 'then', 'them',
  'they', 'their', 'there', 'these', 'those', 'what', 'when', 'where', 'which', 'who',
  'how', 'why', 'its', 'his', 'her', 'was', 'were', 'been', 'being', 'also', 'well',
  'able', 'work', 'working', 'role', 'team', 'company', 'position', 'candidate',
  'experience', 'years', 'year', 'strong', 'good', 'great', 'skills', 'skill',
  'requirements', 'required', 'preferred', 'responsibilities', 'qualifications',
  'including', 'using', 'used', 'within', 'across', 'support', 'looking', 'seeking',
  'join', 'apply', 'application', 'opportunity', 'full', 'time', 'part', 'intern',
  'internship', 'junior', 'senior', 'entry', 'level', 'student', 'graduate',
  'degree', 'bachelor', 'university', 'egypt', 'cairo', 'hybrid', 'remote', 'onsite',
  'ability', 'knowledge', 'understanding', 'familiarity', 'excellent', 'proven',
]);

// Curated multi-word & special-character technical phrases across engineering, IT, and design
const KNOWN_PHRASES: ReadonlyArray<{ canonical: string; pattern: RegExp; sections: string[] }> = [
  { canonical: 'C++', pattern: /(?:^|[\s,;/()])C\+\+(?=$|[\s,;/().])/gi, sections: ['Skills', 'Projects'] },
  { canonical: 'C#', pattern: /(?:^|[\s,;/()])C#(?=$|[\s,;/().])/gi, sections: ['Skills', 'Projects'] },
  { canonical: '.NET', pattern: /(?:^|[\s,;/()])\.NET(?=$|[\s,;/().])/gi, sections: ['Skills', 'Projects'] },
  { canonical: 'Node.js', pattern: /\bNode\.js\b/gi, sections: ['Skills', 'Projects'] },
  { canonical: 'CI/CD', pattern: /\bCI\/CD\b/gi, sections: ['Skills', 'Experience'] },
  { canonical: 'Power BI', pattern: /\bPower\s+BI\b/gi, sections: ['Skills', 'Projects'] },
  { canonical: 'AutoCAD', pattern: /\bAutoCAD\b/gi, sections: ['Skills', 'Projects'] },
  { canonical: 'SolidWorks', pattern: /\bSolidWorks\b/gi, sections: ['Skills', 'Projects'] },
  { canonical: 'machine learning', pattern: /\bmachine\s+learning\b/gi, sections: ['Profile', 'Skills', 'Projects'] },
  { canonical: 'deep learning', pattern: /\bdeep\s+learning\b/gi, sections: ['Profile', 'Skills', 'Projects'] },
  { canonical: 'data analysis', pattern: /\bdata\s+analysis\b/gi, sections: ['Profile', 'Skills', 'Experience'] },
  { canonical: 'data science', pattern: /\bdata\s+science\b/gi, sections: ['Profile', 'Skills'] },
  { canonical: 'computer vision', pattern: /\bcomputer\s+vision\b/gi, sections: ['Skills', 'Projects'] },
  { canonical: 'natural language processing', pattern: /\bnatural\s+language\s+processing\b/gi, sections: ['Skills', 'Projects'] },
  { canonical: 'project management', pattern: /\bproject\s+management\b/gi, sections: ['Profile', 'Experience', 'Skills'] },
  { canonical: 'preventive maintenance', pattern: /\bpreventive\s+maintenance\b/gi, sections: ['Experience', 'Skills'] },
  { canonical: 'quality control', pattern: /\bquality\s+control\b/gi, sections: ['Experience', 'Skills'] },
  { canonical: 'embedded systems', pattern: /\bembedded\s+systems?\b/gi, sections: ['Profile', 'Skills', 'Projects'] },
  { canonical: 'power systems', pattern: /\bpower\s+systems?\b/gi, sections: ['Profile', 'Skills', 'Projects'] },
  { canonical: 'PCB design', pattern: /\bPCB\s+design\b/gi, sections: ['Skills', 'Projects'] },
  { canonical: 'UI/UX', pattern: /\bUI\/UX\b/gi, sections: ['Skills', 'Projects'] },
  { canonical: 'Adobe Illustrator', pattern: /\bAdobe\s+Illustrator\b/gi, sections: ['Skills', 'Projects'] },
  { canonical: 'Adobe Photoshop', pattern: /\bAdobe\s+Photoshop\b/gi, sections: ['Skills', 'Projects'] },
  { canonical: 'REST API', pattern: /\bREST(?:ful)?\s+APIs?\b/gi, sections: ['Skills', 'Projects'] },
  { canonical: 'unit testing', pattern: /\bunit\s+testing\b/gi, sections: ['Experience', 'Projects', 'Skills'] },
  { canonical: 'SQL', pattern: /\bSQL\b/gi, sections: ['Skills', 'Projects'] },
  { canonical: 'PLC', pattern: /\bPLC\b/gi, sections: ['Skills', 'Experience'] },
  { canonical: 'SCADA', pattern: /\bSCADA\b/gi, sections: ['Skills', 'Experience'] },
  { canonical: 'ANSYS', pattern: /\bANSYS\b/gi, sections: ['Skills', 'Projects'] },
  { canonical: 'MATLAB', pattern: /\bMATLAB\b/gi, sections: ['Skills', 'Projects'] },
  { canonical: 'Simulink', pattern: /\bSimulink\b/gi, sections: ['Skills', 'Projects'] },
  { canonical: 'PyTorch', pattern: /\bPyTorch\b/gi, sections: ['Skills', 'Projects'] },
  { canonical: 'TensorFlow', pattern: /\bTensorFlow\b/gi, sections: ['Skills', 'Projects'] },
  { canonical: 'scikit-learn', pattern: /\bscikit-learn\b/gi, sections: ['Skills', 'Projects'] },
  { canonical: 'Docker', pattern: /\bDocker\b/gi, sections: ['Skills', 'Projects'] },
  { canonical: 'Kubernetes', pattern: /\bKubernetes\b/gi, sections: ['Skills', 'Projects'] },
  { canonical: 'Terraform', pattern: /\bTerraform\b/gi, sections: ['Skills', 'Projects'] },
  { canonical: 'PostgreSQL', pattern: /\bPostgreSQL\b/gi, sections: ['Skills', 'Projects'] },
  { canonical: 'TypeScript', pattern: /\bTypeScript\b/gi, sections: ['Skills', 'Projects'] },
  { canonical: 'JavaScript', pattern: /\bJavaScript\b/gi, sections: ['Skills', 'Projects'] },
  { canonical: 'Python', pattern: /\bPython\b/gi, sections: ['Skills', 'Projects'] },
  { canonical: 'React', pattern: /\bReact\b/gi, sections: ['Skills', 'Projects'] },
  { canonical: 'Figma', pattern: /\bFigma\b/gi, sections: ['Skills', 'Projects'] },
  { canonical: 'Git', pattern: /\bGit\b/gi, sections: ['Skills', 'Projects'] },
  { canonical: 'Linux', pattern: /\bLinux\b/gi, sections: ['Skills', 'Projects'] },
  { canonical: 'Excel', pattern: /\bExcel\b/gi, sections: ['Skills', 'Experience'] },
];

function buildCvCorpus(cv: NormalizedCV): string {
  const parts: string[] = [
    cv.contact.targetRole,
    cv.objective,
    ...cv.education.flatMap((e) => [
      e.degreeName,
      e.programme,
      e.universityName,
      e.relevantCoursework ?? '',
      e.academicActivities ?? '',
    ]),
    ...cv.experience.flatMap((e) => [e.role, e.organizationLine, ...e.bullets]),
    ...cv.projects.flatMap((p) => [p.titleLine, p.technologies ?? '', ...p.bullets]),
    ...cv.certificates.flatMap((c) => [c.titleLine, c.organization, c.detail ?? '', c.competitiveScale ?? '']),
    ...cv.skills.categories.flatMap((c) => [c.name, ...c.items]),
    ...cv.skills.technical,
    ...cv.skills.personal.map((p) => p.name),
    ...cv.languages.map((l) => `${l.language} ${l.proficiency}`),
    ...cv.extracurriculars.flatMap((ex) => [ex.role, ex.organization, ...ex.bullets]),
    ...cv.customSections.flatMap((s) => [
      s.title,
      ...s.entries.flatMap((e) => [e.heading, e.subheading, ...e.bullets]),
    ]),
  ];
  return parts.filter(Boolean).join(' \n ');
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function termExistsInCorpus(term: string, corpus: string): boolean {
  if (/[^A-Za-z0-9\s]/.test(term)) {
    const re = new RegExp(`(?:^|[\\s,;/()])${escapeRegExp(term)}(?=$|[\\s,;/().])`, 'i');
    return re.test(corpus);
  }
  const re = new RegExp(`\\b${escapeRegExp(term)}\\b`, 'i');
  return re.test(corpus);
}

export function analyzeJobDescription(
  jobDescription: string,
  cv: NormalizedCV,
): JobTailoringAnalysis {
  const raw = jobDescription.trim();
  if (!raw) {
    return {
      totalExtractedKeywords: 0,
      matchedCount: 0,
      coveragePercent: 0,
      topKeywords: [],
      matchedKeywords: [],
      missingKeywords: [],
    };
  }

  const corpus = buildCvCorpus(cv);
  const counts = new Map<string, { term: string; count: number; sections: string[] }>();

  // 1. Extract known technical phrases and special-character terms first
  let masked = raw;
  for (const item of KNOWN_PHRASES) {
    const matches = masked.match(item.pattern);
    if (matches && matches.length > 0) {
      const key = item.canonical.toLowerCase();
      const prev = counts.get(key);
      counts.set(key, {
        term: item.canonical,
        count: (prev?.count ?? 0) + matches.length,
        sections: item.sections,
      });
      masked = masked.replace(item.pattern, ' ');
    }
  }

  // 2. Extract frequent single domain words (excluding stop words)
  const wordMatches = masked.match(/\b[A-Za-z][A-Za-z0-9-]{2,}\b/g) ?? [];
  const rawWordCounts = new Map<string, { display: string; count: number }>();
  for (const w of wordMatches) {
    const lower = w.toLowerCase();
    if (STOP_WORDS.has(lower)) continue;
    if (/^\d+$/.test(lower)) continue;
    const prev = rawWordCounts.get(lower);
    rawWordCounts.set(lower, {
      display: prev?.display ?? w,
      count: (prev?.count ?? 0) + 1,
    });
  }

  for (const [lower, info] of rawWordCounts.entries()) {
    if (counts.has(lower)) continue;
    // Include repeated terms (2+) or capitalized acronyms/proper tech tools
    if (info.count >= 2 || /^[A-Z][A-Z0-9-]{1,}$/.test(info.display)) {
      counts.set(lower, {
        term: info.display,
        count: info.count,
        sections: ['Profile', 'Skills', 'Experience / Projects'],
      });
    }
  }

  const ranked = [...counts.values()]
    .sort((a, b) => b.count - a.count || a.term.localeCompare(b.term))
    .slice(0, 25);

  const topKeywords: KeywordMatchItem[] = ranked.map((item) => ({
    term: item.term,
    count: item.count,
    matchedInCv: termExistsInCorpus(item.term, corpus),
    suggestedSections: item.sections,
  }));

  const matchedKeywords = topKeywords.filter((k) => k.matchedInCv);
  const missingKeywords = topKeywords.filter((k) => !k.matchedInCv);
  const totalExtractedKeywords = topKeywords.length;
  const matchedCount = matchedKeywords.length;
  const coveragePercent =
    totalExtractedKeywords > 0 ? Math.round((matchedCount / totalExtractedKeywords) * 100) : 0;

  return {
    totalExtractedKeywords,
    matchedCount,
    coveragePercent,
    topKeywords,
    matchedKeywords,
    missingKeywords,
  };
}
