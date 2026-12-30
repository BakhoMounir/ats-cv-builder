import { MAX_CV_PAGES } from '../exporters/pdf';
import type { ShortenSuggestion } from '../model/shortenAdvice';

interface ShortenPanelProps {
  pageCount: number;
  targetPageLimit?: 1 | 2;
  overflowLines?: number;
  suggestions: ShortenSuggestion[];
  onJumpToField: (fieldId: string) => void;
}

export function ShortenPanel({
  pageCount,
  targetPageLimit = MAX_CV_PAGES,
  overflowLines,
  suggestions,
  onJumpToField,
}: ShortenPanelProps) {
  const isHardBlocked = pageCount > MAX_CV_PAGES;
  const lineSummary =
    typeof overflowLines === 'number' && overflowLines > 0
      ? ` by approximately ${overflowLines} ${overflowLines === 1 ? 'line' : 'lines'}`
      : '';

  return (
    <section
      id="what-to-shorten-panel"
      className="shorten-panel"
      aria-labelledby="what-to-shorten-heading"
    >
      <div className="shorten-panel-header">
        <h2 id="what-to-shorten-heading" tabIndex={-1} className="shorten-panel-title">
          {isHardBlocked ? 'What to shorten' : 'One-page optimization tips'}
        </h2>
        <span className={`page-count-badge ${isHardBlocked ? 'is-error' : 'is-amber'}`}>
          {isHardBlocked
            ? `${pageCount} pages · Limit is 2 pages`
            : `${pageCount} pages · Target is 1 page`}
        </span>
      </div>

      <p className="shorten-panel-lead">
        {isHardBlocked ? (
          <>
            <strong>
              Your CV is {pageCount} pages. Shorten it to 2 pages or fewer to export.
            </strong>{' '}
            All three exports (PDF, Word, and plain text) use this A4 PDF page count as the
            reference limit. Word pagination can vary by viewer, and plain text follows the PDF
            reference count. Your draft stays editable and saveable—no text is ever removed
            automatically.
          </>
        ) : (
          <>
            <strong>
              Your CV exceeds {targetPageLimit === 1 ? 'one page' : `${targetPageLimit} pages`}
              {lineSummary}.
            </strong>{' '}
            You can still export a 2-page CV, or follow the suggestions below to fit onto 1 page
            without shrinking fonts or losing key evidence.
          </>
        )}
      </p>

      {suggestions.length > 0 && (
        <ul className="shorten-suggestion-list">
          {suggestions.map((item) => (
            <li key={item.id} className="shorten-suggestion-card">
              <div className="shorten-suggestion-top">
                <span className="shorten-location">{item.locationLabel}</span>
                {item.onOverflowPage && (
                  <span className="overflow-pill">
                    Spills past page {isHardBlocked ? MAX_CV_PAGES : targetPageLimit}
                  </span>
                )}
              </div>
              {item.excerpt && <p className="shorten-excerpt">“{item.excerpt}”</p>}
              <p className="shorten-advice">{item.advice}</p>
              <div className="shorten-actions">
                <button
                  type="button"
                  className="btn btn-small btn-secondary"
                  onClick={() => onJumpToField(item.fieldId)}
                >
                  Jump to field
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
