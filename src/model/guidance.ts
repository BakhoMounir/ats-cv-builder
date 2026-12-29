import {
  BULLET_VAGUE_PATTERNS,
  OBJECTIVE_VAGUE_PATTERNS,
} from './constants';
import type { AdvisorySuggestion, ObjectiveBuilderAnswers } from './types';

export function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

export function analyzeObjectiveVagueness(text: string): AdvisorySuggestion[] {
  const suggestions: AdvisorySuggestion[] = [];
  for (const item of OBJECTIVE_VAGUE_PATTERNS) {
    if (item.pattern.test(text)) {
      suggestions.push({ phrase: item.phrase, suggestion: item.suggestion });
    }
  }
  return suggestions;
}

export function analyzeBulletVagueness(text: string): AdvisorySuggestion[] {
  const suggestions: AdvisorySuggestion[] = [];
  for (const item of BULLET_VAGUE_PATTERNS) {
    if (item.pattern.test(text)) {
      suggestions.push({ phrase: item.phrase, suggestion: item.suggestion });
    }
  }
  return suggestions;
}

function cleanSentencePart(value: string): string {
  return value.trim().replace(/[.?!]+$/, '').trim();
}

function ensurePeriod(sentence: string): string {
  const trimmed = sentence.trim();
  if (!trimmed) return '';
  return /[.?!]$/.test(trimmed) ? trimmed : `${trimmed}.`;
}

/**
 * Deterministic Career Objective generator keyed to entryType and graduationStatus.
 * Preserves the student's exact technical terms and claims with zero randomness or locale dependence.
 */
export function buildCareerObjective(answers: ObjectiveBuilderAnswers): string {
  const role = cleanSentencePart(answers.targetRole) || 'entry-level';
  const field = cleanSentencePart(answers.degreeField) || 'university';
  const university = cleanSentencePart(answers.universityName);
  const gradDate = cleanSentencePart(answers.graduationDateLabel);
  const entryTitle = cleanSentencePart(answers.entryTitle);
  const contribution = cleanSentencePart(answers.personalContribution);
  const interest = cleanSentencePart(answers.whatInterestedMe);
  const measured = cleanSentencePart(answers.measuredResult);
  const nextWork = cleanSentencePart(answers.nextRoleContribution);

  const universityClause = university ? ` at ${university}` : '';
  const gradDateClause = gradDate ? ` (${gradDate})` : '';

  let sentence1: string;
  if (answers.graduationStatus === 'graduated') {
    sentence1 = `I am a ${field} graduate${universityClause}${gradDateClause}, applying for ${role} roles.`;
  } else {
    sentence1 = `I am a final-year ${field} student${universityClause}${gradDateClause}, applying for ${role} roles.`;
  }

  let contextLead: string;
  switch (answers.entryType) {
    case 'internship':
      contextLead = entryTitle
        ? `During my ${entryTitle} internship`
        : 'During my internship';
      break;
    case 'research':
      contextLead = entryTitle
        ? `In my ${entryTitle} research`
        : 'In my research work';
      break;
    case 'experience':
      contextLead = entryTitle
        ? `In my ${entryTitle} role`
        : 'In my hands-on experience';
      break;
    case 'project':
    default:
      contextLead = entryTitle
        ? `While working on ${entryTitle}`
        : 'In my recent project work';
      break;
  }

  const evidenceParts: string[] = [];
  if (contribution && interest) {
    evidenceParts.push(`${contextLead}, I ${contribution} and enjoyed ${interest}`);
  } else if (contribution) {
    evidenceParts.push(`${contextLead}, I ${contribution}`);
  } else if (interest) {
    evidenceParts.push(`${contextLead}, I focused on ${interest}`);
  }

  if (measured) {
    evidenceParts.push(ensurePeriod(measured));
  }

  const sentence2 =
    evidenceParts.length > 0
      ? evidenceParts.map((part) => ensurePeriod(part)).join(' ')
      : '';

  const sentence3 = nextWork
    ? ensurePeriod(`I want to bring this approach to a team ${nextWork}`)
    : '';

  return [sentence1, sentence2, sentence3].filter(Boolean).join(' ');
}

/**
 * Deterministic CADS 3-sentence Profile generator:
 * Sentence 1: Academic year, programme, university, and target role.
 * Sentence 2: Two relevant technical skills, tools, or methods.
 * Sentence 3: One specific piece of evidence with personal contribution and verified outcome.
 * Never invents achievements, skills, or metrics.
 */
export function buildCadsProfile(answers: ObjectiveBuilderAnswers): string {
  const year = cleanSentencePart(answers.academicYear ?? '') ||
    (answers.graduationStatus === 'graduated' ? 'Recent' : 'Final-year');
  const programme = cleanSentencePart(answers.degreeField);
  const university = cleanSentencePart(answers.universityName);
  const targetRole = cleanSentencePart(answers.targetRole);
  const skillOne = cleanSentencePart(answers.skillOne ?? '');
  const skillTwo = cleanSentencePart(answers.skillTwo ?? '');
  const entryTitle = cleanSentencePart(answers.entryTitle);
  const contribution = cleanSentencePart(answers.personalContribution);
  const outcome = cleanSentencePart(answers.measuredResult);

  // Sentence 1
  const studentPhrase =
    answers.graduationStatus === 'graduated' || year.toLowerCase().includes('graduate')
      ? `${programme ? `${programme} graduate` : 'University graduate'}${university ? ` from ${university}` : ''}`
      : `${year} ${programme ? `${programme} student` : 'university student'}${university ? ` at ${university}` : ''}`;
  const rolePhrase = targetRole ? ` seeking a ${targetRole} role` : '';
  const sentence1 = ensurePeriod(`${studentPhrase}${rolePhrase}`);

  // Sentence 2
  let sentence2 = '';
  if (skillOne && skillTwo) {
    sentence2 = ensurePeriod(`Skilled in ${skillOne} and ${skillTwo}`);
  } else if (skillOne || skillTwo) {
    sentence2 = ensurePeriod(`Skilled in ${skillOne || skillTwo}`);
  }

  // Sentence 3
  let sentence3 = '';
  if (contribution && outcome) {
    sentence3 = ensurePeriod(
      `${contribution}${entryTitle && !contribution.toLowerCase().includes(entryTitle.toLowerCase()) ? ` (${entryTitle})` : ''}, ${outcome}`,
    );
  } else if (contribution) {
    sentence3 = ensurePeriod(
      `${contribution}${entryTitle && !contribution.toLowerCase().includes(entryTitle.toLowerCase()) ? ` on ${entryTitle}` : ''}`,
    );
  } else if (outcome) {
    sentence3 = ensurePeriod(outcome);
  }

  return [sentence1, sentence2, sentence3].filter(Boolean).join(' ');
}
