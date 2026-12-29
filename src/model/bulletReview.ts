import { BULLET_VAGUE_PATTERNS, CADS_ACTION_VERBS } from './constants';

export interface BulletReviewResult {
  hasStrongActionVerb: boolean;
  hasSpecificContribution: boolean;
  hasToolOrMethod: boolean;
  hasObservableResult: boolean;
  hasQuantitativeEvidence: boolean;
  tenseMatchesRole: boolean;
  isConcise: boolean;
  weakPhraseMatches: Array<{ phrase: string; suggestion: string }>;
  suggestions: string[];
  level: 'strong' | 'good' | 'needs_work';
}

const STRONG_PAST_VERBS = new Set([
  'built', 'designed', 'tested', 'analyzed', 'analysed', 'installed', 'programmed',
  'maintained', 'improved', 'organized', 'organised', 'led', 'presented', 'trained',
  'reduced', 'increased', 'developed', 'implemented', 'created', 'automated',
  'evaluated', 'benchmarked', 'measured', 'configured', 'calibrated', 'resolved',
  'carried', 'performed', 'fabricated', 'modeled', 'modelled', 'simulated',
  'drafted', 'authored', 'coauthored', 'deployed', 'migrated', 'integrated',
  'refactored', 'validated', 'verified', 'documented', 'coordinated', 'delivered',
  'produced', 'inspected', 'diagnosed', 'troubleshot', 'machined', 'wired',
  'prototyped', 'compared', 'achieved', 'cut', 'streamlined', 'prepared', 'audited',
]);

const STRONG_PRESENT_VERBS = new Set([
  'build', 'design', 'test', 'analyze', 'analyse', 'install', 'program',
  'maintain', 'improve', 'organize', 'organise', 'lead', 'present', 'train',
  'reduce', 'increase', 'develop', 'implement', 'create', 'automate',
  'evaluate', 'benchmark', 'measure', 'configure', 'calibrate', 'resolve',
  'carry', 'perform', 'fabricate', 'model', 'simulate', 'draft', 'author',
  'deploy', 'migrate', 'integrate', 'refactor', 'validate', 'verify', 'document',
  'coordinate', 'deliver', 'produce', 'inspect', 'diagnose', 'troubleshoot',
  'prototype', 'compare', 'achieve', 'cut', 'streamline', 'prepare', 'audit',
]);

const TOOL_OR_METHOD_RE =
  /\b(?:using|with|via|through|in|on|by)\s+[A-Za-z0-9#+./-]{2,}|\b(?:Python|SQL|C\+\+|C#|JavaScript|TypeScript|PyTorch|TensorFlow|scikit-learn|MATLAB|Simulink|SolidWorks|AutoCAD|ANSYS|PLC|SCADA|Arduino|STM32|FPGA|Verilog|VHDL|Illustrator|Photoshop|Figma|InDesign|Blender|Revit|Excel|Power BI|Tableau|Docker|Git|Linux|PostgreSQL|FastAPI|React|Node\.js|AWS|Terraform|pytest|log|checklist|CAD|CNC|oscilloscope|multimeter|helpdesk|benchmark|regression|simulation)\b/i;

const OUTCOME_OR_RESULT_RE =
  /\b(?:reducing|reduced|cutting|cut|increasing|increased|improving|improved|achieving|achieved|earning|earned|growing|grew|keeping|kept|enabling|enabled|saving|saved|preventing|prevented|eliminating|eliminated|adopted|delivered|deployed|published|selected|ranked|resulting in|so that|which\s+\w+|allowing|streamlining|maintaining\s+\d|under\s+\d|within\s+\d|out of\s+\d)\b/i;

const QUANT_RE = /\b\d+(?:[.,]\d+)?(?:\s*(?:%|×|x|ms|s|min|hours?|hrs?|days?|weeks?|months?|machines?|tickets?|users?|clients?|students?|teams?|classes?|projects?|samples?|rows?|records?|k|m))?\b/i;

export function reviewBulletHeuristic(
  rawBullet: string,
  options?: { isCurrentRole?: boolean },
): BulletReviewResult {
  const text = rawBullet.trim();
  if (!text) {
    return {
      hasStrongActionVerb: false,
      hasSpecificContribution: false,
      hasToolOrMethod: false,
      hasObservableResult: false,
      hasQuantitativeEvidence: false,
      tenseMatchesRole: true,
      isConcise: true,
      weakPhraseMatches: [],
      suggestions: [],
      level: 'needs_work',
    };
  }

  const words = text.split(/\s+/).filter(Boolean);
  const firstWord = (words[0] ?? '').replace(/^[^A-Za-z]+|[^A-Za-z]+$/g, '').toLowerCase();
  const isCurrent = Boolean(options?.isCurrentRole);

  const isPastVerb = STRONG_PAST_VERBS.has(firstWord) || (/^[a-z]{3,}ed$/.test(firstWord) && firstWord !== 'assisted' && firstWord !== 'helped' && firstWord !== 'worked' && firstWord !== 'participated');
  const isPresentVerb = STRONG_PRESENT_VERBS.has(firstWord);
  const hasStrongActionVerb = isPastVerb || isPresentVerb;

  const weakPhraseMatches = BULLET_VAGUE_PATTERNS.filter((p) => p.pattern.test(text)).map((p) => ({
    phrase: p.phrase,
    suggestion: p.suggestion,
  }));

  const hasSpecificContribution = words.length >= 6 && weakPhraseMatches.length === 0;
  const hasToolOrMethod = TOOL_OR_METHOD_RE.test(text);
  const hasQuantitativeEvidence = QUANT_RE.test(text);
  const hasObservableResult = OUTCOME_OR_RESULT_RE.test(text) || hasQuantitativeEvidence;
  const isConcise = words.length <= 32 && text.length <= 210;

  let tenseMatchesRole = true;
  if (isCurrent && isPastVerb && !isPresentVerb) {
    tenseMatchesRole = false;
  } else if (!isCurrent && isPresentVerb && !isPastVerb) {
    tenseMatchesRole = false;
  }

  const suggestions: string[] = [];
  for (const m of weakPhraseMatches) {
    suggestions.push(`Avoid "${m.phrase}": ${m.suggestion}`);
  }
  if (!hasStrongActionVerb) {
    suggestions.push(
      `Start with a strong action verb (e.g., ${CADS_ACTION_VERBS.slice(0, 6).join(', ')}).`,
    );
  }
  if (!tenseMatchesRole) {
    suggestions.push(
      isCurrent
        ? 'This is a current role—CADS recommends present tense (e.g., "Build", "Maintain", "Analyze").'
        : 'This is a completed role or project—CADS recommends past tense (e.g., "Built", "Maintained", "Analyzed").',
    );
  }
  if (!hasToolOrMethod) {
    suggestions.push(
      'Name the specific tool, software, equipment, or method you used where relevant.',
    );
  }
  if (!hasObservableResult) {
    suggestions.push(
      'Add an observable result or concrete deliverable (qualitative outcomes are fine when numbers were not measured; never invent metrics).',
    );
  }
  if (!isConcise) {
    suggestions.push(
      `This bullet is ${words.length} words—consider tightening it to 1–2 crisp lines for faster scanning.`,
    );
  }

  let level: BulletReviewResult['level'] = 'needs_work';
  if (
    hasStrongActionVerb &&
    weakPhraseMatches.length === 0 &&
    hasToolOrMethod &&
    hasObservableResult &&
    tenseMatchesRole &&
    isConcise
  ) {
    level = 'strong';
  } else if (hasStrongActionVerb && weakPhraseMatches.length === 0 && (hasToolOrMethod || hasObservableResult)) {
    level = 'good';
  }

  return {
    hasStrongActionVerb,
    hasSpecificContribution,
    hasToolOrMethod,
    hasObservableResult,
    hasQuantitativeEvidence,
    tenseMatchesRole,
    isConcise,
    weakPhraseMatches,
    suggestions,
    level,
  };
}
