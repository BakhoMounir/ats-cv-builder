import { useEffect, useRef, useState } from 'react';
import {
  MAX_FEEDBACK_COMMENT_LENGTH,
  submitFeedback,
} from '../services/feedbackService';

interface FeedbackModalProps {
  open: boolean;
  isUnlockGate: boolean;
  onSubmitted: (message: string) => void;
  onClose: () => void;
}

export function FeedbackModal({
  open,
  isUnlockGate,
  onSubmitted,
  onClose,
}: FeedbackModalProps) {
  const [rating, setRating] = useState<number>(5);
  const [helpful, setHelpful] = useState<boolean>(true);
  const [comment, setComment] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!open) {
      setErrorMsg(null);
      setIsSubmitting(false);
      return;
    }
    closeBtnRef.current?.focus();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setErrorMsg(null);
    const result = await submitFeedback({ rating, helpful, comment });
    setIsSubmitting(false);
    if (!result.ok) {
      setErrorMsg(result.message);
      return;
    }
    setComment('');
    onSubmitted(result.message);
  };

  return (
    <div className="dialog-backdrop" role="presentation" onClick={onClose}>
      <div
        className="dialog-panel feedback-modal-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="feedback-modal-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="import-modal-header">
          <div>
            <h2 id="feedback-modal-title" className="dialog-title">
              {isUnlockGate ? 'Quick feedback to view & export your CV' : 'Share your feedback'}
            </h2>
            <p className="field-hint">
              Takes 10 seconds and helps improve this tool for SUTECH students. Only your rating
              and comment are sent—your CV data never leaves your browser.
            </p>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            className="btn btn-small btn-secondary"
            onClick={onClose}
          >
            Close
          </button>
        </div>

        <form className="feedback-form" onSubmit={(e) => void handleSubmit(e)}>
          <fieldset className="feedback-fieldset">
            <legend>How would you rate this CV builder?</legend>
            <div className="rating-row" role="radiogroup" aria-label="Rating out of 5">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  role="radio"
                  aria-checked={rating === star}
                  className={`rating-pill ${rating === star ? 'is-selected' : ''}`}
                  onClick={() => setRating(star)}
                >
                  {star} ★
                </button>
              ))}
            </div>
          </fieldset>

          <fieldset className="feedback-fieldset">
            <legend>Did this CV builder help you?</legend>
            <div className="mode-switch">
              <button
                type="button"
                className={`btn btn-small ${helpful ? 'btn-teal' : 'btn-secondary'}`}
                aria-pressed={helpful}
                onClick={() => setHelpful(true)}
              >
                Yes, it helped
              </button>
              <button
                type="button"
                className={`btn btn-small ${!helpful ? 'btn-teal' : 'btn-secondary'}`}
                aria-pressed={!helpful}
                onClick={() => setHelpful(false)}
              >
                Needs improvement
              </button>
            </div>
          </fieldset>

          <div className="field">
            <label htmlFor="feedback-comment">
              What worked well or what should we improve? (optional)
            </label>
            <textarea
              id="feedback-comment"
              rows={3}
              maxLength={MAX_FEEDBACK_COMMENT_LENGTH}
              value={comment}
              placeholder="Share a quick suggestion or bug report..."
              onChange={(e) => setComment(e.target.value)}
            />
          </div>

          {errorMsg && (
            <p className="field-error" role="alert">
              {errorMsg}
            </p>
          )}

          <div className="dialog-actions">
            <button type="button" className="btn btn-secondary" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={isSubmitting}>
              {isSubmitting
                ? 'Submitting…'
                : isUnlockGate
                  ? 'Submit Feedback & Unlock CV'
                  : 'Submit Feedback'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
