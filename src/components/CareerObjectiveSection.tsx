import {
  ACADEMIC_YEAR_OPTIONS,
  OBJECTIVE_MAX_WORDS,
  OBJECTIVE_PROMPT_TEXT,
  OBJECTIVE_RECOMMENDED_MAX_WORDS,
  OBJECTIVE_RECOMMENDED_MIN_WORDS,
} from '../model/constants';
import {
  analyzeObjectiveVagueness,
  buildCadsProfile,
  buildCareerObjective,
  countWords,
} from '../model/guidance';
import { formatMonthYear } from '../model/normalize';
import type {
  CVDraft,
  CareerObjectiveDraft,
  ObjectiveBuilderAnswers,
  ObjectiveEntryType,
  ObjectiveGraduationStatus,
} from '../model/types';

interface CareerObjectiveSectionProps {
  draft: CVDraft;
  errorMessage?: string;
  onChange: (next: CareerObjectiveDraft) => void;
}

interface SourceOption {
  id: string;
  label: string;
  title: string;
  entryType: ObjectiveEntryType;
}

export function CareerObjectiveSection({
  draft,
  errorMessage,
  onChange,
}: CareerObjectiveSectionProps) {
  const { objective } = draft;
  const isCads = (draft.cvMode ?? 'cads') === 'cads';
  const sectionTitle = 'Profile';
  const wordCount = countWords(objective.text);
  const vagueSuggestions = analyzeObjectiveVagueness(objective.text);

  const firstEdu = draft.education[0];
  const prefilledRole = objective.builder.targetRole || draft.contact.targetRole;
  const prefilledDegree =
    objective.builder.degreeField || firstEdu?.programme || firstEdu?.degreeName || '';
  const prefilledUniversity =
    objective.builder.universityName || firstEdu?.universityName || '';
  const prefilledGradStatus: ObjectiveGraduationStatus =
    firstEdu && !firstEdu.isExpectedGraduation ? 'graduated' : objective.builder.graduationStatus;
  const prefilledGradDate =
    objective.builder.graduationDateLabel ||
    (firstEdu
      ? formatMonthYear(firstEdu.graduationMonth, firstEdu.graduationYear)
      : '');

  const sourceOptions: SourceOption[] = [
    ...draft.projects
      .filter((p) => p.title.trim())
      .map((p) => ({
        id: p.id,
        label: `Project: ${p.title.trim()}`,
        title: p.title.trim(),
        entryType: (p.projectType === 'Research' ? 'research' : 'project') as ObjectiveEntryType,
      })),
    ...draft.experience
      .filter((e) => e.role.trim())
      .map((e) => ({
        id: e.id,
        label: `Experience: ${e.role.trim()}${e.organization.trim() ? ` (${e.organization.trim()})` : ''}`,
        title: e.role.trim(),
        entryType: (/intern/i.test(e.role)
          ? 'internship'
          : /research/i.test(e.role)
            ? 'research'
            : 'experience') as ObjectiveEntryType,
      })),
  ];

  const updateBuilder = (patch: Partial<ObjectiveBuilderAnswers>) => {
    onChange({
      ...objective,
      builder: {
        ...objective.builder,
        ...patch,
      },
    });
  };

  const handleSelectSource = (sourceId: string) => {
    const found = sourceOptions.find((opt) => opt.id === sourceId);
    if (!found) {
      updateBuilder({ selectedSourceId: '' });
      return;
    }
    updateBuilder({
      selectedSourceId: found.id,
      entryTitle: found.title,
      entryType: found.entryType,
    });
  };

  const handleGenerateDraft = () => {
    const effectiveAnswers: ObjectiveBuilderAnswers = {
      ...objective.builder,
      targetRole: prefilledRole,
      degreeField: prefilledDegree,
      universityName: prefilledUniversity,
      graduationStatus: prefilledGradStatus,
      graduationDateLabel: prefilledGradDate,
    };
    const generated = isCads
      ? buildCadsProfile(effectiveAnswers)
      : buildCareerObjective(effectiveAnswers);
    onChange({
      ...objective,
      builder: effectiveAnswers,
      text: generated,
    });
  };

  let wordStatusClass = 'is-valid';
  let wordStatusHint = `Recommended ${OBJECTIVE_RECOMMENDED_MIN_WORDS}–${OBJECTIVE_RECOMMENDED_MAX_WORDS} words (max ${OBJECTIVE_MAX_WORDS}).`;
  if (wordCount > OBJECTIVE_MAX_WORDS) {
    wordStatusClass = 'is-error';
    wordStatusHint = `Exceeds the ${OBJECTIVE_MAX_WORDS}-word maximum.`;
  } else if (wordCount > 0 && (wordCount < OBJECTIVE_RECOMMENDED_MIN_WORDS || wordCount > OBJECTIVE_RECOMMENDED_MAX_WORDS)) {
    wordStatusClass = 'is-warning';
    wordStatusHint = `Aim for ${OBJECTIVE_RECOMMENDED_MIN_WORDS}–${OBJECTIVE_RECOMMENDED_MAX_WORDS} words (max ${OBJECTIVE_MAX_WORDS}).`;
  }

  return (
    <section className="editor-section" aria-labelledby="section-heading-objective">
      <div className="section-header-row">
        <h2 id="section-heading-objective">2. {sectionTitle}</h2>
        <span className="section-required-tag">Required · Tip: write last</span>
      </div>

      <p className="prompt-callout">{OBJECTIVE_PROMPT_TEXT}</p>
      <p className="field-hint">
        <strong>Illustrative sample (do not copy):</strong> “Final-year Artificial Intelligence and
        Data Science student at Elsewedy University of Technology seeking a junior machine learning
        engineering role. Skilled in Python and PyTorch. Developed a land-cover classification model
        that achieved 96.2% accuracy on a held-out test set.”
      </p>

      <div className="mode-switch" role="group" aria-label={`${sectionTitle} writing mode`}>
        <button
          type="button"
          className={`btn btn-small ${objective.mode === 'guided' ? 'btn-primary' : 'btn-secondary'}`}
          aria-pressed={objective.mode === 'guided'}
          onClick={() => onChange({ ...objective, mode: 'guided' })}
        >
          Build from my answers
        </button>
        <button
          type="button"
          className={`btn btn-small ${objective.mode === 'manual' ? 'btn-primary' : 'btn-secondary'}`}
          aria-pressed={objective.mode === 'manual'}
          onClick={() => onChange({ ...objective, mode: 'manual' })}
        >
          Write my own
        </button>
      </div>

      {objective.mode === 'guided' && isCads && (
        <div className="guided-builder-box">
          <div className="field-grid two-col">
            <div className="field">
              <label htmlFor="obj-academic-year">Academic year</label>
              <select
                id="obj-academic-year"
                value={objective.builder.academicYear ?? 'Final-year'}
                onChange={(e) => updateBuilder({ academicYear: e.target.value })}
              >
                {ACADEMIC_YEAR_OPTIONS.map((yr) => (
                  <option key={yr} value={yr}>
                    {yr}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="obj-skill-one">Technical skill / tool #1</label>
              <input
                id="obj-skill-one"
                type="text"
                value={objective.builder.skillOne ?? ''}
                placeholder="e.g., Python, SolidWorks, AutoCAD, Adobe Illustrator"
                onChange={(e) => updateBuilder({ skillOne: e.target.value })}
              />
            </div>
            <div className="field">
              <label htmlFor="obj-skill-two">Technical skill / tool #2</label>
              <input
                id="obj-skill-two"
                type="text"
                value={objective.builder.skillTwo ?? ''}
                placeholder="e.g., PyTorch, MATLAB, PLC programming, Figma"
                onChange={(e) => updateBuilder({ skillTwo: e.target.value })}
              />
            </div>
          </div>
        </div>
      )}

      {objective.mode === 'guided' && (
        <div className="guided-builder-box">
          <div className="field-grid two-col">
            <div className="field">
              <label htmlFor="obj-targetRole">Target role</label>
              <input
                id="obj-targetRole"
                type="text"
                value={prefilledRole}
                placeholder="e.g., Junior AI Engineer"
                onChange={(e) => updateBuilder({ targetRole: e.target.value })}
              />
            </div>
            <div className="field">
              <label htmlFor="obj-degreeField">Degree / field of study</label>
              <input
                id="obj-degreeField"
                type="text"
                value={prefilledDegree}
                placeholder="e.g., AI and Data Science"
                onChange={(e) => updateBuilder({ degreeField: e.target.value })}
              />
            </div>
            <div className="field">
              <label htmlFor="obj-university">University (optional)</label>
              <input
                id="obj-university"
                type="text"
                value={prefilledUniversity}
                placeholder="e.g., Elsewedy University of Technology"
                onChange={(e) => updateBuilder({ universityName: e.target.value })}
              />
            </div>
            <div className="field">
              <label htmlFor="obj-gradStatus">Graduation status</label>
              <select
                id="obj-gradStatus"
                value={prefilledGradStatus}
                onChange={(e) =>
                  updateBuilder({
                    graduationStatus: e.target.value as ObjectiveGraduationStatus,
                  })
                }
              >
                <option value="expected">Final-year student (expected graduation)</option>
                <option value="graduated">Graduated</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor="obj-gradDate">Expected / graduation date (optional)</label>
              <input
                id="obj-gradDate"
                type="text"
                value={prefilledGradDate}
                placeholder="e.g., Jun 2027"
                onChange={(e) => updateBuilder({ graduationDateLabel: e.target.value })}
              />
            </div>
            <div className="field">
              <label htmlFor="obj-source">Pick a project or experience (optional)</label>
              <select
                id="obj-source"
                value={objective.builder.selectedSourceId}
                onChange={(e) => handleSelectSource(e.target.value)}
              >
                <option value="">-- Enter manually below --</option>
                {sourceOptions.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="obj-entryType">Evidence type</label>
              <select
                id="obj-entryType"
                value={objective.builder.entryType}
                onChange={(e) =>
                  updateBuilder({ entryType: e.target.value as ObjectiveEntryType })
                }
              >
                <option value="project">Project</option>
                <option value="internship">Internship</option>
                <option value="research">Research</option>
                <option value="experience">Other experience</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor="obj-entryTitle">Project / experience title</label>
              <input
                id="obj-entryTitle"
                type="text"
                value={objective.builder.entryTitle}
                placeholder="e.g., DistilBERT Inference Benchmark"
                onChange={(e) => updateBuilder({ entryTitle: e.target.value })}
              />
            </div>
          </div>

          <div className="field">
            <label htmlFor="obj-contribution">What you personally did</label>
            <input
              id="obj-contribution"
              type="text"
              value={objective.builder.personalContribution}
              placeholder="e.g., benchmarked dynamic INT8 against FP32 across batch sizes"
              onChange={(e) => updateBuilder({ personalContribution: e.target.value })}
            />
          </div>

          <div className="field">
            <label htmlFor="obj-interest">What part of the work interested you</label>
            <input
              id="obj-interest"
              type="text"
              value={objective.builder.whatInterestedMe}
              placeholder="e.g., investigating why INT8 improved throughput at batch size 1 and slowed down at batch size 64"
              onChange={(e) => updateBuilder({ whatInterestedMe: e.target.value })}
            />
          </div>

          <div className="field">
            <label htmlFor="obj-measured">
              Optional measured result with baseline and conditions
            </label>
            <input
              id="obj-measured"
              type="text"
              value={objective.builder.measuredResult}
              placeholder="e.g., INT8 reached 5.04× FP32 throughput at batch size 1 in CPU benchmarks"
              onChange={(e) => updateBuilder({ measuredResult: e.target.value })}
            />
          </div>

          <div className="field">
            <label htmlFor="obj-nextWork">
              Kind of work you want to contribute to in your first role
            </label>
            <input
              id="obj-nextWork"
              type="text"
              value={objective.builder.nextRoleContribution}
              placeholder="e.g., building and deploying machine-learning models"
              onChange={(e) => updateBuilder({ nextRoleContribution: e.target.value })}
            />
          </div>

          <div className="guided-builder-actions">
            <button
              type="button"
              className="btn btn-primary"
              onClick={handleGenerateDraft}
            >
              Generate objective draft
            </button>
            <span className="field-hint">
              Your manual edits below are preserved unless you click this button.
            </span>
          </div>
        </div>
      )}

      <div className="field">
        <div className="label-row">
          <label htmlFor="objective-text">
            Career Objective paragraph <span className="required-star" aria-hidden="true">*</span>
          </label>
          <span className={`word-count-badge ${wordStatusClass}`} aria-live="polite">
            {wordCount} / {OBJECTIVE_MAX_WORDS} words
          </span>
        </div>
        <textarea
          id="objective-text"
          rows={4}
          value={objective.text}
          aria-required="true"
          aria-invalid={errorMessage ? 'true' : undefined}
          aria-describedby={
            errorMessage ? 'objective-text-error objective-word-hint' : 'objective-word-hint'
          }
          placeholder="Write or refine your Career Objective (45–70 words recommended, 100 words max)..."
          onChange={(e) => onChange({ ...objective, text: e.target.value })}
        />
        <p id="objective-word-hint" className="field-hint">
          {wordStatusHint}
        </p>
        {errorMessage && (
          <p id="objective-text-error" className="field-error" role="alert">
            {errorMessage}
          </p>
        )}
        {vagueSuggestions.length > 0 && (
          <ul className="advisory-list" aria-label="Career objective suggestions">
            {vagueSuggestions.map((s) => (
              <li key={s.phrase} className="advisory-item">
                <strong>Suggestion (“{s.phrase}”):</strong> {s.suggestion}
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
