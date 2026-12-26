import { useCallback, useEffect, useMemo, useState } from 'react';
import { CareerObjectiveSection } from './components/CareerObjectiveSection';
import { ConfirmDialog } from './components/ConfirmDialog';
import { CvPreview } from './components/CvPreview';
import {
  CertificatesSection,
  ContactSection,
  EducationSection,
  ExperienceSection,
  ExtracurricularSection,
  LanguagesSection,
  ProjectsSection,
  SkillsSection,
  type ErrorMap,
} from './components/EditorSections';
import { exportCvAsDocx, exportCvAsPdf, exportCvAsTxt } from './exporters/download';
import { PdfGlyphError, generatePdf } from './exporters/pdf';
import { createExampleDraft } from './model/example';
import { normalizeCV } from './model/normalize';
import {
  clearDraftFromStorage,
  createEmptyDraft,
  isDraftPopulated,
  loadSavedDraft,
  saveDraftToStorage,
} from './model/storage';
import type { CVDraft, ValidationError } from './model/types';
import { validateDraft } from './model/validation';

type MobileView = 'edit' | 'preview';
type PendingConfirm = null | { kind: 'clear' } | { kind: 'loadExample' };

export function App() {
  const initialLoad = useMemo(() => loadSavedDraft(), []);
  const [draft, setDraft] = useState<CVDraft>(initialLoad.draft);
  const [hasAttemptedExport, setHasAttemptedExport] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string>(initialLoad.message ?? '');
  const [statusTone, setStatusTone] = useState<'info' | 'success' | 'error'>(
    initialLoad.status === 'malformed' || initialLoad.status === 'unavailable' ? 'error' : 'info',
  );
  const [mobileView, setMobileView] = useState<MobileView>('edit');
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirm>(null);
  const [isExporting, setIsExporting] = useState<null | 'pdf' | 'docx' | 'txt'>(null);
  const [pdfPageCount, setPdfPageCount] = useState<number | null>(null);
  const [pdfPageError, setPdfPageError] = useState<string | null>(null);

  const normalizedCv = useMemo(() => normalizeCV(draft), [draft]);

  const validationErrors: ValidationError[] = useMemo(
    () => (hasAttemptedExport ? validateDraft(draft) : []),
    [draft, hasAttemptedExport],
  );

  const errorMap: ErrorMap = useMemo(() => {
    const map: ErrorMap = {};
    for (const err of validationErrors) {
      if (!map[err.fieldId]) {
        map[err.fieldId] = err.message;
      }
    }
    return map;
  }, [validationErrors]);

  // Compute live PDF page count in browser environments where fetch + font assets are available
  useEffect(() => {
    if (typeof window === 'undefined' || typeof fetch !== 'function') return;
    if (!isDraftPopulated(draft)) {
      setPdfPageCount(null);
      setPdfPageError(null);
      return;
    }

    let cancelled = false;
    const timer = window.setTimeout(() => {
      generatePdf(normalizedCv)
        .then((res) => {
          if (cancelled) return;
          setPdfPageCount(res.pageCount);
          setPdfPageError(null);
        })
        .catch((err: unknown) => {
          if (cancelled) return;
          if (err instanceof PdfGlyphError) {
            setPdfPageCount(null);
            setPdfPageError(err.message);
          } else {
            setPdfPageCount(null);
            setPdfPageError(null);
          }
        });
    }, 300);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [draft, normalizedCv]);

  const focusField = useCallback((fieldId: string) => {
    setMobileView('edit');
    window.requestAnimationFrame(() => {
      const el = document.getElementById(fieldId);
      if (el) {
        if (typeof el.scrollIntoView === 'function') {
          el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
        el.focus();
      }
    });
  }, []);

  const runValidatedExport = async (format: 'pdf' | 'docx' | 'txt') => {
    setHasAttemptedExport(true);
    const errors = validateDraft(draft);
    if (errors.length > 0) {
      setStatusTone('error');
      setStatusMessage(
        `Please fix ${errors.length} validation ${errors.length === 1 ? 'issue' : 'issues'} before exporting. First issue: ${errors[0].message}`,
      );
      focusField(errors[0].fieldId);
      return;
    }

    setIsExporting(format);
    try {
      if (format === 'pdf') {
        const result = await exportCvAsPdf(normalizedCv);
        setPdfPageCount(result.pageCount);
        setPdfPageError(null);
        setStatusTone('success');
        setStatusMessage(
          `Downloaded ${result.filename} (${result.pageCount} ${result.pageCount === 1 ? 'page' : 'pages'}).`,
        );
      } else if (format === 'docx') {
        const result = await exportCvAsDocx(normalizedCv);
        setStatusTone('success');
        setStatusMessage(`Downloaded ${result.filename}.`);
      } else {
        const result = exportCvAsTxt(normalizedCv);
        setStatusTone('success');
        setStatusMessage(`Downloaded ${result.filename}.`);
      }
    } catch (err: unknown) {
      setStatusTone('error');
      const msg =
        err instanceof Error
          ? err.message
          : 'An unexpected error occurred while generating the file.';
      setStatusMessage(msg);
    } finally {
      setIsExporting(null);
    }
  };

  const handleSaveDraft = () => {
    const result = saveDraftToStorage(draft);
    setStatusTone(result.ok ? 'success' : 'error');
    setStatusMessage(result.message);
  };

  const performLoadExample = () => {
    setDraft(createExampleDraft());
    setHasAttemptedExport(false);
    setStatusTone('info');
    setStatusMessage(
      'Loaded example CV (Bakhom Ramzy). Contact details and placeholder dates are clearly labeled demo data—replace them with your own details before applying.',
    );
  };

  const handleRequestLoadExample = () => {
    if (isDraftPopulated(draft)) {
      setPendingConfirm({ kind: 'loadExample' });
      return;
    }
    performLoadExample();
  };

  const performClearDraft = () => {
    setDraft(createEmptyDraft());
    setHasAttemptedExport(false);
    setPdfPageCount(null);
    setPdfPageError(null);
    const result = clearDraftFromStorage();
    setStatusTone(result.ok ? 'info' : 'error');
    setStatusMessage(result.message);
  };

  const handleRequestClearDraft = () => {
    if (isDraftPopulated(draft)) {
      setPendingConfirm({ kind: 'clear' });
      return;
    }
    performClearDraft();
  };

  const updateDraft = (updater: (prev: CVDraft) => CVDraft) => {
    setDraft((prev) => updater(prev));
  };

  return (
    <div className="app-shell">
      <a href="#cv-editor-main" className="skip-link">
        Skip to CV editor
      </a>

      <header className="top-bar">
        <div className="top-bar-brand">
          <h1 className="app-title">ATS CV Builder</h1>
          <p className="app-subtitle">
            100% browser-only CV studio for final-year students — no account, no server, no
            tracking.
          </p>
        </div>

        <div className="top-bar-actions" role="toolbar" aria-label="CV actions">
          <button
            type="button"
            className="btn btn-primary"
            disabled={isExporting !== null}
            onClick={() => void runValidatedExport('pdf')}
          >
            {isExporting === 'pdf' ? 'Exporting PDF…' : 'Export PDF'}
          </button>
          <button
            type="button"
            className="btn btn-primary"
            disabled={isExporting !== null}
            onClick={() => void runValidatedExport('docx')}
          >
            {isExporting === 'docx' ? 'Exporting Word…' : 'Export Word (.docx)'}
          </button>
          <button
            type="button"
            className="btn btn-primary"
            disabled={isExporting !== null}
            onClick={() => void runValidatedExport('txt')}
          >
            {isExporting === 'txt' ? 'Exporting Text…' : 'Export Plain Text'}
          </button>
          <span className="toolbar-divider" aria-hidden="true" />
          <button type="button" className="btn btn-secondary" onClick={handleRequestLoadExample}>
            Load Example
          </button>
          <button type="button" className="btn btn-secondary" onClick={handleSaveDraft}>
            Save Draft
          </button>
          <button type="button" className="btn btn-ghost-danger" onClick={handleRequestClearDraft}>
            Clear Draft
          </button>
        </div>
      </header>

      <div
        className={`status-banner ${statusMessage ? `tone-${statusTone}` : 'is-empty'}`}
        role={statusTone === 'error' ? 'alert' : 'status'}
        aria-live={statusTone === 'error' ? 'assertive' : 'polite'}
      >
        {statusMessage}
      </div>

      {draft.isExample && (
        <div className="example-banner" role="note">
          <strong>Example Draft Loaded:</strong> This is an illustrative sample for Bakhom Ramzy
          with fictional contact information and demo dates. Edit or clear it before creating your
          own CV.
        </div>
      )}

      <div className="mobile-view-switch" role="tablist" aria-label="Editor and preview switch">
        <button
          type="button"
          role="tab"
          aria-selected={mobileView === 'edit'}
          className={`mobile-tab-btn ${mobileView === 'edit' ? 'is-active' : ''}`}
          onClick={() => setMobileView('edit')}
        >
          Edit
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mobileView === 'preview'}
          className={`mobile-tab-btn ${mobileView === 'preview' ? 'is-active' : ''}`}
          onClick={() => setMobileView('preview')}
        >
          Preview
        </button>
      </div>

      <main className="workspace-grid">
        <div
          id="cv-editor-main"
          className={`editor-pane ${mobileView === 'preview' ? 'mobile-hidden' : ''}`}
        >
          <p className="required-legend">
            Fields marked with <span className="required-star">*</span> are required for export.
            Drafts are only stored locally when you click <strong>Save Draft</strong>.
          </p>

          {hasAttemptedExport && validationErrors.length > 0 && (
            <div className="validation-summary" role="alert" aria-labelledby="validation-summary-h">
              <h2 id="validation-summary-h">
                Fix {validationErrors.length} required{' '}
                {validationErrors.length === 1 ? 'item' : 'items'} before exporting:
              </h2>
              <ul>
                {validationErrors.map((err, idx) => (
                  <li key={`${err.fieldId}-${idx}`}>
                    <button
                      type="button"
                      className="error-jump-link"
                      onClick={() => focusField(err.fieldId)}
                    >
                      {err.message}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <ContactSection
            contact={draft.contact}
            errors={errorMap}
            onChange={(contact) => updateDraft((prev) => ({ ...prev, contact }))}
          />

          <CareerObjectiveSection
            draft={draft}
            errorMessage={errorMap['objective-text']}
            onChange={(objective) => updateDraft((prev) => ({ ...prev, objective }))}
          />

          <EducationSection
            entries={draft.education}
            errors={errorMap}
            onChange={(education) => updateDraft((prev) => ({ ...prev, education }))}
          />

          <ExperienceSection
            noExperienceYet={draft.noExperienceYet}
            entries={draft.experience}
            errors={errorMap}
            onToggleNone={(noExperienceYet) =>
              updateDraft((prev) => ({ ...prev, noExperienceYet }))
            }
            onChange={(experience) => updateDraft((prev) => ({ ...prev, experience }))}
          />

          <ProjectsSection
            entries={draft.projects}
            errors={errorMap}
            onChange={(projects) => updateDraft((prev) => ({ ...prev, projects }))}
          />

          <CertificatesSection
            noCertificatesYet={draft.noCertificatesYet}
            entries={draft.certificates}
            errors={errorMap}
            onToggleNone={(noCertificatesYet) =>
              updateDraft((prev) => ({ ...prev, noCertificatesYet }))
            }
            onChange={(certificates) => updateDraft((prev) => ({ ...prev, certificates }))}
          />

          <SkillsSection
            skills={draft.skills}
            errors={errorMap}
            onChange={(skills) => updateDraft((prev) => ({ ...prev, skills }))}
          />

          <LanguagesSection
            entries={draft.languages}
            errors={errorMap}
            onChange={(languages) => updateDraft((prev) => ({ ...prev, languages }))}
          />

          <ExtracurricularSection
            entries={draft.extracurriculars}
            errors={errorMap}
            onChange={(extracurriculars) =>
              updateDraft((prev) => ({ ...prev, extracurriculars }))
            }
          />
        </div>

        <aside
          className={`preview-pane ${mobileView === 'edit' ? 'mobile-hidden' : ''}`}
          aria-label="Live CV preview"
        >
          <CvPreview
            cv={normalizedCv}
            pdfPageCount={pdfPageCount}
            pdfPageError={pdfPageError}
            isExample={draft.isExample}
          />
        </aside>
      </main>

      <ConfirmDialog
        open={pendingConfirm !== null}
        title={pendingConfirm?.kind === 'clear' ? 'Clear current draft?' : 'Replace current draft with example?'}
        message={
          pendingConfirm?.kind === 'clear'
            ? 'This will clear all fields in the editor and remove any saved draft from this browser.'
            : 'Loading the example CV will replace your current draft in the editor.'
        }
        confirmLabel={pendingConfirm?.kind === 'clear' ? 'Clear Draft' : 'Load Example'}
        onCancel={() => setPendingConfirm(null)}
        onConfirm={() => {
          const action = pendingConfirm;
          setPendingConfirm(null);
          if (action?.kind === 'clear') {
            performClearDraft();
          } else if (action?.kind === 'loadExample') {
            performLoadExample();
          }
        }}
      />
    </div>
  );
}

export default App;
