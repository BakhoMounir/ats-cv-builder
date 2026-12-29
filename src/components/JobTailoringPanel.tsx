import { useMemo, useState } from 'react';
import { analyzeJobDescription } from '../model/jobTailoring';
import type { NormalizedCV } from '../model/types';

interface JobTailoringPanelProps {
  jobDescription: string;
  cv: NormalizedCV;
  onChange: (next: string) => void;
}

export function JobTailoringPanel({
  jobDescription,
  cv,
  onChange,
}: JobTailoringPanelProps) {
  const [expanded, setExpanded] = useState(false);
  const [showBars, setShowBars] = useState(true);

  const analysis = useMemo(
    () => analyzeJobDescription(jobDescription, cv),
    [jobDescription, cv],
  );

  const maxCount = analysis.topKeywords[0]?.count ?? 1;

  return (
    <section className="editor-section tailoring-panel" aria-labelledby="tailoring-heading">
      <div className="section-header-row">
        <h2 id="tailoring-heading">Job Description Tailoring (Optional)</h2>
        <div className="row-action-buttons">
          {analysis.totalExtractedKeywords > 0 && (
            <span className="section-optional-tag">
              Keyword coverage: {analysis.coveragePercent}% ({analysis.matchedCount}/
              {analysis.totalExtractedKeywords})
            </span>
          )}
          <button
            type="button"
            className="btn btn-small btn-secondary"
            aria-expanded={expanded}
            onClick={() => setExpanded((prev) => !prev)}
          >
            {expanded ? 'Hide Tailoring Panel' : 'Paste Job Advert'}
          </button>
        </div>
      </div>

      <p className="field-hint">
        Paste a real job or internship advert to compare its keywords locally in your browser.
        Nothing is sent over the network, and keywords are never inserted automatically—include a
        term only when it honestly describes your experience.
      </p>

      {expanded && (
        <div className="tailoring-body">
          <div className="field">
            <label htmlFor="job-description-input">Full job description text</label>
            <textarea
              id="job-description-input"
              rows={5}
              value={jobDescription}
              placeholder="Paste the job or internship posting here (e.g., Python, AutoCAD, SolidWorks, CI/CD, Power BI, project management...)"
              onChange={(e) => onChange(e.target.value)}
            />
          </div>

          {analysis.totalExtractedKeywords > 0 && (
            <div className="tailoring-results">
              <div className="tailoring-summary-box">
                <strong>
                  Keyword coverage: {analysis.coveragePercent}% ({analysis.matchedCount} of{' '}
                  {analysis.totalExtractedKeywords} extracted terms matched)
                </strong>
                <p className="field-hint">
                  Calculated locally as matched extracted terms divided by total frequent/technical
                  terms in the advert. This is a keyword coverage check—not an ATS score or hiring
                  probability.
                </p>
              </div>

              {analysis.matchedKeywords.length > 0 && (
                <div className="tailoring-group">
                  <h3>Already in your CV ({analysis.matchedKeywords.length})</h3>
                  <div className="keyword-chip-list">
                    {analysis.matchedKeywords.map((k) => (
                      <span key={k.term} className="keyword-chip is-matched">
                        {k.term} ({k.count})
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {analysis.missingKeywords.length > 0 && (
                <div className="tailoring-group">
                  <h3>
                    Missing from your CV ({analysis.missingKeywords.length}) — add only if true for
                    you
                  </h3>
                  <ul className="missing-keyword-list">
                    {analysis.missingKeywords.map((k) => (
                      <li key={k.term}>
                        <strong>{k.term}</strong> (mentioned {k.count}×) — consider adding evidence
                        in: <em>{k.suggestedSections.join(', ')}</em>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="tailoring-viz-header">
                <button
                  type="button"
                  className="btn btn-small btn-secondary"
                  onClick={() => setShowBars((prev) => !prev)}
                >
                  {showBars ? 'Hide Frequency Chart' : 'Show Frequency Chart'}
                </button>
                <span className="field-hint">
                  In-editor visualization only—never included in exported CV files.
                </span>
              </div>

              {showBars && (
                <div className="keyword-bars" aria-label="Job description keyword frequency">
                  {analysis.topKeywords.slice(0, 12).map((k) => (
                    <div key={k.term} className="keyword-bar-row">
                      <span className="keyword-bar-label">{k.term}</span>
                      <div className="keyword-bar-track">
                        <div
                          className={`keyword-bar-fill ${k.matchedInCv ? 'is-matched' : 'is-missing'}`}
                          style={{ width: `${Math.max(12, Math.round((k.count / maxCount) * 100))}%` }}
                        />
                      </div>
                      <span className="keyword-bar-count">{k.count}×</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
