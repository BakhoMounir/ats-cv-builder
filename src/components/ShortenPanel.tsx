import type { ShortenSuggestion } from '../model/shortenAdvice';

interface ShortenPanelProps {
  pageCount: number;
  suggestions: ShortenSuggestion[];
  onJumpToField: (fieldId: string) => void;
}

export function ShortenPanel({
  pageCount,
  suggestions,
  onJumpToField,
}: ShortenPanelProps) {
  return (
    <section
      id="what-to-shorten-panel"
      className="shorten-panel"
      aria-labelledby="what-to-shorten-heading"
    >
      <div className="shorten-panel-header">
        <h2 id="what-to-shorten-heading" tabIndex={-1} className="shorten-panel-title">
          What to shorten
        </h2>
        <span className="page-count-badge is-error">
          {pageCount} pages · Limit is 2 pages
        </span>
      </div>

      <p className="shorten-panel-lead">
        <strong>
          Your CV is {pageCount} pages. Shorten it to 2 pages or fewer to export.
        </strong>{' '}
        All three exports (PDF, Word, and plain text) use this A4 PDF page count as the reference
        limit. Word pagination can vary by viewer, and plain text follows the PDF reference count.
        Your draft stays editable and saveable—no text is ever removed automatically.
      </p>

      {suggestions.length > 0 && (
        <ul className="shorten-suggestion-list">
          {suggestions.map((item) => (
            <li key={item.id} className="shorten-suggestion-card">
              <div className="shorten-suggestion-top">
                <span className="shorten-location">{item.locationLabel}</span>
                {item.onOverflowPage && (
                  <span className="overflow-pill">Spills past page 2</span>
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
