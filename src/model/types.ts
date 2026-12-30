export type CVMode = 'cads' | 'custom';

export type GpaStatus = 'include' | 'above_or_equal_3' | 'below_3' | 'unavailable';

export type EntryPriority = 'key' | 'supporting';

export type ObjectiveMode = 'guided' | 'manual';

export type ObjectiveEntryType =
  | 'project'
  | 'internship'
  | 'research'
  | 'experience'
  | 'competition'
  | 'lab';

export type ObjectiveGraduationStatus = 'expected' | 'graduated';

export type ProjectType =
  | ''
  | 'Graduation project'
  | 'Semester project'
  | 'Coursework'
  | 'Laboratory assignment'
  | 'Workshop'
  | 'Studio project'
  | 'Competition'
  | 'Personal project'
  | 'Research'
  | 'Independent'
  | 'Other';

export type CertificateCategory =
  | ''
  | 'Course certificate'
  | 'Professional certification'
  | 'Training diploma'
  | 'Scholarship'
  | "Dean's List"
  | 'University honor'
  | 'Hackathon / competition placement'
  | 'Leadership / committee role'
  | 'Other professional distinction';

export type LanguageProficiency =
  | ''
  | 'Native'
  | 'Fluent'
  | 'Advanced'
  | 'Intermediate'
  | 'Basic'
  | 'CEFR C2'
  | 'CEFR C1'
  | 'CEFR B2'
  | 'CEFR B1'
  | 'CEFR A2'
  | 'CEFR A1';

export interface DocumentTypography {
  bodyFontSizePt: 10 | 10.5 | 11 | 11.5 | 12;
  fontFamily: 'Arial' | 'Calibri';
}

export type LinkDisplayMode =
  | 'short-url'
  | 'full-url'
  | 'platform-label'
  | 'custom-label'
  | 'linked-title';

export type LinkLayout = 'auto' | 'inline' | 'below-title';

export interface CVLink {
  id: string;
  type: string;
  url: string;
  label?: string;
  displayMode: LinkDisplayMode;
  visible: boolean;
  order: number;
}

export interface LinkableEntry {
  links?: CVLink[];
  linkLayout?: LinkLayout;
}

export interface CustomLink {
  id: string;
  label: string;
  url: string;
}

export interface ContactInfo {
  fullName: string;
  preferredFirstName?: string;
  preferredLastName?: string;
  targetRole: string;
  city: string;
  country: string;
  email: string;
  phone: string;
  linkedinUrl: string;
  githubUrl: string;
  portfolioUrl: string;
  behanceUrl?: string;
  otherLinks: CustomLink[];
  professionalLinks?: CVLink[];
}

export interface ObjectiveBuilderAnswers {
  academicYear?: string;
  targetRole: string;
  degreeField: string;
  universityName: string;
  graduationStatus: ObjectiveGraduationStatus;
  graduationDateLabel: string;
  skillOne?: string;
  skillTwo?: string;
  selectedSourceId: string;
  entryType: ObjectiveEntryType;
  entryTitle: string;
  personalContribution: string;
  whatInterestedMe: string;
  measuredResult: string;
  nextRoleContribution: string;
}

export interface CareerObjectiveDraft {
  mode: ObjectiveMode;
  text: string;
  builder: ObjectiveBuilderAnswers;
}

export interface EducationEntry extends LinkableEntry {
  id: string;
  degreeName: string;
  programme?: string;
  universityName: string;
  startMonth?: string;
  startYear?: string;
  graduationMonth: string;
  graduationYear: string;
  isExpectedGraduation: boolean;
  gpaStatus: GpaStatus;
  gpaEarned: string;
  gpaScale: string;
  relevantCoursework: string;
  academicActivities: string;
}

export interface ExperienceEntry extends LinkableEntry {
  id: string;
  role: string;
  organization: string;
  location: string;
  startMonth: string;
  startYear: string;
  endMonth: string;
  endYear: string;
  isPresent: boolean;
  priority: EntryPriority;
  bullets: string[];
}

export interface ProjectEntry extends LinkableEntry {
  id: string;
  title: string;
  projectType: ProjectType;
  completionMonth: string;
  completionYear: string;
  isInProgress: boolean;
  technologies: string;
  url: string;
  portfolioUrl?: string;
  problem?: string;
  individualResponsibility?: string;
  results?: string;
  bullets: string[];
}

export interface PublicationEntry extends LinkableEntry {
  id: string;
  authors: string;
  title: string;
  shortTitle?: string;
  venue: string;
  date: string;
  description: string;
  visible?: boolean;
}

export interface CertificateEntry extends LinkableEntry {
  id: string;
  category: CertificateCategory;
  name: string;
  organization: string;
  month?: string;
  year: string;
  credentialUrl: string;
  detail: string;
  competitiveScale?: string;
}

export interface SkillCategory {
  id: string;
  name: string;
  items: string[];
}

export interface PersonalSkillEntry {
  id: string;
  name: string;
  evidenceSourceId?: string;
  evidenceNote?: string;
}

export interface SkillsDraft {
  technical: string[];
  categories?: SkillCategory[];
  personal?: PersonalSkillEntry[];
}

export interface LanguageEntry {
  id: string;
  language: string;
  proficiency: LanguageProficiency;
}

export interface ExtracurricularEntry extends LinkableEntry {
  id: string;
  role: string;
  organization: string;
  startMonth: string;
  startYear: string;
  endMonth: string;
  endYear: string;
  isPresent: boolean;
  priority: EntryPriority;
  bullets: string[];
}

export const CADS_SECTION_ORDER = [
  'objective',
  'education',
  'experience',
  'projects',
  'publications',
  'certificates',
  'skills',
] as const;

export const DEFAULT_SECTION_ORDER = [
  'objective',
  'education',
  'extracurriculars',
  'experience',
  'projects',
  'publications',
  'certificates',
  'skills',
  'languages',
] as const;

export type BuiltinSectionKey = (typeof DEFAULT_SECTION_ORDER)[number];

export interface CustomSectionEntry extends LinkableEntry {
  id: string;
  heading: string;
  subheading: string;
  date: string;
  bullets: string[];
}

export interface CustomSection {
  id: string;
  title: string;
  sectionLinks?: CVLink[];
  entries: CustomSectionEntry[];
}

export interface CVDraft {
  version: 1;
  linksMigrationVersion?: number;
  cvMode?: CVMode;
  targetPageLimit?: 1 | 2;
  isExample: boolean;
  contact: ContactInfo;
  objective: CareerObjectiveDraft;
  education: EducationEntry[];
  noExperienceYet: boolean;
  experience: ExperienceEntry[];
  noProjectsYet?: boolean;
  projects: ProjectEntry[];
  publications?: PublicationEntry[];
  publicationLinks?: CVLink[];
  noCertificatesYet: boolean;
  certificates: CertificateEntry[];
  skills: SkillsDraft;
  languages: LanguageEntry[];
  extracurriculars: ExtracurricularEntry[];
  customSections?: CustomSection[];
  sectionOrder?: string[];
  customFilenameStem?: string;
  filenamePreset?: 'role' | 'programme';
  jobDescription?: string;
  typography?: DocumentTypography;
}

export interface ValidationError {
  fieldId: string;
  section:
    | 'contact'
    | 'objective'
    | 'education'
    | 'experience'
    | 'projects'
    | 'publications'
    | 'certificates'
    | 'skills'
    | 'languages'
    | 'extracurriculars'
    | 'custom';
  message: string;
}

export interface AdvisorySuggestion {
  phrase: string;
  suggestion: string;
}

export interface NormalizedLink {
  id?: string;
  type?: string;
  label: string;
  text: string;
  url: string;
  displayMode?: LinkDisplayMode;
}

export interface NormalizedEducation {
  id: string;
  degreeName: string;
  programme: string;
  universityName: string;
  dateLabel: string;
  gpaText: string | null;
  relevantCoursework: string | null;
  academicActivities: string | null;
  titleLinkUrl?: string | null;
  links?: NormalizedLink[];
  linkLayout?: LinkLayout;
}

export interface NormalizedExperience {
  id: string;
  role: string;
  organization: string;
  location: string;
  organizationLine: string;
  dateLabel: string;
  bullets: string[];
  titleLinkUrl?: string | null;
  links?: NormalizedLink[];
  linkLayout?: LinkLayout;
}

export interface NormalizedProject {
  id: string;
  title: string;
  projectType: string | null;
  titleLine: string;
  dateLabel: string;
  technologies: string | null;
  url: string | null;
  portfolioUrl: string | null;
  bullets: string[];
  titleLinkUrl?: string | null;
  links?: NormalizedLink[];
  linkLayout?: LinkLayout;
}

export interface NormalizedPublication {
  id: string;
  authors: string;
  title: string;
  shortTitle: string | null;
  displayTitle: string;
  venue: string;
  date: string;
  description: string | null;
  titleLinkUrl?: string | null;
  links?: NormalizedLink[];
  linkLayout?: LinkLayout;
}

export interface NormalizedCertificate {
  id: string;
  name: string;
  category: string;
  titleLine: string;
  organization: string;
  dateLabel: string;
  year: string;
  detail: string | null;
  competitiveScale: string | null;
  credentialUrl: string | null;
  titleLinkUrl?: string | null;
  links?: NormalizedLink[];
  linkLayout?: LinkLayout;
}

export interface NormalizedSkillCategory {
  id: string;
  name: string;
  items: string[];
}

export interface NormalizedPersonalSkill {
  id: string;
  name: string;
  evidenceSourceId: string | null;
  evidenceNote: string | null;
}

export interface NormalizedSkills {
  technical: string[];
  categories: NormalizedSkillCategory[];
  personal: NormalizedPersonalSkill[];
}

export interface NormalizedLanguage {
  id: string;
  language: string;
  proficiency: string;
}

export interface NormalizedExtracurricular {
  id: string;
  role: string;
  organization: string;
  dateLabel: string;
  bullets: string[];
  titleLinkUrl?: string | null;
  links?: NormalizedLink[];
  linkLayout?: LinkLayout;
}

export interface NormalizedCustomSectionEntry {
  id: string;
  heading: string;
  subheading: string;
  date: string;
  bullets: string[];
  titleLinkUrl?: string | null;
  links?: NormalizedLink[];
  linkLayout?: LinkLayout;
}

export interface NormalizedCustomSection {
  id: string;
  title: string;
  sectionLinks?: NormalizedLink[];
  entries: NormalizedCustomSectionEntry[];
}

export interface NormalizedCV {
  cvMode: CVMode;
  targetPageLimit: 1 | 2;
  programme: string;
  typography: DocumentTypography;
  contact: {
    fullName: string;
    preferredFirstName: string;
    preferredLastName: string;
    targetRole: string;
    location: string;
    email: string;
    phone: string;
    links: NormalizedLink[];
  };
  objective: string;
  education: NormalizedEducation[];
  experience: NormalizedExperience[];
  projects: NormalizedProject[];
  publications: NormalizedPublication[];
  publicationLinks: NormalizedLink[];
  certificates: NormalizedCertificate[];
  skills: NormalizedSkills;
  languages: NormalizedLanguage[];
  extracurriculars: NormalizedExtracurricular[];
  customSections: NormalizedCustomSection[];
  sectionOrder: string[];
  customFilenameStem: string;
  filenamePreset: 'role' | 'programme';
}
