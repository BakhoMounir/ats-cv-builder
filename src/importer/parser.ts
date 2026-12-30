import {
  CERTIFICATE_CATEGORIES,
  LANGUAGE_PROFICIENCIES,
  PROJECT_TYPES,
} from '../model/constants';
import {
  canonicalizeLinkDestination,
  detectPlatformFromUrl,
  getDefaultDisplayMode,
} from '../model/links';
import { deduplicateSkills } from '../model/normalize';
import {
  createEmptyDraft,
  createEntryId,
} from '../model/storage';
import type {
  CVDraft,
  CertificateCategory,
  CertificateEntry,
  EducationEntry,
  ExperienceEntry,
  ExtracurricularEntry,
  LanguageEntry,
  LanguageProficiency,
  ProjectEntry,
  ProjectType,
  PublicationEntry,
} from '../model/types';
import {
  isValidGitHubProfileUrl,
  isValidHttpsUrl,
  isValidLinkedInProfileUrl,
  parseFiniteDecimal,
} from '../model/validation';
import type { ExtractedDocument, ImportedLine, ParsedImportResult } from './types';

type SectionKey =
  | 'contact'
  | 'objective'
  | 'education'
  | 'experience'
  | 'projects'
  | 'research'
  | 'certificates'
  | 'skills'
  | 'languages'
  | 'extracurriculars';

const SECTION_HEADING_KEYWORDS: Array<{ section: SectionKey; patterns: RegExp[] }> = [
  {
    section: 'objective',
    patterns: [
      /^(?:career|professional|executive|personal)\s+(?:objective|summary|profile)$/i,
      /^(?:objective|profile|summary|about\s+me|about|bio|overview|introduction)$/i,
    ],
  },
  {
    section: 'education',
    patterns: [
      /^(?:education|educational\s+background|academic\s+background|academic\s+qualifications|academic\s+history|qualifications|degrees|university\s+education|schooling)$/i,
      /\b(?:education|academic\s+background|qualifications)\b/i,
    ],
  },
  {
    section: 'experience',
    patterns: [
      /^(?:work|professional|relevant|industry|practical|research|freelance|technical|internship)\s+experience$/i,
      /^(?:experience|internships?|employment(?:\s+history)?|work\s+history|career\s+history|industrial\s+training|positions\s+held|job\s+history)$/i,
      /\b(?:work\s+experience|professional\s+experience|internships?|employment\s+history|industrial\s+training|career\s+history|experience)\b/i,
    ],
  },
  {
    section: 'research',
    patterns: [
      /^(?:research|publications|research\s+publications|selected\s+publications|research\s+papers|research\s*(?:&|and)\s*publications|papers|academic\s+publications)$/i,
      /\b(?:publications?|research\s+papers?|research\s+and\s+publications?)\b/i,
    ],
  },
  {
    section: 'projects',
    patterns: [
      /^(?:academic|personal|selected|key|technical|notable|major|course|software|engineering|research|portfolio|open[\s-]source)\s+projects?$/i,
      /^(?:projects?|graduation\s+projects?|capstone\s+projects?)$/i,
      /\b(?:projects?|capstone)\b/i,
    ],
  },
  {
    section: 'certificates',
    patterns: [
      /^(?:certificates?|certifications?|licenses?|awards?|honors?|honours?|scholarships?|achievements?|distinctions?|credentials?|accreditations?|courses?)$/i,
      /\b(?:certificat(?:es?|ions?)|licenses?|awards?|honors?|honours?|scholarships?|achievements?|distinctions?|credentials?|accreditations?)\b/i,
    ],
  },
  {
    section: 'skills',
    patterns: [
      /^(?:technical|core|key|hard)\s+(?:skills|competencies|proficiencies)$/i,
      /^(?:skills|technologies|tech\s+stack|technical\s+stack|proficiencies|competencies|areas\s+of\s+expertise|expertise|tools|frameworks|programming\s+languages)$/i,
      /\b(?:skills|technologies|tech\s+stack|proficiencies|competencies|expertise|tools|frameworks)\b/i,
    ],
  },
  {
    section: 'languages',
    patterns: [
      /^(?:spoken|foreign|human)\s+languages?$/i,
      /^(?:languages?|language\s+proficiency|language\s+skills|languages\s+known)$/i,
      /\blanguages?\b/i,
    ],
  },
  {
    section: 'extracurriculars',
    patterns: [
      /^(?:extracurricular|co[\s-]?curricular|volunteer|student|campus)\s+(?:activities|experience|work|involvement)$/i,
      /^(?:extracurriculars?|volunteering|community\s+(?:service|involvement)|leadership(?:\s+experience)?|activities|clubs?|organizations?|societies|mentoring)$/i,
      /\b(?:extracurriculars?|co[\s-]?curricular|volunteer(?:ing)?|community\s+(?:service|involvement)|leadership|student\s+activities|campus\s+(?:activities|involvement)|clubs?|societies|mentoring)\b/i,
    ],
  },
];

// Specific priority order when a compound heading matches multiple keywords
// (e.g. "Volunteer Experience" -> extracurriculars, "Technical Skills & Languages" -> skills,
// "Work Experience & Training" -> experience, "Projects & Research" -> projects)
const COMPOUND_HEADING_ORDER: SectionKey[] = [
  'extracurriculars',
  'certificates',
  'research',
  'education',
  'projects',
  'experience',
  'skills',
  'languages',
  'objective',
];

const MONTH_MAP: Record<string, string> = {
  jan: '01',
  january: '01',
  feb: '02',
  february: '02',
  mar: '03',
  march: '03',
  apr: '04',
  april: '04',
  may: '05',
  jun: '06',
  june: '06',
  jul: '07',
  july: '07',
  aug: '08',
  august: '08',
  sep: '09',
  sept: '09',
  september: '09',
  oct: '10',
  october: '10',
  nov: '11',
  november: '11',
  dec: '12',
  december: '12',
};

const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i;
const PHONE_RE = /\+[0-9][0-9\s().-]{6,20}[0-9]/;
const URL_RE = /https:\/\/[^\s<>)"'\]|]+/gi;

function detectSectionHeading(line: ImportedLine): SectionKey | null {
  if (line.isBullet) return null;
  const raw = line.text.trim();
  if (!raw || raw.length > 64) return null;
  // Never confuse contact lines, URLs, or dated entry headers with section headings
  if (EMAIL_RE.test(raw) || /https?:\/\//i.test(raw) || /\b(?:19|20)\d{2}\b/.test(raw)) {
    return null;
  }

  const cleaned = raw
    .replace(/^(?:\d+[.)]\s*|[ivxlcdm]+[.)]\s*|[—–\-|•]+\s*)/i, '')
    .replace(/[:\-–—_|]+$/, '')
    .trim();
  if (!cleaned) return null;

  // Do not treat inline "Label: value" sub-rows (e.g., "Personal: ...", "Languages: ...", "Technical: ...") as section headings
  if (/^(?:personal(?:\s+skills?)?|languages?|technical(?:\s+skills?)?)\s*:\s*\S+/i.test(cleaned)) {
    return null;
  }

  const wordCount = cleaned.split(/\s+/).length;
  if (wordCount > 7) return null;

  // 1. Exact heading match first
  for (const { section, patterns } of SECTION_HEADING_KEYWORDS) {
    for (let i = 0; i < patterns.length - 1; i += 1) {
      if (patterns[i].test(cleaned)) {
        return section;
      }
    }
  }

  // 2. Compound / multi-keyword heading match (e.g. "Work Experience & Internships",
  // "Academic & Personal Projects", "Certifications, Licenses & Awards", "Technical Skills / Tools")
  const parts = cleaned
    .split(/\s*(?:&|\band\b|\/|,|\|)\s*/i)
    .map((p) => p.trim())
    .filter(Boolean);

  if (parts.length >= 2) {
    const matchedSections: SectionKey[] = [];
    let allPartsRecognized = true;

    for (const part of parts) {
      let partMatched: SectionKey | null = null;
      for (const section of COMPOUND_HEADING_ORDER) {
        const entry = SECTION_HEADING_KEYWORDS.find((k) => k.section === section);
        if (!entry) continue;
        const keywordRe = entry.patterns[entry.patterns.length - 1];
        if (keywordRe.test(part)) {
          partMatched = section;
          break;
        }
      }
      // Allow generic modifier words like "Academic", "Personal", "Training", "Coursework", "Courses"
      if (partMatched) {
        matchedSections.push(partMatched);
      } else if (!/^(?:academic|personal|professional|technical|relevant|training|coursework|courses|research|industrial|activities|community|other)$/i.test(part)) {
        allPartsRecognized = false;
      }
    }

    if (allPartsRecognized && matchedSections.length > 0) {
      for (const preferred of COMPOUND_HEADING_ORDER) {
        if (matchedSections.includes(preferred)) {
          return preferred;
        }
      }
      return matchedSections[0];
    }
  }

  // 3. Explicit DOCX/PDF heading style fallback with keyword match
  if (line.isHeading || (cleaned === cleaned.toUpperCase() && wordCount <= 4)) {
    for (const section of COMPOUND_HEADING_ORDER) {
      const entry = SECTION_HEADING_KEYWORDS.find((k) => k.section === section);
      if (!entry) continue;
      const keywordRe = entry.patterns[entry.patterns.length - 1];
      if (keywordRe.test(cleaned)) {
        return section;
      }
    }
  }

  return null;
}

interface ParsedSingleDate {
  month: string;
  year: string;
  isExpected: boolean;
  isInProgress: boolean;
  yearOnly: boolean;
}

function parseSingleDate(raw: string): ParsedSingleDate | null {
  const s = raw.trim();
  if (!s) return null;
  if (/^(?:in\s+progress|ongoing|present|current)$/i.test(s)) {
    return { month: '', year: '', isExpected: false, isInProgress: true, yearOnly: false };
  }
  const isExpected = /\bexpected\b/i.test(s);
  const stripped = s.replace(/\bexpected\b/i, '').trim();

  // Month Name + Year (e.g. Jun 2027, June 2027)
  const monthNameMatch = stripped.match(
    /^(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s*,?\s*((?:19|20)\d{2})$/i,
  );
  if (monthNameMatch) {
    const month = MONTH_MAP[monthNameMatch[1].toLowerCase()] ?? '';
    return {
      month,
      year: monthNameMatch[2],
      isExpected,
      isInProgress: false,
      yearOnly: false,
    };
  }

  // Numeric MM/YYYY or YYYY-MM
  const mmYyyy = stripped.match(/^(0?[1-9]|1[0-2])[/.-]((?:19|20)\d{2})$/);
  if (mmYyyy) {
    return {
      month: mmYyyy[1].padStart(2, '0'),
      year: mmYyyy[2],
      isExpected,
      isInProgress: false,
      yearOnly: false,
    };
  }

  // Seasonal + Year (e.g. Summer 2026, Fall 2025)
  const seasonYear = stripped.match(/^(?:spring|summer|fall|autumn|winter)\s+((?:19|20)\d{2})$/i);
  if (seasonYear) {
    return {
      month: '',
      year: seasonYear[1],
      isExpected,
      isInProgress: false,
      yearOnly: true,
    };
  }

  // Year only (e.g. 2027)
  const yearOnly = stripped.match(/^((?:19|20)\d{2})$/);
  if (yearOnly) {
    return {
      month: '',
      year: yearOnly[1],
      isExpected,
      isInProgress: false,
      yearOnly: true,
    };
  }

  return null;
}

interface ParsedDateRange {
  startMonth: string;
  startYear: string;
  endMonth: string;
  endYear: string;
  isPresent: boolean;
  yearOnly: boolean;
}

function parseDateRange(raw: string): ParsedDateRange | null {
  const s = raw.trim();
  if (!s) return null;

  const rangeParts = s.split(/\s*(?:–|—|\s-\s|\bto\b)\s*/i);
  if (rangeParts.length === 2) {
    const startRaw = rangeParts[0].trim();
    const isPresent = /^(?:present|current|now|ongoing)$/i.test(rangeParts[1].trim());
    const end = isPresent ? null : parseSingleDate(rangeParts[1]);
    let start = parseSingleDate(startRaw);
    // Support same-year month ranges like "Jul – Aug 2024" or "Jun – Aug 2026"
    if (!start && end && end.year) {
      const startMonthOnly = MONTH_MAP[startRaw.toLowerCase()];
      if (startMonthOnly) {
        start = {
          month: startMonthOnly,
          year: end.year,
          isExpected: false,
          isInProgress: false,
          yearOnly: false,
        };
      }
    }
    if (start && (isPresent || end)) {
      return {
        startMonth: start.month,
        startYear: start.year,
        endMonth: end?.month ?? '',
        endYear: end?.year ?? '',
        isPresent,
        yearOnly: start.yearOnly || Boolean(end?.yearOnly),
      };
    }
  }

  // Single month+year or year-only (e.g., one-month event "Oct 2025")
  const single = parseSingleDate(s);
  if (single && single.year) {
    return {
      startMonth: single.month,
      startYear: single.year,
      endMonth: single.month,
      endYear: single.year,
      isPresent: false,
      yearOnly: single.yearOnly,
    };
  }

  return null;
}

function splitTrailingDateSegment(text: string): { main: string; dateRaw: string } {
  // Prefer explicit pipe separation: "Left part | Date"
  const pipeParts = text.split(/\s*\|\s*/);
  if (pipeParts.length >= 2) {
    const last = pipeParts[pipeParts.length - 1].trim();
    if (parseDateRange(last) || parseSingleDate(last)) {
      return {
        main: pipeParts.slice(0, -1).join(' | ').trim(),
        dateRaw: last,
      };
    }
  }

  // Trailing date token at end of line without pipe (including same-year ranges like "Jul – Aug 2024")
  const monthPattern =
    '(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';
  const trailingRangeRe = new RegExp(
    `\\s+(` +
      `${monthPattern}\\s*(?:–|—|-|\\bto\\b)\\s*${monthPattern}\\s+(?:19|20)\\d{2}|` +
      `(?:expected\\s+)?(?:${monthPattern}\\s+)?(?:19|20)\\d{2}\\s*(?:–|—|-|\\bto\\b)\\s*(?:present|current|now|ongoing|(?:${monthPattern}\\s+)?(?:19|20)\\d{2})|` +
      `expected\\s+(?:${monthPattern}\\s+)?(?:19|20)\\d{2}|` +
      `in\\s+progress|` +
      `${monthPattern}\\s+(?:19|20)\\d{2}|` +
      `(?:19|20)\\d{2}` +
      `)$`,
    'i',
  );

  const match = text.match(trailingRangeRe);
  if (match && match.index !== undefined && match.index > 2) {
    return {
      main: text.slice(0, match.index).replace(/[,|—–-]+$/, '').trim(),
      dateRaw: match[1].trim(),
    };
  }

  return { main: text.trim(), dateRaw: '' };
}

function splitTitleAndOrg(main: string): { title: string; org: string } {
  const dashSplit = main.split(/\s+[—–]\s+|\s+-\s+/);
  if (dashSplit.length >= 2) {
    return {
      title: dashSplit[0].trim(),
      org: dashSplit.slice(1).join(' — ').trim(),
    };
  }
  const atSplit = main.split(/\s+at\s+/i);
  if (atSplit.length === 2) {
    return { title: atSplit[0].trim(), org: atSplit[1].trim() };
  }
  return { title: main.trim(), org: '' };
}

function splitOrgAndLocation(orgRaw: string): { organization: string; location: string } {
  const trimmed = orgRaw.trim();
  if (!trimmed) return { organization: '', location: '' };
  const commaParts = trimmed.split(',').map((p) => p.trim()).filter(Boolean);
  if (commaParts.length >= 2) {
    // e.g. "Iberia Analytics Lab, Madrid, Spain" -> org: "Iberia Analytics Lab", location: "Madrid, Spain"
    // e.g. "Self-employed, Remote (Demo)" -> org: "Self-employed", location: "Remote (Demo)"
    return {
      organization: commaParts[0],
      location: commaParts.slice(1).join(', '),
    };
  }
  return { organization: trimmed, location: '' };
}

function matchCertificateCategory(raw: string): CertificateCategory {
  const lower = raw.trim().toLowerCase();
  for (const cat of CERTIFICATE_CATEGORIES) {
    if (cat.toLowerCase() === lower) return cat;
  }
  if (/scholarship/i.test(lower)) return 'Scholarship';
  if (/hackathon|competition|contest|place/i.test(lower)) return 'Hackathon / competition placement';
  if (/dean/i.test(lower)) return "Dean's List";
  if (/honor|honour/i.test(lower)) return 'University honor';
  if (/diploma/i.test(lower)) return 'Training diploma';
  if (/certification/i.test(lower)) return 'Professional certification';
  if (/course|certificate|specialization|nanodegree/i.test(lower)) return 'Course certificate';
  if (/achiever|award|prize|distinction|fellowship/i.test(lower)) {
    return 'Other professional distinction';
  }
  return '';
}

function matchProjectType(raw: string): ProjectType {
  const lower = raw.trim().toLowerCase();
  for (const pt of PROJECT_TYPES) {
    if (pt.toLowerCase() === lower) return pt;
  }
  return '';
}

function matchLanguageProficiency(raw: string): LanguageProficiency {
  const lower = raw.trim().toLowerCase();
  for (const level of LANGUAGE_PROFICIENCIES) {
    if (level.toLowerCase() === lower) return level;
  }
  const cefrMatch = lower.match(/\b(a1|a2|b1|b2|c1|c2)\b/i);
  if (cefrMatch) {
    return `CEFR ${cefrMatch[1].toUpperCase()}` as LanguageProficiency;
  }
  if (/mother\s*tongue|native/i.test(lower)) return 'Native';
  if (/fluent|proficient|bilingual/i.test(lower)) return 'Fluent';
  if (/intermediate|conversational|working/i.test(lower)) return 'Intermediate';
  if (/basic|beginner|elementary/i.test(lower)) return 'Basic';
  return '';
}

const ACTION_BULLET_START_RE =
  /^(?:built|implemented|developed|created|designed|maintained|led|analyzed|evaluated|benchmarked|compared|achieved|automated|documented|authored|profiled|cleaned|organized|published|wrote|trained|audited|prototyped|packaged|integrated|migrated|reduced|improved|optimized|deployed|tested|verified|configured|managed|collaborated|mentored|guided|assisted|supported|monitored|tracked|established|streamlined|delivered)\b/i;

const EDUCATION_KEYWORD_RE =
  /\b(?:b\.?tech|b\.?sc|b\.?s\.?|b\.?a\.?|b\.?eng|m\.?sc|m\.?s\.?|m\.?a\.?|m\.?eng|ph\.?d|bachelor|master|diploma|university|institute|college|school|academy|polytechnic|faculty|exchange|semester|degree|major|minor|computer\s+science|engineering|data\s+science)\b/i;

const CERT_KEYWORD_RE =
  /\b(?:certificate|certification|certified|scholarship|award|honor|honour|dean|hackathon|competition|place|diploma|course|training|credential|license|aws|google|microsoft|coursera|udemy|cisco|meta|ibm|nvidia|oracle)\b/i;

function looksLikeSentenceOrBullet(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed) return false;
  const { dateRaw } = splitTrailingDateSegment(trimmed);
  if (dateRaw) return false;
  if (/\s+[—–]\s+/.test(trimmed)) return false;
  if (/[.?!]$/.test(trimmed)) return true;
  if (trimmed.length > 90) return true;
  if (ACTION_BULLET_START_RE.test(trimmed) && trimmed.split(/\s+/).length >= 5) return true;
  return false;
}

function looksLikeExperienceHeader(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed || trimmed.length > 130) return false;
  if (looksLikeSentenceOrBullet(trimmed)) return false;
  const { dateRaw } = splitTrailingDateSegment(trimmed);
  if (dateRaw) return true;
  if (/\s+[—–]\s+|\s+-\s+|\s+\|\s+|\s+at\s+/i.test(trimmed)) return true;
  // Short standalone title line (<= 7 words, no trailing period)
  return trimmed.split(/\s+/).length <= 7 && !/[.?!]$/.test(trimmed);
}

function looksLikeProjectHeader(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed || trimmed.length > 130) return false;
  if (looksLikeSentenceOrBullet(trimmed)) return false;
  const { dateRaw } = splitTrailingDateSegment(trimmed);
  if (dateRaw) return true;
  if (/\([^()]+\)$/.test(trimmed) || URL_RE.test(trimmed)) return true;
  if (/\s+[—–]\s+|\s+\|\s+/.test(trimmed)) return true;
  return trimmed.split(/\s+/).length <= 8 && !/[.?!]$/.test(trimmed);
}

function looksLikeEducationHeader(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed || trimmed.length > 150) return false;
  if (/[.?!]$/.test(trimmed) && !EDUCATION_KEYWORD_RE.test(trimmed)) return false;
  const { dateRaw } = splitTrailingDateSegment(trimmed);
  if (dateRaw) return true;
  if (EDUCATION_KEYWORD_RE.test(trimmed)) return true;
  if (/\s+[—–]\s+/.test(trimmed) && trimmed.length <= 110) return true;
  return false;
}

function looksLikeCertificateHeader(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed || trimmed.length > 140) return false;
  const { dateRaw } = splitTrailingDateSegment(trimmed);
  if (/(?:19|20)\d{2}/.test(dateRaw)) return true;
  if (/\s+[—–]\s+/.test(trimmed) && !/[.?!]$/.test(trimmed)) return true;
  if (CERT_KEYWORD_RE.test(trimmed) && !/[.?!]$/.test(trimmed) && trimmed.length <= 100) {
    return true;
  }
  return false;
}

function isLikelyContinuation(prevText: string, line: ImportedLine): boolean {
  if (line.isBullet || line.isHeading) return false;
  const text = line.text.trim();
  if (!text) return false;
  if (/^(?:technologies|link|credential|relevant coursework|academic activities|gpa|cgpa)\s*:/i.test(text)) {
    return false;
  }
  const { dateRaw } = splitTrailingDateSegment(text);
  if (dateRaw) return false;
  if (/\s+[—–]\s+/.test(text)) return false;
  // Lowercase start or previous line did not end a sentence
  if (/^[a-z0-9(]/.test(text)) return true;
  if (prevText && !/[.?!]$/.test(prevText.trim())) return true;
  return false;
}

export function parseExtractedDocument(doc: ExtractedDocument): ParsedImportResult {
  const draft: CVDraft = createEmptyDraft();
  const needsReview: Record<string, string> = {};
  const unmappedLines: string[] = [];
  const warnings = [...doc.warnings];

  // Partition lines into sections
  const buckets: Record<SectionKey, ImportedLine[]> = {
    contact: [],
    objective: [],
    education: [],
    experience: [],
    projects: [],
    research: [],
    certificates: [],
    skills: [],
    languages: [],
    extracurriculars: [],
  };

  let currentSection: SectionKey = 'contact';
  for (const line of doc.lines) {
    const heading =
      line.headingLevel && line.headingLevel >= 3 ? null : detectSectionHeading(line);
    if (heading) {
      currentSection = heading;
      continue;
    }
    if (!line.text.trim()) {
      buckets[currentSection].push(line);
      continue;
    }
    buckets[currentSection].push(line);
  }

  // --- 1. Contact Information ---
  const contactUrls = new Set<string>(doc.urls);
  const contactLineUrls = new Set<string>();
  const contactLines = buckets.contact.filter((l) => l.text.trim().length > 0);
  const remainingContactLines: string[] = [];

  for (const line of contactLines) {
    let text = line.text.trim();
    const urlsInLine = text.match(URL_RE) ?? [];
    for (const u of urlsInLine) {
      const cleanU = u.replace(/[.,;:]+$/, '');
      contactUrls.add(cleanU);
      contactLineUrls.add(cleanU);
    }
    for (const u of line.urls ?? []) {
      contactUrls.add(u);
      contactLineUrls.add(u);
    }
    const bareProfileMatches =
      text.match(
        /(?<![/@\w])(?:www\.)?(?:github\.com\/[A-Za-z0-9_.-]+(?:\/[A-Za-z0-9_.-]+)?|linkedin\.com\/in\/[A-Za-z0-9%_.-]+\/?|behance\.net\/[A-Za-z0-9_.-]+|[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:com|org|net|io|dev|edu|me|ai|co)(?:\/[^\s|•,;]*)?)/gi,
      ) ?? [];
    for (const bare of bareProfileMatches) {
      if (EMAIL_RE.test(bare)) continue;
      // Skip if this token is part of an email domain (preceded by @)
      const idx = text.indexOf(bare);
      if (idx > 0 && text[idx - 1] === '@') continue;
      const fullU = `https://${bare.replace(/[.,;:]+$/, '')}`;
      contactUrls.add(fullU);
      contactLineUrls.add(fullU);
    }

    const emailMatch = text.match(EMAIL_RE);
    if (emailMatch && !draft.contact.email) {
      draft.contact.email = emailMatch[0];
    }

    const phoneMatch = text.match(PHONE_RE);
    if (phoneMatch && !draft.contact.phone) {
      draft.contact.phone = phoneMatch[0].trim();
    }

    // Check pipe-separated contact tokens for city, country
    const segments = text.split(/\s*[|•]\s*/).map((s) => s.trim()).filter(Boolean);
    let consumedAnyContact = Boolean(
      emailMatch || phoneMatch || urlsInLine.length > 0 || bareProfileMatches.length > 0,
    );

    for (const seg of segments) {
      if (EMAIL_RE.test(seg) || PHONE_RE.test(seg) || /https?:\/\//i.test(seg)) continue;
      if (/^(?:linkedin|github|portfolio)\s*:/i.test(seg)) {
        consumedAnyContact = true;
        continue;
      }
      if (!draft.contact.city && /^[^,]+,\s*[^,]+$/.test(seg) && seg.length <= 60) {
        const [city, country] = seg.split(',').map((p) => p.trim());
        if (city && country && !/\d/.test(city) && !/\d/.test(country)) {
          draft.contact.city = city;
          draft.contact.country = country;
          consumedAnyContact = true;
        }
      }
    }

    // Remove labeled URL fragments to see if anything else meaningful remains
    text = text
      .replace(/(?:linkedin|github|portfolio)\s*:\s*https:\/\/\S+/gi, '')
      .replace(URL_RE, '')
      .replace(EMAIL_RE, '')
      .replace(PHONE_RE, '')
      .replace(/[|•]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    if (!consumedAnyContact && text) {
      remainingContactLines.push(line.text.trim());
    }
  }

  if (remainingContactLines.length >= 1) {
    const candidateName = remainingContactLines[0];
    if (
      candidateName.length <= 60 &&
      !/\d/.test(candidateName) &&
      !/[.?!]$/.test(candidateName) &&
      candidateName.split(/\s+/).length <= 6
    ) {
      draft.contact.fullName = candidateName;
    } else {
      unmappedLines.push(candidateName);
    }
  }
  if (remainingContactLines.length >= 2) {
    const second = remainingContactLines[1];
    // Handle explicit "Target Role: ..." or clean title line
    const roleLabeled = second.replace(/^(?:target\s+role|role|title)\s*:\s*/i, '').trim();
    if (
      roleLabeled.length <= 70 &&
      roleLabeled.split(/\s+/).length <= 8 &&
      !/[.?!]$/.test(roleLabeled) &&
      !EMAIL_RE.test(roleLabeled)
    ) {
      draft.contact.targetRole = roleLabeled;
    } else {
      unmappedLines.push(second);
    }
  }
  for (let i = 2; i < remainingContactLines.length; i += 1) {
    const extraLine = remainingContactLines[i];
    if (
      !draft.objective.text &&
      buckets.objective.filter((l) => l.text.trim().length > 0).length === 0 &&
      (extraLine.length >= 65 || /[.?!]$/.test(extraLine))
    ) {
      draft.objective.mode = 'manual';
      draft.objective.text = extraLine;
    } else {
      unmappedLines.push(extraLine);
    }
  }

  // Assign extracted HTTPS URLs to LinkedIn, GitHub, Behance, Portfolio
  for (const url of contactUrls) {
    if (!draft.contact.linkedinUrl && isValidLinkedInProfileUrl(url)) {
      draft.contact.linkedinUrl = url;
    } else if (!draft.contact.githubUrl && isValidGitHubProfileUrl(url)) {
      draft.contact.githubUrl = url;
    } else if (!draft.contact.behanceUrl && /^https:\/\/(?:www\.)?behance\.net\/.+/i.test(url)) {
      draft.contact.behanceUrl = url;
    }
  }
  // Check portfolio & labeled additional links (e.g., "Google Scholar: https://...", "Kaggle: https://...")
  const seenExtraUrls = new Set<string>([
    draft.contact.linkedinUrl,
    draft.contact.githubUrl,
    draft.contact.behanceUrl ?? '',
  ].filter(Boolean));
  for (const line of contactLines) {
    const labeledRe = /([A-Za-z][A-Za-z0-9\s.-]{1,32}):\s*(https:\/\/[^\s<>)"'\]|]+)/g;
    let m: RegExpExecArray | null;
    while ((m = labeledRe.exec(line.text)) !== null) {
      const label = m[1].trim();
      const url = m[2].replace(/[.,;:]+$/, '');
      if (/^(?:linkedin|github|behance)$/i.test(label) || seenExtraUrls.has(url)) continue;
      if (/^portfolio$/i.test(label) && !draft.contact.portfolioUrl && isValidHttpsUrl(url)) {
        draft.contact.portfolioUrl = url;
        seenExtraUrls.add(url);
      } else if (isValidHttpsUrl(url)) {
        draft.contact.otherLinks.push({
          id: createEntryId('imp-link'),
          label,
          url,
        });
        seenExtraUrls.add(url);
      }
    }

    const urlsInLine = (line.text.match(URL_RE) ?? []).map((u) => u.replace(/[.,;:]+$/, ''));
    for (const url of urlsInLine) {
      if (!seenExtraUrls.has(url) && !draft.contact.portfolioUrl && isValidHttpsUrl(url)) {
        draft.contact.portfolioUrl = url;
        seenExtraUrls.add(url);
      }
    }
  }

  if (!draft.contact.fullName) {
    needsReview['contact-fullName'] = 'Name could not be detected automatically.';
  }
  if (!draft.contact.targetRole) {
    needsReview['contact-targetRole'] = 'Target role was not explicitly stated in the header.';
  }
  if (!draft.contact.city || !draft.contact.country) {
    needsReview['contact-location'] = 'City or country was not detected—please confirm.';
  }
  if (!draft.contact.email) {
    needsReview['contact-email'] = 'Email address was not detected.';
  }
  if (!draft.contact.phone) {
    needsReview['contact-phone'] = 'Phone number with country code was not detected.';
  }
  if (!draft.contact.linkedinUrl) {
    needsReview['contact-linkedinUrl'] = 'LinkedIn profile URL was not detected.';
  }

  if (!draft.contact.portfolioUrl) {
    for (const url of contactLineUrls) {
      if (!seenExtraUrls.has(url) && isValidHttpsUrl(url)) {
        draft.contact.portfolioUrl = url;
        seenExtraUrls.add(url);
        break;
      }
    }
  }

  // --- 2. Career Objective ---
  const objLines = buckets.objective.map((l) => l.text.trim()).filter(Boolean);
  if (objLines.length > 0) {
    draft.objective.mode = 'manual';
    draft.objective.text = objLines.join(' ').replace(/\s+/g, ' ').trim();
  } else if (!draft.objective.text) {
    needsReview['objective-text'] = 'No Career Objective or Summary section was found.';
  }

  // --- 3. Education ---
  const eduLines = buckets.education.filter((l) => l.text.trim().length > 0);
  let currentEdu: EducationEntry | null = null;
  let lastEduField: 'coursework' | 'activities' | null = null;

  for (const line of eduLines) {
    const text = line.text.trim();

    // Check GPA anywhere inside a line/bullet (e.g. "B.Tech. in AI, GPA 4.0/4.3...")
    const gpaMatch = text.match(
      /\b(?:c?gpa)\s*[:-]?\s*(\d+(?:\.\d+)?)\s*(?:(?:\/|\s+out\s+of\s+)\s*(\d+(?:\.\d+)?))?/i,
    );
    if (gpaMatch && currentEdu) {
      const earnedStr = gpaMatch[1];
      const scaleStr = gpaMatch[2] ?? '';
      const earnedNum = parseFiniteDecimal(earnedStr);
      currentEdu.gpaEarned = earnedStr;
      currentEdu.gpaScale = scaleStr;
      if (earnedNum !== null && earnedNum >= 3.0) {
        currentEdu.gpaStatus = 'above_or_equal_3';
      } else if (earnedNum !== null && earnedNum < 3.0) {
        currentEdu.gpaStatus = 'below_3';
      }
      if (!scaleStr) {
        needsReview[`${currentEdu.id}-gpa`] = 'GPA scale was missing—please enter the original scale.';
      }
      const beforeGpa = text.slice(0, gpaMatch.index).trim().replace(/[,;|—–-]+$/, '').trim();
      if (beforeGpa && beforeGpa.length <= 110) {
        if (
          !currentEdu.degreeName &&
          !/\b(?:university|institute|college|school|academy|polytechnic)\b/i.test(beforeGpa)
        ) {
          currentEdu.degreeName = beforeGpa;
        } else if (!currentEdu.universityName) {
          currentEdu.universityName = beforeGpa;
          delete needsReview[`${currentEdu.id}-org`];
        }
      }
      lastEduField = null;
      continue;
    }

    const courseworkMatch = text.match(/^(?:relevant\s+)?coursework\s*:\s*(.+)$/i);
    if (courseworkMatch && currentEdu) {
      currentEdu.relevantCoursework = courseworkMatch[1].trim();
      lastEduField = 'coursework';
      continue;
    }

    const activitiesMatch = text.match(/^(?:(?:academic|student)\s+)?activities\s*:\s*(.+)$/i);
    if (activitiesMatch && currentEdu) {
      currentEdu.academicActivities = currentEdu.academicActivities
        ? `${currentEdu.academicActivities}; ${activitiesMatch[1].trim()}`
        : activitiesMatch[1].trim();
      lastEduField = 'activities';
      continue;
    }

    if (line.isBullet && currentEdu) {
      const looksLikeActionSentence =
        /^(?:completed|attended|studied|built|developed|led|assisted|earned|ranked|selected|participated)\b/i.test(
          text,
        );
      if (
        !currentEdu.degreeName &&
        !looksLikeActionSentence &&
        EDUCATION_KEYWORD_RE.test(text) &&
        text.length <= 100
      ) {
        currentEdu.degreeName = text.replace(/\.$/, '').trim();
      } else {
        currentEdu.academicActivities = currentEdu.academicActivities
          ? `${currentEdu.academicActivities} ${text}`
          : text;
      }
      lastEduField = 'activities';
      continue;
    }

    if (currentEdu && lastEduField && isLikelyContinuation(
      lastEduField === 'coursework' ? currentEdu.relevantCoursework : currentEdu.academicActivities,
      line,
    )) {
      if (lastEduField === 'coursework') {
        currentEdu.relevantCoursework = `${currentEdu.relevantCoursework} ${text}`.trim();
      } else {
        currentEdu.academicActivities = `${currentEdu.academicActivities} ${text}`.trim();
      }
      continue;
    }

    const { main, dateRaw } = splitTrailingDateSegment(text);
    const parsedSingleDate = parseSingleDate(dateRaw);
    const parsedRangeDate = !parsedSingleDate ? parseDateRange(dateRaw) : null;
    const parsedDate = parsedSingleDate
      ? parsedSingleDate
      : parsedRangeDate
        ? {
            month: parsedRangeDate.endMonth || parsedRangeDate.startMonth,
            year: parsedRangeDate.endYear || parsedRangeDate.startYear,
            isExpected: false,
            isInProgress: parsedRangeDate.isPresent,
            yearOnly: parsedRangeDate.yearOnly,
          }
        : null;
    const { title, org } = splitTitleAndOrg(main);

    // If currentEdu has degree but no university yet and this line has no date, treat as university line.
    // Also handle Summer School / Exchange title stored in universityName followed by the host university line.
    if (
      currentEdu &&
      !dateRaw &&
      !org &&
      !looksLikeSentenceOrBullet(text)
    ) {
      if (currentEdu.degreeName && !currentEdu.universityName) {
        currentEdu.universityName = text;
        continue;
      }
      if (
        !currentEdu.degreeName &&
        currentEdu.universityName &&
        !currentEdu.academicActivities &&
        /\b(?:university|institute|college|polytechnic)\b/i.test(text)
      ) {
        currentEdu.degreeName = currentEdu.universityName;
        currentEdu.universityName = text;
        continue;
      }
    }

    if (!line.headingLevel && !looksLikeEducationHeader(text)) {
      unmappedLines.push(text);
      continue;
    }

    let degreeName = title;
    let universityName = org;
    if (!universityName && main.includes('|')) {
      const pipeSegs = main.split(/\s*\|\s*/).map((s) => s.trim()).filter(Boolean);
      const firstSeg = pipeSegs[0] ?? '';
      if (/\b(?:university|institute|college|school|academy|polytechnic)\b/i.test(firstSeg)) {
        universityName = firstSeg;
        degreeName = '';
      } else {
        degreeName = firstSeg;
        universityName = pipeSegs[1] ?? '';
      }
    } else if (!universityName && /\b(?:university|institute|college|school|academy|polytechnic)\b/i.test(title)) {
      universityName = title;
      degreeName = '';
    }

    const entry: EducationEntry = {
      id: createEntryId('imp-edu'),
      degreeName,
      universityName,
      startMonth: parsedRangeDate?.startMonth ?? '',
      startYear: parsedRangeDate?.startYear ?? '',
      graduationMonth: parsedDate?.month ?? '',
      graduationYear: parsedDate?.year ?? '',
      isExpectedGraduation: parsedDate?.isExpected ?? false,
      gpaStatus: 'unavailable',
      gpaEarned: '',
      gpaScale: '',
      relevantCoursework: '',
      academicActivities: '',
    };

    if (parsedDate?.yearOnly) {
      needsReview[`${entry.id}-date`] =
        'Graduation date had only a year—please select the graduation month.';
    } else if (!parsedDate?.year) {
      needsReview[`${entry.id}-date`] = 'Graduation date was not detected—please confirm.';
    }
    if (!entry.universityName) {
      needsReview[`${entry.id}-org`] = 'University name was not clearly separated—please verify.';
    }

    draft.education.push(entry);
    currentEdu = entry;
    lastEduField = null;
  }

  // --- 4. Experience ---
  const expLines = buckets.experience.filter((l) => l.text.trim().length > 0);
  let currentExp: ExperienceEntry | null = null;

  for (const line of expLines) {
    const text = line.text.trim();
    if (line.isBullet) {
      if (currentExp) {
        currentExp.bullets.push(text);
      } else {
        unmappedLines.push(text);
      }
      continue;
    }

    if (
      currentExp &&
      currentExp.bullets.length > 0 &&
      isLikelyContinuation(currentExp.bullets[currentExp.bullets.length - 1], line)
    ) {
      currentExp.bullets[currentExp.bullets.length - 1] =
        `${currentExp.bullets[currentExp.bullets.length - 1]} ${text}`;
      continue;
    }

    // Prose/action sentence without a bullet glyph under an existing entry -> attach as bullet
    if (looksLikeSentenceOrBullet(text)) {
      if (currentExp) {
        currentExp.bullets.push(text);
      } else {
        unmappedLines.push(text);
      }
      continue;
    }

    const { main, dateRaw } = splitTrailingDateSegment(text);
    const parsedRange = parseDateRange(dateRaw);
    const { title, org } = splitTitleAndOrg(main);

    if (
      currentExp &&
      !currentExp.startYear &&
      currentExp.bullets.length === 0 &&
      parsedRange?.startYear &&
      !org &&
      text.length <= 90
    ) {
      if (main && !currentExp.location) {
        currentExp.location = main.replace(/^,\s*/, '').trim();
        currentExp.organization = currentExp.organization.replace(/,\s*$/, '').trim();
        delete needsReview[`${currentExp.id}-location`];
      }
      currentExp.startMonth = parsedRange.startMonth;
      currentExp.startYear = parsedRange.startYear;
      currentExp.endMonth = parsedRange.endMonth;
      currentExp.endYear = parsedRange.endYear;
      currentExp.isPresent = parsedRange.isPresent;
      delete needsReview[`${currentExp.id}-date`];
      continue;
    }

    if (
      currentExp &&
      !currentExp.organization &&
      !dateRaw &&
      currentExp.bullets.length === 0 &&
      text.length <= 90
    ) {
      const splitLoc = splitOrgAndLocation(text);
      currentExp.organization = splitLoc.organization;
      currentExp.location = splitLoc.location;
      continue;
    }

    if (!line.headingLevel && !looksLikeExperienceHeader(text)) {
      unmappedLines.push(text);
      continue;
    }

    let role = title;
    let orgCombined = org;
    if (!orgCombined && main.includes('|')) {
      const pipeSegs = main.split(/\s*\|\s*/).map((s) => s.trim()).filter(Boolean);
      role = pipeSegs[0] ?? title;
      orgCombined = pipeSegs.slice(1).join(', ');
    }

    let { organization, location } = splitOrgAndLocation(orgCombined);
    if (/^(?:remote|hybrid|on-?site)$/i.test(organization) && !location) {
      location = organization;
      organization = /freelance/i.test(role) ? 'Self-employed' : '';
    }
    const entry: ExperienceEntry = {
      id: createEntryId('imp-exp'),
      role,
      organization,
      location,
      startMonth: parsedRange?.startMonth ?? '',
      startYear: parsedRange?.startYear ?? '',
      endMonth: parsedRange?.endMonth ?? '',
      endYear: parsedRange?.endYear ?? '',
      isPresent: parsedRange?.isPresent ?? false,
      priority: 'supporting',
      bullets: [],
    };

    if (parsedRange?.yearOnly) {
      needsReview[`${entry.id}-date`] = 'Date had only a year—please select start/end months.';
    } else if (!parsedRange?.startYear) {
      needsReview[`${entry.id}-date`] = 'Experience dates were not detected—please confirm.';
    }
    if (!entry.location) {
      needsReview[`${entry.id}-location`] = 'Location (or "Remote") was not detected—please add it.';
    }

    draft.experience.push(entry);
    currentExp = entry;
  }

  for (const exp of draft.experience) {
    exp.priority = exp.bullets.length >= 3 ? 'key' : 'supporting';
    if (exp.bullets.length === 0) {
      exp.bullets = [''];
      needsReview[`${exp.id}-bullets`] = 'No contribution bullets were extracted for this role.';
    }
  }

  // --- 5. Projects (plus Research and Publications mapped as Research projects) ---
  const parseProjectLines = (sectionLines: ImportedLine[], defaultType: ProjectType) => {
    const cleanLines = sectionLines.filter((l) => l.text.trim().length > 0);
    let currentProj: ProjectEntry | null = null;
    let lastProjField: 'tech' | 'link' | null = null;

    for (const line of cleanLines) {
      const text = line.text.trim();
      // Attach link-only lines (e.g., "[GitHub](url) | [Live Demo](url) | [Documentation](url)") to currentProj
      if (line.isLinkOnlyLine && line.richLinks && line.richLinks.length > 0) {
        if (currentProj) {
          const existing = currentProj.links ?? [];
          for (const rl of line.richLinks) {
            if (existing.some((l) => l.url.toLowerCase() === rl.url.toLowerCase())) continue;
            const detected = detectPlatformFromUrl(rl.url, 'project');
            const labelClean = rl.label.trim();
            const isPlatformMatch = labelClean.toLowerCase() === detected.toLowerCase();
            existing.push({
              id: createEntryId('imp-plink'),
              type: isPlatformMatch ? detected : (labelClean || detected),
              url: rl.url,
              label: labelClean,
              displayMode: isPlatformMatch ? 'platform-label' : 'custom-label',
              visible: true,
              order: existing.length,
            });
            if (!currentProj.url) currentProj.url = rl.url;
          }
          currentProj.links = existing;
          continue;
        }
      }
      if (text === '|') continue;
      if (line.isBullet) {
        if (currentProj) {
          currentProj.bullets.push(text);
          if (!currentProj.url && line.urls && line.urls.length > 0) {
            currentProj.url = line.urls[0];
          }
          lastProjField = null;
        } else {
          unmappedLines.push(text);
        }
        continue;
      }

      const techMatch = text.match(/^(?:technologies|tech\s+stack|tools)\s*:\s*(.+)$/i);
      if (techMatch && currentProj) {
        currentProj.technologies = techMatch[1].trim();
        lastProjField = 'tech';
        continue;
      }

      const linkMatch = text.match(/^(?:link|repo(?:sitory)?|demo|url|github)\s*:\s*(.*)$/i);
      if (linkMatch && currentProj) {
        const candidate = linkMatch[1].trim();
        if (candidate) {
          currentProj.url = candidate;
        }
        lastProjField = 'link';
        continue;
      }

      if (currentProj && lastProjField === 'link' && /^https:\/\//i.test(text)) {
        currentProj.url = currentProj.url ? `${currentProj.url}${text}` : text;
        continue;
      }

      if (
        currentProj &&
        currentProj.bullets.length > 0 &&
        isLikelyContinuation(currentProj.bullets[currentProj.bullets.length - 1], line)
      ) {
        currentProj.bullets[currentProj.bullets.length - 1] =
          `${currentProj.bullets[currentProj.bullets.length - 1]} ${text}`;
        continue;
      }

      if (
        currentProj &&
        lastProjField === 'tech' &&
        isLikelyContinuation(currentProj.technologies, line)
      ) {
        currentProj.technologies = `${currentProj.technologies} ${text}`.trim();
        continue;
      }

      if (!line.headingLevel && looksLikeSentenceOrBullet(text)) {
        if (currentProj) {
          currentProj.bullets.push(text);
          if (!currentProj.url && line.urls && line.urls.length > 0) {
            currentProj.url = line.urls[0];
          }
          lastProjField = null;
        } else {
          unmappedLines.push(text);
        }
        continue;
      }

      if (!line.headingLevel && !looksLikeProjectHeader(text)) {
        unmappedLines.push(text);
        continue;
      }

      let urlInHeader = '';
      let withoutUrl = text;
      const labeledUrlInHeader = text.match(
        /\s*\|\s*(?:github|repo(?:sitory)?|demo|link|url|paper)\s*:\s*(https?:\/\/[^\s|]+)/i,
      );
      if (labeledUrlInHeader) {
        urlInHeader = labeledUrlInHeader[1]
          .replace(/^http:\/\//i, 'https://')
          .replace(/[.,;:]+$/, '');
        withoutUrl = text.replace(labeledUrlInHeader[0], '').trim();
      } else {
        const bareUrl = text.match(URL_RE)?.[0] ?? '';
        if (bareUrl) {
          urlInHeader = bareUrl.replace(/[.,;:]+$/, '');
          withoutUrl = text.replace(bareUrl, '').replace(/[|—–-]+$/, '').trim();
        } else if (line.urls && line.urls.length > 0) {
          urlInHeader = line.urls[0];
        }
      }

      const { main, dateRaw } = splitTrailingDateSegment(withoutUrl);
      const parsedRange = parseDateRange(dateRaw);
      const parsedDate = parseSingleDate(dateRaw);

      let title = main;
      let projectType: ProjectType = defaultType;
      let isInProgress = Boolean(parsedDate?.isInProgress || parsedRange?.isPresent);

      if (/\b(?:ongoing|in\s+progress)\b/i.test(title)) {
        isInProgress = true;
        title = title.replace(/[,|—–-]?\s*\b(?:ongoing|in\s+progress)\b/gi, '').trim();
      }
      if (!projectType && /\bgraduation\s+project\b/i.test(title)) {
        projectType = 'Graduation project';
        title = title.replace(/[,|—–-]?\s*\bgraduation\s+project\b/gi, '').trim();
      }
      title = title.replace(/[,|—–-]+$/, '').trim();

      const typeParen = title.match(/^(.+?)\s*\(([^()]+)\)$/);
      if (typeParen) {
        const matched = matchProjectType(typeParen[2]);
        if (matched) {
          title = typeParen[1].trim();
          projectType = matched;
        }
      }
      if (title.includes('|')) {
        title = title
          .split(/\s*\|\s*/)
          .map((s) => s.trim())
          .filter(Boolean)
          .join(' — ');
      }

      const completionMonth = isInProgress
        ? ''
        : parsedDate?.month || parsedRange?.endMonth || parsedRange?.startMonth || '';
      const completionYear = isInProgress
        ? ''
        : parsedDate?.year || parsedRange?.endYear || parsedRange?.startYear || '';
      const yearOnly = Boolean(
        !isInProgress && (parsedDate?.yearOnly || (parsedRange?.yearOnly && !completionMonth)),
      );

      const initialLinks: NonNullable<ProjectEntry['links']> = [];
      if (line.richLinks && line.richLinks.length > 0) {
        for (const rl of line.richLinks) {
          const detected = detectPlatformFromUrl(rl.url, 'project');
          initialLinks.push({
            id: createEntryId('imp-plink'),
            type: detected,
            url: rl.url,
            label: rl.isLinkedTitle ? '' : rl.label,
            displayMode: rl.isLinkedTitle
              ? 'linked-title'
              : getDefaultDisplayMode(detected, 'project'),
            visible: true,
            order: initialLinks.length,
          });
        }
      }

      const entry: ProjectEntry = {
        id: createEntryId('imp-proj'),
        title,
        projectType,
        completionMonth,
        completionYear,
        isInProgress,
        technologies: '',
        url: urlInHeader || (line.richLinks?.[0]?.url ?? ''),
        links: initialLinks,
        linkLayout: 'auto',
        bullets: [],
      };

      if (yearOnly) {
        needsReview[`${entry.id}-date`] =
          'Project date had only a year—please select a completion month or mark In progress.';
      } else if (!completionYear && !isInProgress) {
        needsReview[`${entry.id}-date`] = 'Project completion date was not detected—please confirm.';
      }

      draft.projects.push(entry);
      currentProj = entry;
      lastProjField = null;
    }
  };

  parseProjectLines(buckets.projects, '');

  // --- 5b. Publications (native section; also preserves legacy ### Research-and-Publications project mapping) ---
  const researchClean = buckets.research.filter((l) => l.text.trim().length > 0);
  const hasMdSubheadings = researchClean.some((l) => Boolean(l.headingLevel && l.headingLevel >= 3));

  const parseCitationText = (raw: string): {
    authors: string;
    title: string;
    venue: string;
    date: string;
  } => {
    const clean = raw.trim();
    const yearMatch = clean.match(/\b((?:19|20)\d{2})\b/);
    const date = yearMatch ? yearMatch[1] : '';

    // Pattern: "Authors. Title. Venue, 2026, pp. 158–162."
    // Prefer matching through "et al." first so multi-author citations like
    // "M. Francies, B. Ramzy, et al. Title..." never split before "et al.".
    const authorMatch =
      clean.match(/^([A-Z][A-Za-z.\s,'’-]{2,120}?et\s+al\.)\s+(.+)$/) ||
      clean.match(/^([A-Z][A-Za-z.\s,'’-]{2,100}?[A-Z]\.\s+[A-Z][a-z]+\.)\s+(.+)$/);
    if (authorMatch) {
      const authors = authorMatch[1].replace(/\.+$/, '').trim();
      const rest = authorMatch[2].trim();
      const sentenceParts = rest.split(/\.\s+/);
      if (sentenceParts.length >= 2) {
        const title = sentenceParts[0].replace(/\.+$/, '').trim();
        const venue = sentenceParts.slice(1).join('. ').replace(/\.+$/, '').trim();
        return { authors, title, venue, date };
      }
      return { authors, title: rest.replace(/\.+$/, '').trim(), venue: '', date };
    }

    // Fallback: "Title | Venue | 2026"
    const pipes = clean.split(/\s*\|\s*/).map((s) => s.trim()).filter(Boolean);
    if (pipes.length >= 2) {
      return {
        authors: '',
        title: pipes[0],
        venue: pipes.slice(1).join(', '),
        date,
      };
    }

    return { authors: '', title: clean.replace(/\.+$/, '').trim(), venue: '', date };
  };

  if (hasMdSubheadings) {
    // Keep backward compatibility with cv-revised.md "Research and Publications" ### headings
    parseProjectLines(buckets.research, 'Research');
  }

  // Always extract native PublicationEntry items (bullet citations, plain citations, or ### headings)
  const parsedPublications: PublicationEntry[] = [];
  const parsedPubSectionLinks: NonNullable<CVDraft['publicationLinks']> = [];
  let currentPub: PublicationEntry | null = null;

  for (const line of researchClean) {
    const text = line.text.trim();
    if (text === '|') continue;

    // Section-level links before any publication entry (e.g., "[Google Scholar](...) | [ORCID](...)")
    if (!currentPub && !line.isBullet && line.isLinkOnlyLine && line.richLinks && line.richLinks.length > 0) {
      for (const rl of line.richLinks) {
        const detected = detectPlatformFromUrl(rl.url, 'publication-section');
        parsedPubSectionLinks.push({
          id: createEntryId('imp-pubsec-lnk'),
          type: detected,
          url: rl.url,
          label: rl.label,
          displayMode: 'platform-label',
          visible: true,
          order: parsedPubSectionLinks.length,
        });
      }
      continue;
    }

    // Entry-level link-only line under currentPub
    if (currentPub && !line.isBullet && line.isLinkOnlyLine && line.richLinks && line.richLinks.length > 0) {
      const existingLinks = currentPub.links ?? [];
      const seenCanon = new Set(existingLinks.map((l) => canonicalizeLinkDestination(l.url)));
      for (const rl of line.richLinks) {
        const canon = canonicalizeLinkDestination(rl.url);
        if (seenCanon.has(canon)) continue;
        seenCanon.add(canon);
        const detected = detectPlatformFromUrl(rl.url, 'publication');
        existingLinks.push({
          id: createEntryId('imp-pub-lnk'),
          type: detected,
          url: rl.url,
          label: rl.label,
          displayMode: rl.label.toLowerCase() === detected.toLowerCase() ? 'platform-label' : 'custom-label',
          visible: true,
          order: existingLinks.length,
        });
      }
      currentPub.links = existingLinks;
      continue;
    }

    // New publication entry: bullet citation OR ### heading
    if (line.isBullet || (line.headingLevel && line.headingLevel >= 3)) {
      if (line.isBullet && hasMdSubheadings && currentPub) {
        // Under ### heading, bullets are descriptions
        currentPub.description = currentPub.description
          ? `${currentPub.description} ${text}`
          : text;
        if (line.urls && line.urls.length > 0) {
          const existingLinks = currentPub.links ?? [];
          const seenCanon = new Set(existingLinks.map((l) => canonicalizeLinkDestination(l.url)));
          for (const u of line.urls) {
            const canon = canonicalizeLinkDestination(u);
            if (seenCanon.has(canon)) continue;
            seenCanon.add(canon);
            const detected = detectPlatformFromUrl(u, 'publication');
            existingLinks.push({
              id: createEntryId('imp-pub-lnk'),
              type: detected,
              url: u,
              label: detected,
              displayMode: existingLinks.length === 0 ? 'linked-title' : 'platform-label',
              visible: true,
              order: existingLinks.length,
            });
          }
          currentPub.links = existingLinks;
        }
        continue;
      }

      const parsedCit = parseCitationText(text);
      const pubLinks: NonNullable<PublicationEntry['links']> = [];
      const seenPubCanon = new Set<string>();
      if (line.richLinks && line.richLinks.length > 0) {
        line.richLinks.forEach((rl) => {
          const canon = canonicalizeLinkDestination(rl.url);
          if (seenPubCanon.has(canon)) return;
          seenPubCanon.add(canon);
          const detected = detectPlatformFromUrl(rl.url, 'publication');
          pubLinks.push({
            id: createEntryId('imp-pub-lnk'),
            type: detected,
            url: rl.url,
            label: rl.isLinkedTitle ? '' : rl.label,
            displayMode: rl.isLinkedTitle || pubLinks.length === 0 ? 'linked-title' : 'platform-label',
            visible: true,
            order: pubLinks.length,
          });
        });
      } else if (line.urls && line.urls.length > 0) {
        line.urls.forEach((u) => {
          const canon = canonicalizeLinkDestination(u);
          if (seenPubCanon.has(canon)) return;
          seenPubCanon.add(canon);
          const detected = detectPlatformFromUrl(u, 'publication');
          pubLinks.push({
            id: createEntryId('imp-pub-lnk'),
            type: detected,
            url: u,
            label: detected,
            displayMode: pubLinks.length === 0 ? 'linked-title' : 'platform-label',
            visible: true,
            order: pubLinks.length,
          });
        });
      }

      const pubEntry: PublicationEntry = {
        id: createEntryId('imp-pub'),
        authors: parsedCit.authors,
        title: parsedCit.title,
        venue: parsedCit.venue,
        date: parsedCit.date,
        description: '',
        visible: true,
        links: pubLinks,
        linkLayout: 'auto',
      };
      parsedPublications.push(pubEntry);
      currentPub = pubEntry;
      continue;
    }

    // Continuation / description line right below a bullet citation
    if (currentPub) {
      // Check if it's an "Author One, Author Two | Conference | 2026" metadata line under a ### heading
      if (hasMdSubheadings && !currentPub.authors && text.includes('|')) {
        const meta = text.split(/\s*\|\s*/).map((s) => s.trim()).filter(Boolean);
        if (meta[0]) currentPub.authors = meta[0];
        if (meta[1]) currentPub.venue = meta[1];
        if (meta[2]) currentPub.date = meta[2];
      } else {
        currentPub.description = currentPub.description
          ? `${currentPub.description} ${text}`
          : text;
      }
      if (line.urls && line.urls.length > 0) {
        const existingLinks = currentPub.links ?? [];
        const seenCanon = new Set(existingLinks.map((l) => canonicalizeLinkDestination(l.url)));
        for (const u of line.urls) {
          const canon = canonicalizeLinkDestination(u);
          if (seenCanon.has(canon)) continue;
          seenCanon.add(canon);
          const detected = detectPlatformFromUrl(u, 'publication');
          existingLinks.push({
            id: createEntryId('imp-pub-lnk'),
            type: detected,
            url: u,
            label: detected,
            displayMode: existingLinks.length === 0 ? 'linked-title' : 'platform-label',
            visible: true,
            order: existingLinks.length,
          });
        }
        currentPub.links = existingLinks;
      }
      continue;
    }

    // Plain citation without bullet
    const parsedCit = parseCitationText(text);
    const pubEntry: PublicationEntry = {
      id: createEntryId('imp-pub'),
      authors: parsedCit.authors,
      title: parsedCit.title,
      venue: parsedCit.venue,
      date: parsedCit.date,
      description: '',
      visible: true,
      links: (line.urls ?? []).map((u, i) => ({
        id: createEntryId('imp-pub-lnk'),
        type: detectPlatformFromUrl(u, 'publication'),
        url: u,
        label: '',
        displayMode: i === 0 ? 'linked-title' : 'platform-label',
        visible: true,
        order: i,
      })),
      linkLayout: 'auto',
    };
    parsedPublications.push(pubEntry);
    currentPub = pubEntry;
  }

  draft.publications = parsedPublications;
  draft.publicationLinks = parsedPubSectionLinks;

  for (const proj of draft.projects) {
    if (proj.bullets.length === 0) {
      proj.bullets = [''];
      needsReview[`${proj.id}-bullets`] = 'Add at least one contribution bullet for this project.';
    }
  }

  // --- 6. Certificates and Awards ---
  const certLines = buckets.certificates.filter((l) => l.text.trim().length > 0);
  const certsUseBullets = certLines.some((l) => l.isBullet);
  let currentCert: CertificateEntry | null = null;
  let lastCertField: 'link' | null = null;

  for (const line of certLines) {
    const text = line.text.trim();
    const credMatch = text.match(/^(?:credential|verify|link|url)\s*:\s*(.*)$/i);
    if (credMatch && currentCert) {
      currentCert.credentialUrl = credMatch[1].trim();
      lastCertField = 'link';
      continue;
    }
    if (currentCert && lastCertField === 'link' && /^https:\/\//i.test(text)) {
      currentCert.credentialUrl = currentCert.credentialUrl
        ? `${currentCert.credentialUrl}${text}`
        : text;
      continue;
    }

    // Wrapped continuation of a bulleted certificate line (e.g., "2nd of 42 student teams, 2026" on line 2)
    if (certsUseBullets && !line.isBullet && !line.headingLevel && currentCert && !currentCert.year) {
      const cleanedCont = text.replace(/^\|\s*/, '').trim();
      const contDate = splitTrailingDateSegment(cleanedCont);
      const parsedCont = parseSingleDate(contDate.dateRaw) || parseDateRange(contDate.dateRaw);
      if (parsedCont) {
        const contYear = 'year' in parsedCont ? parsedCont.year : parsedCont.endYear || parsedCont.startYear;
        const contMonth = 'month' in parsedCont ? parsedCont.month : parsedCont.endMonth || parsedCont.startMonth;
        if (contYear) {
          currentCert.year = contYear;
          if (contMonth && !currentCert.month) currentCert.month = contMonth;
          delete needsReview[`${currentCert.id}-date`];
        }
        const detailPart = contDate.main.replace(/[,|—–-]+$/, '').trim();
        if (detailPart) {
          currentCert.detail = currentCert.detail ? `${currentCert.detail} ${detailPart}` : detailPart;
        }
        continue;
      }
    }

    // Support compact bullet format: "Name, Organization | Detail, Dec 2026" or "Name, Organization | Dec 2026"
    const pipeParts = text.split(/\s*\|\s*/);
    let certMain = text;
    let certDateRaw = '';
    let certDetailInline = '';

    if (pipeParts.length >= 2) {
      certMain = pipeParts[0].trim();
      const rhs = pipeParts.slice(1).join(' | ').trim();
      if (parseSingleDate(rhs) || parseDateRange(rhs)) {
        // Pure date like "Dec 2026" or "2026" — keep detail empty
        certDateRaw = rhs;
      } else {
        const trailingCommaDate = rhs.match(
          /^(.*?),\s*((?:(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)[a-z]*\s+)?(?:19|20)\d{2})$/i,
        );
        if (trailingCommaDate) {
          certDetailInline = trailingCommaDate[1].trim();
          certDateRaw = trailingCommaDate[2].trim();
        } else {
          const rhsSplit = splitTrailingDateSegment(rhs);
          if (rhsSplit.dateRaw) {
            const candidateDetail = rhsSplit.main.replace(/[,\-–—|\s]+$/, '').trim();
            // Avoid dangling fragments like "Apr 2026 and" when multiple dates appear
            if (candidateDetail && !/\b(?:and|&)$/i.test(candidateDetail)) {
              certDetailInline = candidateDetail;
              certDateRaw = rhsSplit.dateRaw;
            } else {
              certDateRaw = rhs;
            }
          } else {
            certDateRaw = rhs;
          }
        }
      }
    } else {
      const split = splitTrailingDateSegment(text);
      certMain = split.main;
      certDateRaw = split.dateRaw;
    }

    const main = certMain;
    const dateRaw = certDateRaw;
    const yearMatch = dateRaw.match(/(?:19|20)\d{2}/);
    const monthMatch = dateRaw.match(/\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\b/i);
    const certMonth = monthMatch ? (MONTH_MAP[monthMatch[1].toLowerCase()] ?? '') : '';
    const standaloneYear = text.match(/^((?:19|20)\d{2})$/);

    if (currentCert && standaloneYear && !currentCert.year) {
      currentCert.year = standaloneYear[1];
      delete needsReview[`${currentCert.id}-year`];
      lastCertField = null;
      continue;
    }

    if (currentCert && !currentCert.organization && !yearMatch && !/\s+[—–]\s+/.test(text)) {
      if (currentCert.name.endsWith('—') || currentCert.name.endsWith('–')) {
        currentCert.name = currentCert.name.replace(/[—–]+$/, '').trim();
        currentCert.organization = text;
        delete needsReview[`${currentCert.id}-org`];
        lastCertField = null;
        continue;
      }
      if (!currentCert.year) {
        const combined = `${currentCert.name} ${text}`;
        const split = splitTitleAndOrg(combined);
        if (split.org) {
          currentCert.name = split.title;
          currentCert.organization = split.org;
          delete needsReview[`${currentCert.id}-org`];
          lastCertField = null;
          continue;
        }
      }
    }

    const hasHeaderStructure = Boolean(yearMatch || /\s+[—–]\s+/.test(main));

    if (currentCert && !hasHeaderStructure && !currentCert.detail && text.length <= 100) {
      currentCert.detail = text;
      lastCertField = null;
      continue;
    }

    if (!looksLikeCertificateHeader(text)) {
      unmappedLines.push(text);
      continue;
    }

    let { title, org } = splitTitleAndOrg(main);
    if (!org && main.includes(',')) {
      const lastComma = main.lastIndexOf(',');
      const leftPart = main.slice(0, lastComma).trim();
      const rightPart = main.slice(lastComma + 1).trim();
      if (leftPart && rightPart) {
        title = leftPart;
        org = rightPart;
      }
    }
    let name = title;
    let category: CertificateCategory = '';
    const catParen = title.match(/^(.+?)\s*\(([^()]+)\)$/);
    if (catParen) {
      const matched = matchCertificateCategory(catParen[2]);
      if (matched) {
        name = catParen[1].trim();
        category = matched;
      }
    }
    if (!category) {
      category = matchCertificateCategory(name);
    }

    const entry: CertificateEntry = {
      id: createEntryId('imp-cert'),
      category,
      name,
      organization: org,
      month: certMonth,
      year: yearMatch ? yearMatch[0] : '',
      credentialUrl: '',
      detail: certDetailInline,
    };

    if (!entry.category) {
      needsReview[`${entry.id}-category`] = 'Select a certificate/award category.';
    }
    if (!entry.organization) {
      needsReview[`${entry.id}-org`] = 'Issuing or awarding organization was not detected.';
    }
    if (!entry.year) {
      needsReview[`${entry.id}-year`] = 'Year was not detected.';
    }

    draft.certificates.push(entry);
    currentCert = entry;
    lastCertField = null;
  }

  // --- 7. Skills ---
  const rawSkillLines = buckets.skills.map((l) => l.text.trim()).filter(Boolean);
  // Join wrapped continuation lines (e.g., "Technical: ..., NLP, INT8" + "\nquantization, RAG")
  // so multi-word skills spanning a line break stay together as one skill.
  const skillLines: string[] = [];
  for (const line of rawSkillLines) {
    const hasPrefix = /^[^,;—–:]{2,45}(?:\s*(?:—|–|:)\s+|\s{2,})/.test(line);
    if (!hasPrefix && skillLines.length > 0) {
      skillLines[skillLines.length - 1] = `${skillLines[skillLines.length - 1]} ${line}`;
    } else {
      skillLines.push(line);
    }
  }
  const rawSkills: string[] = [];
  const parsedCategories: NonNullable<CVDraft['skills']['categories']> = [];
  const parsedPersonal: NonNullable<CVDraft['skills']['personal']> = [];
  const genericSkillPrefixRe = /^(?:technical(?:\s+skills?)?|skills?|additional|other)$/i;

  for (const line of skillLines) {
    // Handle combined CADS Skills subsections ("Languages: ..." / "Personal: ..." / "Personal skills: ...")
    const subLangMatch = line.match(/^languages?\s*(?:—|–|:)\s*(.+)$/i);
    if (subLangMatch) {
      buckets.languages.push({ text: subLangMatch[1].trim(), page: 1, isBullet: false });
      continue;
    }
    const subPersonalMatch = line.match(/^personal(?:\s+skills?)?\s*(?:—|–|:)\s*(.+)$/i);
    if (subPersonalMatch) {
      for (const item of subPersonalMatch[1].split(/\s*[,;|•]\s*/)) {
        const clean = item.trim();
        if (clean) {
          parsedPersonal.push({
            id: createEntryId('imp-pskill'),
            name: clean,
            evidenceSourceId: '',
            evidenceNote: '',
          });
        }
      }
      continue;
    }

    const labelMatch = line.match(/^([^,;—–:]{2,45})(?:\s*(?:—|–|:)\s+|\s{2,})(.+)$/);
    if (labelMatch) {
      const catName = labelMatch[1].trim();
      const rest = labelMatch[2].trim();
      const items = deduplicateSkills(
        rest
          .split(/\s*[,;|•]\s*/)
          .map((p) => p.trim())
          .filter(Boolean),
      );
      if (items.length === 0) continue;
      if (genericSkillPrefixRe.test(catName)) {
        rawSkills.push(...items);
      } else {
        const existingCat = parsedCategories.find(
          (c) => c.name.toLowerCase() === catName.toLowerCase(),
        );
        if (existingCat) {
          existingCat.items = deduplicateSkills([...existingCat.items, ...items]);
        } else {
          parsedCategories.push({
            id: createEntryId('imp-skill-cat'),
            name: catName,
            items,
          });
        }
      }
      continue;
    }

    for (const part of line.split(/\s*[,;|•]\s*/)) {
      const cleaned = part.trim();
      if (cleaned) rawSkills.push(cleaned);
    }
  }

  draft.skills.categories = parsedCategories;
  draft.skills.technical = deduplicateSkills(rawSkills);
  draft.skills.personal = parsedPersonal;
  if (draft.skills.categories.length === 0 && draft.skills.technical.length === 0) {
    needsReview['skills-technical'] = 'No technical skills were detected—please add at least one.';
  }

  // --- 8. Languages ---
  const langLines = buckets.languages.map((l) => l.text.trim()).filter(Boolean);
  for (const line of langLines) {
    const inlinePersonal = line.match(/^personal(?:\s+skills?)?\s*(?:—|–|:)\s*(.+)$/i);
    if (inlinePersonal) {
      for (const item of inlinePersonal[1].split(/\s*[,;|•]\s*/)) {
        const clean = item.trim();
        if (clean) {
          draft.skills.personal = [
            ...(draft.skills.personal ?? []),
            {
              id: createEntryId('imp-pskill'),
              name: clean,
              evidenceSourceId: '',
              evidenceNote: '',
            },
          ];
        }
      }
      continue;
    }
    const parts: string[] = [];
    let current = '';
    let depth = 0;
    for (const ch of line) {
      if (ch === '(') depth += 1;
      else if (ch === ')' && depth > 0) depth -= 1;
      if (depth === 0 && /[|,;•]/.test(ch)) {
        if (current.trim()) parts.push(current.trim());
        current = '';
      } else {
        current += ch;
      }
    }
    if (current.trim()) parts.push(current.trim());
    for (const part of parts) {
      let langName = part;
      let profRaw = '';
      const paren = part.match(/^(.+?)\s*\(([^()]+)\)$/);
      if (paren) {
        langName = paren[1].trim();
        profRaw = paren[2].trim();
      } else {
        const colonOrDash = part.split(/\s*[:\-–—]\s*/);
        if (colonOrDash.length === 2) {
          langName = colonOrDash[0].trim();
          profRaw = colonOrDash[1].trim();
        }
      }
      if (!langName) continue;
      const proficiency = profRaw ? matchLanguageProficiency(profRaw) : '';
      const entry: LanguageEntry = {
        id: createEntryId('imp-lang'),
        language: langName,
        proficiency,
      };
      if (!proficiency) {
        needsReview[`${entry.id}-proficiency`] =
          profRaw
            ? `Could not map proficiency "${profRaw}"—please select a level.`
            : 'Proficiency level was missing—please select a level.';
      }
      draft.languages.push(entry);
    }
  }

  // --- 9. Extracurricular Activities ---
  const extraLines = buckets.extracurriculars.filter((l) => l.text.trim().length > 0);
  let currentExtra: ExtracurricularEntry | null = null;

  for (const line of extraLines) {
    const text = line.text.trim();
    if (line.isBullet) {
      if (currentExtra) {
        currentExtra.bullets.push(text);
      } else {
        unmappedLines.push(text);
      }
      continue;
    }

    if (
      currentExtra &&
      currentExtra.bullets.length > 0 &&
      isLikelyContinuation(currentExtra.bullets[currentExtra.bullets.length - 1], line)
    ) {
      currentExtra.bullets[currentExtra.bullets.length - 1] =
        `${currentExtra.bullets[currentExtra.bullets.length - 1]} ${text}`;
      continue;
    }

    if (looksLikeSentenceOrBullet(text)) {
      if (currentExtra) {
        currentExtra.bullets.push(text);
      } else {
        unmappedLines.push(text);
      }
      continue;
    }

    if (!line.headingLevel && !looksLikeExperienceHeader(text)) {
      unmappedLines.push(text);
      continue;
    }

    const { main, dateRaw } = splitTrailingDateSegment(text);
    const parsedRange = parseDateRange(dateRaw);
    const { title, org } = splitTitleAndOrg(main);

    const entry: ExtracurricularEntry = {
      id: createEntryId('imp-extra'),
      role: title,
      organization: org,
      startMonth: parsedRange?.startMonth ?? '',
      startYear: parsedRange?.startYear ?? '',
      endMonth: parsedRange?.endMonth ?? '',
      endYear: parsedRange?.endYear ?? '',
      isPresent: parsedRange?.isPresent ?? false,
      priority: 'supporting',
      bullets: [],
    };

    if (parsedRange?.yearOnly) {
      needsReview[`${entry.id}-date`] = 'Date had only a year—please select start/end months.';
    } else if (!parsedRange?.startYear) {
      needsReview[`${entry.id}-date`] = 'Activity dates were not detected—please confirm.';
    }
    if (!entry.organization) {
      needsReview[`${entry.id}-org`] = 'Organization or program was not detected.';
    }

    draft.extracurriculars.push(entry);
    currentExtra = entry;
  }

  for (const extra of draft.extracurriculars) {
    extra.priority = extra.bullets.length >= 3 ? 'key' : 'supporting';
    if (extra.bullets.length === 0) {
      extra.bullets = [''];
      needsReview[`${extra.id}-bullets`] = 'No contribution bullets were extracted for this activity.';
    }
  }

  if (doc.lines.some((l) => /\[unreadable\s*[—–-]\s*page\s+\d+\]/i.test(l.text))) {
    warnings.push(
      'This file contains [unreadable — page N] markers from OCR/extraction. Review and replace those placeholders before exporting.',
    );
  }

  if (doc.ambiguousLayout) {
    needsReview['layout'] =
      'Ambiguous multi-column or table layout detected—review all mapped fields and unmapped text.';
  }

  return {
    proposed: draft,
    needsReview,
    unmappedLines,
    warnings,
    ambiguousLayout: doc.ambiguousLayout,
  };
}
