import type {
  CertificateCategory,
  EntryPriority,
  LanguageProficiency,
  ProjectType,
} from './types';

export const MONTHS: ReadonlyArray<{ value: string; label: string; short: string }> = [
  { value: '01', label: 'January', short: 'Jan' },
  { value: '02', label: 'February', short: 'Feb' },
  { value: '03', label: 'March', short: 'Mar' },
  { value: '04', label: 'April', short: 'Apr' },
  { value: '05', label: 'May', short: 'May' },
  { value: '06', label: 'June', short: 'Jun' },
  { value: '07', label: 'July', short: 'Jul' },
  { value: '08', label: 'August', short: 'Aug' },
  { value: '09', label: 'September', short: 'Sep' },
  { value: '10', label: 'October', short: 'Oct' },
  { value: '11', label: 'November', short: 'Nov' },
  { value: '12', label: 'December', short: 'Dec' },
];

export const BULLET_LIMITS: Record<EntryPriority, { min: number; max: number; label: string }> = {
  key: { min: 3, max: 5, label: 'Key (3–5 bullets)' },
  supporting: { min: 1, max: 2, label: 'Supporting (1–2 bullets)' },
};

export const OBJECTIVE_RECOMMENDED_MIN_WORDS = 45;
export const OBJECTIVE_RECOMMENDED_MAX_WORDS = 70;
export const OBJECTIVE_MAX_WORDS = 100;

export const OBJECTIVE_PROMPT_TEXT =
  'Which full-time role are you applying for? Tell us what you study and when you expect to graduate. Pick one project, internship, or research experience that shows how you work. Describe what you personally did, what part of the work interested you, and what you learned or improved. If you measured a result, tell us what you compared it against and under what conditions. Finish with the kind of work you want to contribute to in your first role.';

export const PROJECT_TYPES: ReadonlyArray<Exclude<ProjectType, ''>> = [
  'Coursework',
  'Research',
  'Graduation project',
  'Independent',
  'Other',
];

export const CERTIFICATE_CATEGORIES: ReadonlyArray<Exclude<CertificateCategory, ''>> = [
  'Course certificate',
  'Professional certification',
  'Training diploma',
  'Scholarship',
  'University honor',
  'Hackathon / competition placement',
  'Other professional distinction',
];

export const LANGUAGE_PROFICIENCIES: ReadonlyArray<Exclude<LanguageProficiency, ''>> = [
  'Native',
  'Fluent',
  'Intermediate',
  'Basic',
  'CEFR C2',
  'CEFR C1',
  'CEFR B2',
  'CEFR B1',
  'CEFR A2',
  'CEFR A1',
];

export const WRITING_GUIDE_RULES: ReadonlyArray<string> = [
  'Start with what you personally did. Name the thing you changed, such as an API, dataset, testing procedure, report, or event. Add the method or tool when it helps the reader understand the work.',
  'State the most consequential outcome you can support. Ask "Who used it?", "What became faster, easier, or more reliable?", "What decision did this work enable?", or "What did the evaluation show?" Put the strongest role-relevant bullet first.',
  'Give measurements enough context to be meaningful. For a percentage improvement, state what was measured, the baseline, the new result, and the relevant workload or time period. For model evaluation, include the metric, evaluation scope, and comparison or test condition. Use only details you can verify and are allowed to disclose.',
  'When impact was not measured, use concrete evidence such as a delivered artifact, a change adopted by a team, the scope of testing, or a documented finding. A strong factual bullet without numbers is completely valid—never estimate savings or invent adoption claims.',
  'For team projects, distinguish your personal contribution from the team’s result (for example, "Implemented the validation checks for a team-built dashboard").',
  'For key entries, use the available bullets to show different aspects of the work, such as implementation, evaluation, rollout, or collaboration that changed the outcome. For supporting entries, keep the strongest one or two contributions and skip routine duties.',
  'Reuse job-description terminology when it accurately describes your work (for example, "PostgreSQL", "unit testing", or "data validation"). Avoid keyword stuffing, tool lists without context, and promotional verbs that exaggerate ownership.',
];

export interface WritingExample {
  before: string;
  after: string;
  guidance: string;
}

export const WRITING_GUIDE_EXAMPLES: ReadonlyArray<WritingExample> = [
  {
    before: 'Worked on improving model performance.',
    after:
      'Benchmarked dynamic INT8 against FP32 for DistilBERT and measured 5.04× FP32 throughput at batch size 1.',
    guidance:
      'Add a second finding only if it changes how the reader interprets the result. For example, INT8 reached 86% of FP32 throughput at batch size 64 in the benchmark.',
  },
  {
    before: 'Responsible for onboarding.',
    after:
      'Created a checklist for account setup and equipment requests that the team adopted for onboarding new interns.',
    guidance:
      'If you verified that the checklist reduced setup time, show the before-and-after times and how they were measured.',
  },
  {
    before: 'Team player with excellent communication.',
    after:
      'Documented common data-validation failures and used the guide to train incoming volunteers.',
    guidance:
      'Name the people or work that benefited. Include a number only if it adds useful context.',
  },
  {
    before: 'Built a satellite image classifier with high accuracy.',
    after:
      'Compared feature representations for four EuroSAT land-cover classes and achieved 0.9613 macro-F1 with DINOv2 features in the project evaluation.',
    guidance:
      'Name the metric. Include the split or sample size if it helps the reader interpret the result and you have verified it.',
  },
];

export interface VaguePattern {
  pattern: RegExp;
  phrase: string;
  suggestion: string;
}

export const OBJECTIVE_VAGUE_PATTERNS: ReadonlyArray<VaguePattern> = [
  {
    pattern: /\bresults[- ]driven\b/i,
    phrase: 'results-driven',
    suggestion:
      'Replace "results-driven" with one specific contribution, technical interest, or verified outcome from a project or role.',
  },
  {
    pattern: /\bhard[- ]?working\b/i,
    phrase: 'hardworking',
    suggestion:
      'Replace "hardworking" with concrete evidence of how you worked on a specific task, project, or evaluation.',
  },
  {
    pattern: /\bfast learner\b/i,
    phrase: 'fast learner',
    suggestion:
      'Replace "fast learner" by naming a tool, concept, or technical problem you actually applied in a project or internship.',
  },
  {
    pattern: /\bseeking a challenging position\b/i,
    phrase: 'seeking a challenging position',
    suggestion:
      'Replace "seeking a challenging position" with the exact kind of work you want to contribute to in your first full-time role.',
  },
  {
    pattern: /\bself[- ]starter\b/i,
    phrase: 'self-starter',
    suggestion:
      'Replace "self-starter" with an example of something you built, investigated, or improved independently.',
  },
  {
    pattern: /\bdetail[- ]oriented\b/i,
    phrase: 'detail-oriented',
    suggestion:
      'Replace "detail-oriented" with a specific check, test, or verification you ran in your work.',
  },
];

export const BULLET_VAGUE_PATTERNS: ReadonlyArray<VaguePattern> = [
  {
    pattern: /\bworked on\b/i,
    phrase: 'worked on',
    suggestion: 'Which part did you personally implement, test, or change?',
  },
  {
    pattern: /\bhelped with\b/i,
    phrase: 'helped with',
    suggestion: 'What was your specific personal contribution compared with the rest of the team?',
  },
  {
    pattern: /\bassisted with\b/i,
    phrase: 'assisted with',
    suggestion: 'Which concrete task or artifact did you deliver yourself?',
  },
  {
    pattern: /\bimproved performance\b/i,
    phrase: 'improved performance',
    suggestion: 'Which metric changed, compared with what baseline, and under what conditions?',
  },
  {
    pattern: /\bresponsible for\b/i,
    phrase: 'responsible for',
    suggestion: 'What specific action did you take and what changed or was delivered as a result?',
  },
  {
    pattern: /\bteam player\b/i,
    phrase: 'team player',
    suggestion: 'Which team effort did you support, and what concrete artifact or outcome resulted?',
  },
  {
    pattern: /\bhigh accuracy\b/i,
    phrase: 'high accuracy',
    suggestion: 'Which exact metric and evaluation setup did you verify?',
  },
];
