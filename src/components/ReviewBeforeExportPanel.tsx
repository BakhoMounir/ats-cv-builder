import { useMemo, useState } from 'react';
import {
  buildAutomaticChecklist,
  CADS_MANUAL_CHECKLIST_ITEMS,
} from '../model/cadsChecklist';
import { buildCadsFilename } from '../model/normalize';
import type { CVDraft, NormalizedCV } from '../model/types';

interface ReviewBeforeExportPanelProps {
  draft: CVDraft;
  cv: NormalizedCV;
  pdfPageCount: number | null;
  onJumpToField: (fieldId: string) => void;
  onChangeFilenameStem: (stem: string) => void;
}

export function ReviewBeforeExportPanel({
  draft,
  cv,
  pdfPageCount,
  onJumpToField,
  onChangeFilenameStem,
}: ReviewBeforeExportPanelProps) {
  const [expanded, setExpanded] = useState(false);
  const [checkedManual, setCheckedManual] = useState<Record<string, boolean>>({});

  const autoItems = useMemo(
    () => buildAutomaticChecklist(draft, cv, pdfPageCount),
    [draft, cv, pdfPageCount],
  );

  const errorCount = autoItems.filter((i) => i.status === 'error').length;
  const warningCount = autoItems.filter((i) => i.status === 'warning').length;
  const defaultFilenamePdf = buildCadsFilename(cv, 'pdf');

  const toggleManual = (id: string) => {
    setCheckedManual((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <section className="editor-section review-checklist-panel" aria-labelledby="review-export-h">
      <div className="section-header-row">
        <h2 id="review-export-h">Review Before Export (CADS Checklist)</h2>
        <div className="row-action-buttons">
          <span className="section-optional-tag">
            {errorCount > 0
              ? `${errorCount} error${errorCount === 1 ? '' : 's'}`
              : warningCount > 0
                ? `${warningCount} suggestion${warningCount === 1 ? '' : 's'}`
                : 'All automatic checks clear'}
          </span>
          <button
            type="button"
            className="btn btn-small btn-secondary"
            aria-expanded={expanded}
            onClick={() => setExpanded((prev) => !prev)}
          >
            {expanded ? 'Hide Checklist' : 'Open Review Checklist'}
          </button>
        </div>
      </div>

      <p className="field-hint">
        Review automatic checks and manual proofreading items before exporting. Default CADS
        filename: <code>{defaultFilenamePdf}</code>
      </p>

      {expanded && (
        <div className="checklist-body">
          <div className="field">
            <label htmlFor="export-filename-stem">
              Export filename (without extension — default follows{' '}
              <code>Firstname_Lastname_Programme_CV</code>)
            </label>
            <input
              id="export-filename-stem"
              type="text"
              value={draft.customFilenameStem ?? ''}
              placeholder={defaultFilenamePdf.replace(/\.pdf$/i, '')}
              onChange={(e) => onChangeFilenameStem(e.target.value)}
            />
            <span className="field-hint">
              PDF: <code>{buildCadsFilename(cv, 'pdf')}</code> · Word:{' '}
              <code>{buildCadsFilename(cv, 'docx')}</code> · Text:{' '}
              <code>{buildCadsFilename(cv, 'txt')}</code>
            </span>
          </div>

          <h3>Automatic Checks</h3>
          <ul className="auto-checklist-list">
            {autoItems.map((item) => (
              <li key={item.id} className={`checklist-row status-${item.status}`}>
                <div className="checklist-row-main">
                  <span className="checklist-badge" aria-hidden="true">
                    {item.status === 'pass' ? '✓' : item.status === 'error' ? '✕' : '!'}
                  </span>
                  <div>
                    <strong>{item.label}:</strong> {item.detail}
                  </div>
                </div>
                {item.fieldId && item.status !== 'pass' && (
                  <button
                    type="button"
                    className="btn btn-small btn-secondary"
                    onClick={() => onJumpToField(item.fieldId!)}
                  >
                    Fix
                  </button>
                )}
              </li>
            ))}
          </ul>

          <h3>Manual Student Confirmation</h3>
          <ul className="manual-checklist-list">
            {CADS_MANUAL_CHECKLIST_ITEMS.map((item) => (
              <li key={item.id}>
                <label className="checkbox-field">
                  <input
                    type="checkbox"
                    checked={Boolean(checkedManual[item.id])}
                    onChange={() => toggleManual(item.id)}
                  />
                  <span>{item.label}</span>
                </label>
              </li>
            ))}
          </ul>

          <div className="cads-support-box">
            <p>
              <strong>Optional external ATS tools</strong> (each has its own independent privacy
              policy; this builder never uploads your CV automatically):{' '}
              <a href="https://www.jobscan.co/" target="_blank" rel="noopener noreferrer">
                Jobscan
              </a>
              {' · '}
              <a href="https://resumeworded.com/" target="_blank" rel="noopener noreferrer">
                Resume Worded
              </a>
              {' · '}
              <a href="https://www.wordclouds.com/" target="_blank" rel="noopener noreferrer">
                WordClouds
              </a>
            </p>
            <p>
              <strong>SUTech CADS Support:</strong>{' '}
              <a href="mailto:CADS@sut.edu.eg">CADS@sut.edu.eg</a> · Room 206
            </p>
            <p className="field-hint">
              This builder follows the CADS Student Toolkit recommendations and is not officially
              certified or endorsed by CADS.
            </p>
          </div>
        </div>
      )}
    </section>
  );
}
