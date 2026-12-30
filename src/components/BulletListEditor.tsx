import { reviewBulletHeuristic } from '../model/bulletReview';
import { CADS_ACTION_VERBS } from '../model/constants';
import { countNonEmptyBullets } from '../model/validation';

interface BulletListEditorProps {
  idPrefix: string;
  label: string;
  bullets: string[];
  minBullets: number;
  maxBullets?: number;
  isCurrentRole?: boolean;
  errorMessage?: string;
  onChange: (bullets: string[]) => void;
}

export function BulletListEditor({
  idPrefix,
  label,
  bullets,
  minBullets,
  maxBullets,
  isCurrentRole = false,
  errorMessage,
  onChange,
}: BulletListEditorProps) {
  const nonEmptyCount = countNonEmptyBullets(bullets);
  const rangeText =
    maxBullets !== undefined ? `${minBullets}–${maxBullets}` : `${minBullets}+`;
  const countInRange =
    nonEmptyCount >= minBullets && (maxBullets === undefined || nonEmptyCount <= maxBullets);

  const updateBullet = (index: number, value: string) => {
    const next = [...bullets];
    next[index] = value;
    onChange(next);
  };

  const addBullet = () => {
    onChange([...bullets, '']);
  };

  const removeBullet = (index: number) => {
    if (bullets.length <= 1) {
      onChange(['']);
      return;
    }
    onChange(bullets.filter((_, i) => i !== index));
  };

  const moveBullet = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= bullets.length) return;
    const next = [...bullets];
    [next[index], next[target]] = [next[target], next[index]];
    onChange(next);
  };

  return (
    <div className="bullet-editor">
      <div className="bullet-editor-header">
        <span className="field-label">
          {label} <span className="required-star" aria-hidden="true">*</span>
        </span>
        <span
          className={`bullet-count-badge ${countInRange ? 'is-valid' : 'is-warning'}`}
          aria-live="polite"
        >
          {nonEmptyCount} non-blank / {rangeText} required
        </span>
      </div>

      <p className="field-hint">
        CADS formula: <strong>Action verb + what you did + tool or method + result</strong>.
        Suggested verbs: {CADS_ACTION_VERBS.join(', ')}. (Heuristic guidance below—never invents
        numbers; qualitative outcomes are valid.)
      </p>

      {errorMessage && (
        <p id={`${idPrefix}-error`} className="field-error" role="alert">
          {errorMessage}
        </p>
      )}

      <div className="bullet-list">
        {bullets.map((bullet, idx) => {
          const review = bullet.trim()
            ? reviewBulletHeuristic(bullet, { isCurrentRole })
            : null;
          const inputId = `${idPrefix}-bullet-${idx}`;
          return (
            <div key={idx} className="bullet-row">
              <div className="bullet-row-controls">
                <label htmlFor={inputId} className="sr-only">
                  {label} bullet {idx + 1}
                </label>
                <textarea
                  id={inputId}
                  rows={2}
                  value={bullet}
                  aria-required={idx === 0 ? 'true' : undefined}
                  aria-invalid={idx === 0 && Boolean(errorMessage) ? 'true' : undefined}
                  aria-describedby={
                    idx === 0 && errorMessage ? `${idPrefix}-error` : undefined
                  }
                  placeholder="e.g., Performed preventive maintenance on 12 production machines using maintenance logs, reducing recurring faults."
                  onChange={(e) => updateBullet(idx, e.target.value)}
                />
                <div className="row-action-buttons">
                  <button
                    type="button"
                    className="btn btn-small btn-secondary"
                    onClick={() => moveBullet(idx, -1)}
                    disabled={idx === 0}
                    aria-label={`Move bullet ${idx + 1} up`}
                  >
                    Move Up
                  </button>
                  <button
                    type="button"
                    className="btn btn-small btn-secondary"
                    onClick={() => moveBullet(idx, 1)}
                    disabled={idx === bullets.length - 1}
                    aria-label={`Move bullet ${idx + 1} down`}
                  >
                    Move Down
                  </button>
                  <button
                    type="button"
                    className="btn btn-small btn-ghost-danger"
                    onClick={() => removeBullet(idx)}
                    aria-label={`Remove bullet ${idx + 1}`}
                  >
                    Remove
                  </button>
                </div>
              </div>
              {review && (
                <div className={`bullet-review-strip level-${review.level}`}>
                  <div className="bullet-review-pills">
                    <span className="bullet-review-label">
                      {review.level === 'strong'
                        ? '✓ Strong'
                        : review.level === 'good'
                          ? '● Good'
                          : '○ Needs detail'}
                    </span>
                    <span className={review.hasStrongActionVerb ? 'pill-ok' : 'pill-warn'}>
                      {review.hasStrongActionVerb ? '✓' : '○'} Action verb
                    </span>
                    <span className={review.hasToolOrMethod ? 'pill-ok' : 'pill-warn'}>
                      {review.hasToolOrMethod ? '✓' : '○'} Tool/method
                    </span>
                    <span className={review.hasObservableResult ? 'pill-ok' : 'pill-warn'}>
                      {review.hasObservableResult ? '✓' : '○'} Result
                    </span>
                    <span className={review.tenseMatchesRole ? 'pill-ok' : 'pill-warn'}>
                      {review.tenseMatchesRole ? '✓' : '○'} Tense
                    </span>
                  </div>
                  {review.suggestions.length > 0 && (
                    <details className="bullet-suggestions-details">
                      <summary>
                        Guidance ({review.suggestions.length})
                      </summary>
                      <ul className="advisory-list" aria-label="Heuristic bullet suggestions">
                        {review.suggestions.slice(0, 2).map((s, sIdx) => (
                          <li key={sIdx} className="advisory-item">
                            {s}
                          </li>
                        ))}
                      </ul>
                    </details>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      <button type="button" className="btn btn-small btn-secondary" onClick={addBullet}>
        + Add Bullet
      </button>
    </div>
  );
}
