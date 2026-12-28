export type GpaStatus = 'above_or_equal_3' | 'below_3' | 'unavailable';

export type EntryPriority = 'key' | 'supporting';

export type ObjectiveMode = 'guided' | 'manual';

export type ObjectiveEntryType = 'project' | 'internship' | 'research' | 'experience';

export type ObjectiveGraduationStatus = 'expected' | 'graduated';

export type ProjectType =
  | ''
  | 'Coursework'
  | 'Research'
  | 'Graduation project'
  | 'Independent'
  | 'Other';

export type CertificateCategory =
  | ''
  | 'Course certificate'
  | 'Professional certification'
  | 'Training diploma'
  | 'Scholarship'
  | 'University honor'
  | 'Hackathon / competition placement'
  | 'Other professional distinction';

export type LanguageProficiency =
  | ''
  | 'Native'
  | 'Fluent'
  | 'Intermediate'
  | 'Basic'
  | 'CEFR C2'
  | 'CEFR C1'
  | 'CEFR B2'
  | 'CEFR B1'
  | 'CEFR A2'
  | 'CEFR A1';

export interface CustomLink {
  id: string;
  label: string;
  url: string;
}

export interface ContactInfo {
  fullName: string;
  targetRole: string;
  city: string;
  country: string;
  email: string;
  phone: string;
  linkedinUrl: string;
  githubUrl: string;
  portfolioUrl: string;
  otherLinks: CustomLink[];
}

export interface ObjectiveBuilderAnswers {
  targetRole: string;
  degreeField: string;
  universityName: string;
  graduationStatus: ObjectiveGraduationStatus;
  graduationDateLabel: string;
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

export interface EducationEntry {
  id: string;
  degreeName: string;
  universityName: string;
  graduationMonth: string;
  graduationYear: string;
  isExpectedGraduation: boolean;
  gpaStatus: GpaStatus;
  gpaEarned: string;
  gpaScale: string;
  relevantCoursework: string;
  academicActivities: string;
}

export interface ExperienceEntry {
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

export interface ProjectEntry {
  id: string;
  title: string;
  projectType: ProjectType;
  completionMonth: string;
  completionYear: string;
  isInProgress: boolean;
  technologies: string;
  url: string;
  bullets: string[];
}

export interface CertificateEntry {
  id: string;
  category: CertificateCategory;
  name: string;
  organization: string;
  year: string;
  credentialUrl: string;
  detail: string;
}

export interface SkillCategory {
  id: string;
  name: string;
  items: string[];
}

export interface SkillsDraft {
  technical: string[];
  categories?: SkillCategory[];
}

export interface LanguageEntry {
  id: string;
  language: string;
  proficiency: LanguageProficiency;
}

export interface ExtracurricularEntry {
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

export const DEFAULT_SECTION_ORDER = [
  'objective',
  'education',
  'experience',
  'projects',
  'certificates',
  'skills',
  'extracurriculars',
  'languages',
] as const;

export type BuiltinSectionKey = (typeof DEFAULT_SECTION_ORDER)[number];

export interface CustomSectionEntry {
  id: string;
  heading: string;
  subheading: string;
  date: string;
  bullets: string[];
}

export interface CustomSection {
  id: string;
  title: string;
  entries: CustomSectionEntry[];
}

export interface CVDraft {
  version: 1;
  isExample: boolean;
  contact: ContactInfo;
  objective: CareerObjectiveDraft;
  education: EducationEntry[];
  noExperienceYet: boolean;
  experience: ExperienceEntry[];
  projects: ProjectEntry[];
  noCertificatesYet: boolean;
  certificates: CertificateEntry[];
  skills: SkillsDraft;
  languages: LanguageEntry[];
  extracurriculars: ExtracurricularEntry[];
  customSections?: CustomSection[];
  sectionOrder?: string[];
}

export interface ValidationError {
  fieldId: string;
  section:
    | 'contact'
    | 'objective'
    | 'education'
    | 'experience'
    | 'projects'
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
  label: string;
  text: string;
  url: string;
}

export interface NormalizedEducation {
  id: string;
  degreeName: string;
  universityName: string;
  dateLabel: string;
  gpaText: string | null;
  relevantCoursework: string | null;
  academicActivities: string | null;
}

export interface NormalizedExperience {
  id: string;
  role: string;
  organization: string;
  location: string;
  organizationLine: string;
  dateLabel: string;
  bullets: string[];
}

export interface NormalizedProject {
  id: string;
  title: string;
  projectType: string | null;
  titleLine: string;
  dateLabel: string;
  technologies: string | null;
  url: string | null;
  bullets: string[];
}

export interface NormalizedCertificate {
  id: string;
  name: string;
  category: string;
  titleLine: string;
  organization: string;
  year: string;
  detail: string | null;
  credentialUrl: string | null;
}

export interface NormalizedSkillCategory {
  id: string;
  name: string;
  items: string[];
}

export interface NormalizedSkills {
  technical: string[];
  categories: NormalizedSkillCategory[];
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
}

export interface NormalizedCustomSectionEntry {
  id: string;
  heading: string;
  subheading: string;
  date: string;
  bullets: string[];
}

export interface NormalizedCustomSection {
  id: string;
  title: string;
  entries: NormalizedCustomSectionEntry[];
}

export interface NormalizedCV {
  contact: {
    fullName: string;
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
  certificates: NormalizedCertificate[];
  skills: NormalizedSkills;
  languages: NormalizedLanguage[];
  extracurriculars: NormalizedExtracurricular[];
  customSections: NormalizedCustomSection[];
  sectionOrder: string[];
}
