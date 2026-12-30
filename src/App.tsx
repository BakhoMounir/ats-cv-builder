import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import ieeeSutechLogoUrl from './assets/ieee-sutech-logo.png';
import sutechLogoUrl from './assets/sutech-logo.png';
import { CareerObjectiveSection } from './components/CareerObjectiveSection';
import { ConfirmDialog } from './components/ConfirmDialog';
import { CvPreview } from './components/CvPreview';
import { FeedbackModal } from './components/FeedbackModal';
import { ImportCvModal } from './components/ImportCvModal';
import { JobTailoringPanel } from './components/JobTailoringPanel';
import { ReviewBeforeExportPanel } from './components/ReviewBeforeExportPanel';
import {
  CertificatesSection,
  ContactSection,
  CustomSectionEditor,
  EducationSection,
  ExperienceSection,
  ExtracurricularSection,
  LanguagesSection,
  ProjectsSection,
  PublicationsSection,
  SkillsSection,
  type ErrorMap,
} from './components/EditorSections';
import {
  exportCvAsDocx,
  exportCvAsMarkdown,
  exportCvAsPdf,
  exportCvAsTxt,
} from './exporters/download';
import { MAX_CV_PAGES, PdfGlyphError, generatePdf, type PdfLayoutItem } from './exporters/pdf';
import {
  EXAMPLE_PRESETS,
  createExampleDraft,
  type ExamplePresetId,
} from './model/example';
import { normalizeCV, resolveSectionOrder } from './model/normalize';
import {
  buildShortenSuggestions,
  estimateOverflowLines,
  type ShortenSuggestion,
} from './model/shortenAdvice';
import {
  clearDraftFromStorage,
  createEmptyCustomSection,
  createEmptyDraft,
  isDraftPopulated,
  loadSavedDraft,
  saveDraftToStorage,
} from './model/storage';
import type { CVDraft, ValidationError } from './model/types';
import { validateDraft } from './model/validation';
import {
  hasSubmittedFeedbackLocally,
  subscribeToStudentsHelped,
} from './services/feedbackService';

type MobileView = 'edit' | 'preview';
type ThemeMode = 'light' | 'dark';
type PendingConfirm = null | { kind: 'clear' } | { kind: 'loadExample'; presetId: ExamplePresetId };

const THEME_STORAGE_KEY = 'ats-cv-builder:theme:v1';
const SHOW_STUDENTS_HELPED_BADGE = false;
const EXAMPLE_STUDENT_NAMES = new Set(
  EXAMPLE_PRESETS.map((p) => p.studentName.trim().toLowerCase()),
);

function getInitialTheme(): ThemeMode {
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'dark' || saved === 'light') return saved;
  } catch {
    // ignore unavailable storage
  }
  return 'dark';
}

export function App() {
  const initialLoad = useMemo(() => loadSavedDraft(), []);
  const [draft, setDraft] = useState<CVDraft>(initialLoad.draft);
  const [theme, setTheme] = useState<ThemeMode>(getInitialTheme);
  const [hasAttemptedExport, setHasAttemptedExport] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string>(initialLoad.message ?? '');
  const [statusTone, setStatusTone] = useState<'info' | 'success' | 'error'>(
    initialLoad.status === 'malformed' || initialLoad.status === 'unavailable' ? 'error' : 'info',
  );
  const [mobileView, setMobileView] = useState<MobileView>('edit');
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirm>(null);
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [feedbackModalOpen, setFeedbackModalOpen] = useState(false);
  const [isCvUnlocked, setIsCvUnlocked] = useState<boolean>(() => hasSubmittedFeedbackLocally());
  const [studentsHelped, setStudentsHelped] = useState<number>(0);
  const [openMenu, setOpenMenu] = useState<null | 'export' | 'example'>(null);
  const [isExporting, setIsExporting] = useState<null | 'pdf' | 'docx' | 'ats-docx' | 'txt' | 'md'>(null);
  const [isCheckingPageCount, setIsCheckingPageCount] = useState(false);
  const [pdfPageCount, setPdfPageCount] = useState<number | null>(null);
  const [pdfLayoutItems, setPdfLayoutItems] = useState<PdfLayoutItem[]>([]);
  const [pdfPageError, setPdfPageError] = useState<string | null>(null);
  const [shortenSuggestions, setShortenSuggestions] = useState<ShortenSuggestion[]>([]);
  const [overflowLines, setOverflowLines] = useState<number>(0);
  const [pageLimitBlocked, setPageLimitBlocked] = useState(false);
  const toolbarRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!openMenu) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (toolbarRef.current && !toolbarRef.current.contains(event.target as Node)) {
        setOpenMenu(null);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpenMenu(null);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [openMenu]);

  useEffect(() => {
    if (!SHOW_STUDENTS_HELPED_BADGE) return;
    const unsubscribe = subscribeToStudentsHelped((count) => {
      setStudentsHelped(count);
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // ignore unavailable storage
    }
  }, [theme]);

  const normalizedCv = useMemo(() => normalizeCV(draft), [draft]);

  const cvMode = draft.cvMode ?? 'cads';
  const targetPageLimit: 1 | 2 = draft.targetPageLimit === 2 ? 2 : 1;

  const evidenceOptions = useMemo(
    () => [
      ...draft.experience
        .filter((e) => e.role.trim())
        .map((e) => ({
          id: e.id,
          label: `Experience: ${e.role.trim()}${e.organization.trim() ? ` (${e.organization.trim()})` : ''}`,
        })),
      ...draft.projects
        .filter((p) => p.title.trim())
        .map((p) => ({
          id: p.id,
          label: `Project: ${p.title.trim()}`,
        })),
      ...draft.education
        .filter((e) => e.academicActivities.trim())
        .map((e) => ({
          id: e.id,
          label: `Student activities: ${e.academicActivities.trim().slice(0, 48)}`,
        })),
    ],
    [draft.experience, draft.projects, draft.education],
  );

  const hasCustomOnlyContent = (draft.customSections?.length ?? 0) > 0;

  const editorSectionOrder = useMemo(
    () =>
      cvMode === 'cads'
        ? ['objective', 'education', 'experience', 'projects', 'publications', 'certificates', 'skills']
        : resolveSectionOrder(
            draft.sectionOrder,
            (draft.customSections ?? []).map((s) => s.id),
          ),
    [cvMode, draft.sectionOrder, draft.customSections],
  );

  const handleAddCustomSection = () => {
    const newSection = createEmptyCustomSection();
    updateDraft((prev) => {
      const nextCustom = [...(prev.customSections ?? []), newSection];
      const nextOrder = [
        ...resolveSectionOrder(
          prev.sectionOrder,
          (prev.customSections ?? []).map((s) => s.id),
        ),
        newSection.id,
      ];
      return {
        ...prev,
        customSections: nextCustom,
        sectionOrder: nextOrder,
      };
    });
    window.requestAnimationFrame(() => {
      focusField(`custom-${newSection.id}-title`);
    });
  };

  const handleMoveSection = (sectionId: string, delta: -1 | 1) => {
    updateDraft((prev) => {
      const order = resolveSectionOrder(
        prev.sectionOrder,
        (prev.customSections ?? []).map((s) => s.id),
      );
      const idx = order.indexOf(sectionId);
      const targetIdx = idx + delta;
      if (idx < 0 || targetIdx < 0 || targetIdx >= order.length) return prev;
      const nextOrder = [...order];
      [nextOrder[idx], nextOrder[targetIdx]] = [nextOrder[targetIdx], nextOrder[idx]];
      return {
        ...prev,
        sectionOrder: nextOrder,
      };
    });
  };

  const handleRemoveCustomSection = (sectionId: string) => {
    updateDraft((prev) => ({
      ...prev,
      customSections: (prev.customSections ?? []).filter((s) => s.id !== sectionId),
      sectionOrder: resolveSectionOrder(
        prev.sectionOrder,
        (prev.customSections ?? []).map((s) => s.id),
      ).filter((id) => id !== sectionId),
    }));
  };

  const allValidationErrors: ValidationError[] = useMemo(() => validateDraft(draft), [draft]);
  const isDraftValid = allValidationErrors.length === 0;
  const isOverPageLimit = pdfPageCount !== null && pdfPageCount > MAX_CV_PAGES;
  const isCvReadyForFeedback = !draft.isExample && isDraftValid && !isOverPageLimit;

  const validationErrors: ValidationError[] = useMemo(
    () => (hasAttemptedExport ? allValidationErrors : []),
    [allValidationErrors, hasAttemptedExport],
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

  // Compute live PDF page count and shorten suggestions after edits settle without stealing focus
  useEffect(() => {
    if (typeof window === 'undefined' || typeof fetch !== 'function') return;
    if (!isDraftPopulated(draft)) {
      setIsCheckingPageCount(false);
      setPdfPageCount(null);
      setPdfLayoutItems([]);
      setPdfPageError(null);
      setShortenSuggestions([]);
      setPageLimitBlocked(false);
      return;
    }

    let cancelled = false;
    setIsCheckingPageCount(true);
    const timer = window.setTimeout(() => {
      generatePdf(normalizedCv)
        .then((res) => {
          if (cancelled) return;
          setPdfPageCount(res.pageCount);
          setPdfLayoutItems(res.layoutItems);
          setPdfPageError(null);
          if (res.pageCount > targetPageLimit) {
            setShortenSuggestions(
              buildShortenSuggestions(
                draft,
                normalizedCv,
                res.layoutItems,
                res.pageCount,
                res.pageCount > MAX_CV_PAGES ? MAX_CV_PAGES : targetPageLimit,
              ),
            );
            setOverflowLines(
              estimateOverflowLines(
                res.layoutItems,
                res.pageCount > MAX_CV_PAGES ? MAX_CV_PAGES : targetPageLimit,
              ),
            );
          } else {
            setShortenSuggestions([]);
            setOverflowLines(0);
            setPageLimitBlocked(false);
          }
        })
        .catch((err: unknown) => {
          if (cancelled) return;
          setPdfPageCount(null);
          setPdfLayoutItems([]);
          setShortenSuggestions([]);
          if (err instanceof PdfGlyphError) {
            setPdfPageError(err.message);
          } else {
            setPdfPageError(null);
          }
        })
        .finally(() => {
          if (!cancelled) setIsCheckingPageCount(false);
        });
    }, 300);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [draft, normalizedCv, targetPageLimit]);

  const focusShortenPanel = useCallback(() => {
    setMobileView('preview');
    window.requestAnimationFrame(() => {
      const heading = document.getElementById('what-to-shorten-heading');
      if (heading) {
        if (typeof heading.scrollIntoView === 'function') {
          heading.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
        heading.focus();
      }
    });
  }, []);

  const focusField = useCallback((fieldId: string) => {
    setMobileView('edit');
    window.requestAnimationFrame(() => {
      const el = document.getElementById(fieldId);
      if (el) {
        if (typeof el.scrollIntoView === 'function') {
          el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
        el.focus();
        el.classList.remove('field-flash-highlight');
        void el.offsetWidth;
        el.classList.add('field-flash-highlight');
        window.setTimeout(() => {
          el.classList.remove('field-flash-highlight');
        }, 1200);
      }
    });
  }, []);

  const requestFeedbackModal = useCallback(() => {
    setOpenMenu(null);
    if (draft.isExample) {
      setStatusTone('info');
      setStatusMessage(
        'Enter your own CV details first—replace the example name and email with your real details before submitting feedback.',
      );
      focusField('contact-fullName');
      return;
    }

    const errors = validateDraft(draft);
    if (errors.length > 0) {
      setHasAttemptedExport(true);
      setStatusTone('error');
      setStatusMessage(
        `Complete your CV first (${errors.length} required ${errors.length === 1 ? 'item' : 'items'} left) before giving feedback. Next: ${errors[0].message}`,
      );
      focusField(errors[0].fieldId);
      return;
    }

    if (pdfPageCount !== null && pdfPageCount > MAX_CV_PAGES) {
      setPageLimitBlocked(true);
      setStatusTone('error');
      setStatusMessage(
        `Your CV is ${pdfPageCount} pages. Shorten it to 2 pages or fewer before submitting feedback and exporting.`,
      );
      focusShortenPanel();
      return;
    }

    setFeedbackModalOpen(true);
  }, [draft, focusField, focusShortenPanel, pdfPageCount]);

  const runValidatedExport = async (format: 'pdf' | 'docx' | 'ats-docx' | 'txt' | 'md') => {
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
    setIsCheckingPageCount(true);
    setStatusTone('info');
    setStatusMessage('Checking page count…');

    try {
      // Always re-measure the current draft with the actual A4 PDF renderer before exporting
      const pdfCheck = await generatePdf(normalizedCv);
      setPdfPageCount(pdfCheck.pageCount);
      setPdfLayoutItems(pdfCheck.layoutItems);
      setPdfPageError(null);

      if (pdfCheck.pageCount > MAX_CV_PAGES) {
        const suggestions = buildShortenSuggestions(
          draft,
          normalizedCv,
          pdfCheck.layoutItems,
          pdfCheck.pageCount,
        );
        setShortenSuggestions(suggestions);
        setPageLimitBlocked(true);
        setStatusTone('error');
        setStatusMessage(
          `Your CV is ${pdfCheck.pageCount} pages. Shorten it to 2 pages or fewer to export. (Word pagination can vary by viewer; plain text uses the A4 PDF page count as its reference.)`,
        );
        return;
      }

      setShortenSuggestions([]);
      setPageLimitBlocked(false);

      if (format === 'pdf') {
        const result = await exportCvAsPdf(normalizedCv, pdfCheck);
        setStatusTone('success');
        setStatusMessage(
          `Downloaded ${result.filename} (${result.pageCount} ${result.pageCount === 1 ? 'page' : 'pages'}).`,
        );
      } else if (format === 'docx' || format === 'ats-docx') {
        const result = await exportCvAsDocx(normalizedCv, {
          atsPlainDocx: format === 'ats-docx',
        });
        setStatusTone('success');
        setStatusMessage(
          `Downloaded ${result.filename} (A4 PDF reference: ${pdfCheck.pageCount} ${pdfCheck.pageCount === 1 ? 'page' : 'pages'}).`,
        );
      } else if (format === 'txt') {
        const result = exportCvAsTxt(normalizedCv);
        setStatusTone('success');
        setStatusMessage(
          `Downloaded ${result.filename} (A4 PDF reference: ${pdfCheck.pageCount} ${pdfCheck.pageCount === 1 ? 'page' : 'pages'}).`,
        );
      } else {
        const result = exportCvAsMarkdown(normalizedCv);
        setStatusTone('success');
        setStatusMessage(
          `Downloaded ${result.filename} (A4 PDF reference: ${pdfCheck.pageCount} ${pdfCheck.pageCount === 1 ? 'page' : 'pages'}).`,
        );
      }
    } catch (err: unknown) {
      setStatusTone('error');
      const msg =
        err instanceof Error
          ? err.message
          : 'The PDF renderer failed while checking page count. Your draft is intact.';
      setPdfPageError(msg);
      setStatusMessage(msg);
    } finally {
      setIsCheckingPageCount(false);
      setIsExporting(null);
    }
  };

  const handleSaveDraft = () => {
    const result = saveDraftToStorage(draft);
    setStatusTone(result.ok ? 'success' : 'error');
    setStatusMessage(result.message);
  };

  const performLoadExample = (presetId: ExamplePresetId) => {
    const preset = EXAMPLE_PRESETS.find((p) => p.id === presetId) ?? EXAMPLE_PRESETS[0];
    setDraft(createExampleDraft(preset.id));
    setHasAttemptedExport(false);
    setStatusTone('info');
    setStatusMessage(
      `Loaded example CV (${preset.studentName} — ${preset.targetRole}). Contact details and placeholder dates are demo data—replace them with your own details before applying.`,
    );
  };

  const handleRequestLoadExample = (presetId: ExamplePresetId) => {
    setOpenMenu(null);
    if (isDraftPopulated(draft)) {
      setPendingConfirm({ kind: 'loadExample', presetId });
      return;
    }
    performLoadExample(presetId);
  };

  const performClearDraft = () => {
    setDraft(createEmptyDraft());
    setHasAttemptedExport(false);
    setPdfPageCount(null);
    setPdfLayoutItems([]);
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

  const toggleTheme = () => {
    setTheme((prev) => (prev === 'light' ? 'dark' : 'light'));
  };

  const updateDraft = (updater: (prev: CVDraft) => CVDraft) => {
    setDraft((prev) => {
      const next = updater(prev);
      if (next.isExample) {
        const name = next.contact.fullName.trim().toLowerCase();
        const email = next.contact.email.trim().toLowerCase();
        const hasRealName = name.length > 0 && !EXAMPLE_STUDENT_NAMES.has(name);
        const hasRealEmail = email.length > 0 && !email.endsWith('@example.com');
        if (hasRealName && hasRealEmail) {
          return { ...next, isExample: false };
        }
      }
      return next;
    });
  };

  return (
    <div className="app-shell">
      <a href="#cv-editor-main" className="skip-link">
        Skip to CV editor
      </a>

      <div className="sutech-accent-bar" aria-hidden="true" />

      <header className="top-bar">
        <div className="top-bar-brand">
          <div className="brand-logos">
            <div className="brand-logo-wrap">
              <img
                src={sutechLogoUrl}
                alt="Elsewedy University of Technology — Polytechnic of Egypt"
                className="brand-logo"
              />
            </div>
            <img
              src={ieeeSutechLogoUrl}
              alt="IEEE Elsewedy University Student Branch"
              className="brand-logo-badge"
            />
          </div>
          <div className="brand-copy">
            <div className="title-counter-row">
              <h1 className="app-title">ATS CV Builder</h1>
              <span className="made-by-badge">Made by IEEE SUTECH</span>
              {SHOW_STUDENTS_HELPED_BADGE && (
                <span className="students-helped-badge" aria-live="polite">
                  This CV builder helped {studentsHelped}{' '}
                  {studentsHelped === 1 ? 'student' : 'students'}
                </span>
              )}
            </div>
            <p className="app-subtitle">
              100% browser-only CV studio — works with{' '}
              <a
                href="https://github.com/BakhoMounir/ats-cv-builder/tree/main/skills/review-student-cv"
                target="_blank"
                rel="noopener noreferrer"
                className="skill-credit-link"
              >
                Student CV Reviewer (<code>review-student-cv</code>)
              </a>{' '}
              Markdown output (<code>cv-revised.md</code>).
            </p>
          </div>
        </div>

        <div className="top-bar-actions" role="toolbar" aria-label="CV actions" ref={toolbarRef}>
          <button
            type="button"
            className="btn btn-teal"
            onClick={() => {
              setOpenMenu(null);
              setImportModalOpen(true);
            }}
          >
            Import existing CV
          </button>

          <div className="dropdown-wrap">
            <button
              type="button"
              className="btn btn-primary"
              aria-haspopup="menu"
              aria-expanded={openMenu === 'export'}
              disabled={isExporting !== null}
              onClick={() => setOpenMenu((prev) => (prev === 'export' ? null : 'export'))}
            >
              {isExporting ? `Exporting ${isExporting.toUpperCase()}…` : 'Export CV ▾'}
            </button>
            {openMenu === 'export' && (
              <div className="dropdown-menu" role="menu" aria-label="Export formats">
                <button
                  type="button"
                  role="menuitem"
                  className="dropdown-item"
                  onClick={() => {
                    setOpenMenu(null);
                    void runValidatedExport('pdf');
                  }}
                >
                  Export PDF (.pdf)
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className="dropdown-item"
                  onClick={() => {
                    setOpenMenu(null);
                    void runValidatedExport('docx');
                  }}
                >
                  Export Word (.docx)
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className="dropdown-item"
                  onClick={() => {
                    setOpenMenu(null);
                    void runValidatedExport('ats-docx');
                  }}
                >
                  Export ATS Word (.docx)
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className="dropdown-item"
                  onClick={() => {
                    setOpenMenu(null);
                    void runValidatedExport('txt');
                  }}
                >
                  Export Plain Text (.txt)
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className="dropdown-item"
                  onClick={() => {
                    setOpenMenu(null);
                    void runValidatedExport('md');
                  }}
                >
                  Export Markdown (.md)
                </button>
              </div>
            )}
          </div>

          <div className="dropdown-wrap">
            <button
              type="button"
              className="btn btn-secondary"
              aria-haspopup="menu"
              aria-expanded={openMenu === 'example'}
              onClick={() => setOpenMenu((prev) => (prev === 'example' ? null : 'example'))}
            >
              Load Example ▾
            </button>
            {openMenu === 'example' && (
              <div className="dropdown-menu" role="menu" aria-label="Example student CVs">
                {EXAMPLE_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    role="menuitem"
                    className="dropdown-item"
                    onClick={() => handleRequestLoadExample(preset.id)}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          <span className="toolbar-divider" aria-hidden="true" />
          <button type="button" className="btn btn-secondary" onClick={handleSaveDraft}>
            Save Draft
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={requestFeedbackModal}
          >
            Give Feedback
          </button>
          <button type="button" className="btn btn-ghost-danger" onClick={handleRequestClearDraft}>
            Clear Draft
          </button>
          <button
            type="button"
            className="btn btn-theme-toggle"
            aria-pressed={theme === 'dark'}
            onClick={toggleTheme}
          >
            {theme === 'dark' ? '☀ Light Mode' : '☾ Dark Mode'}
          </button>
        </div>
      </header>

      <div
        className={`status-banner ${statusMessage ? `tone-${statusTone}` : 'is-empty'}`}
        role={statusTone === 'error' ? 'alert' : 'status'}
        aria-live={statusTone === 'error' ? 'assertive' : 'polite'}
      >
        <span>{statusMessage}</span>
        {(pageLimitBlocked || (pdfPageCount !== null && pdfPageCount > MAX_CV_PAGES)) && (
          <button
            type="button"
            className="btn btn-small btn-secondary status-inline-action"
            onClick={focusShortenPanel}
          >
            Review what to shorten
          </button>
        )}
      </div>

      {draft.isExample && (
        <div className="example-banner" role="note">
          <strong>Example Draft Loaded:</strong> This is a generic sample CV with fictional contact
          information and demo dates. Edit or clear it before creating your own CV.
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
          <div className="cads-mode-bar" role="region" aria-label="CV mode and document typography">
            <div className="mode-switch" role="group" aria-label="CV mode selector">
              <button
                type="button"
                className={`btn btn-small ${cvMode === 'cads' ? 'btn-primary' : 'btn-secondary'}`}
                aria-pressed={cvMode === 'cads'}
                onClick={() => updateDraft((prev) => ({ ...prev, cvMode: 'cads' }))}
              >
                CADS Student Mode (Default)
              </button>
              <button
                type="button"
                className={`btn btn-small ${cvMode === 'custom' ? 'btn-primary' : 'btn-secondary'}`}
                aria-pressed={cvMode === 'custom'}
                onClick={() => updateDraft((prev) => ({ ...prev, cvMode: 'custom' }))}
              >
                Custom Mode
              </button>
            </div>

            <div className="typography-controls">
              <label htmlFor="cv-font-family" className="sr-only">
                Document font
              </label>
              <select
                id="cv-font-family"
                value={draft.typography?.fontFamily ?? 'Arial'}
                onChange={(e) =>
                  updateDraft((prev) => ({
                    ...prev,
                    typography: {
                      bodyFontSizePt: prev.typography?.bodyFontSizePt ?? 11,
                      fontFamily: e.target.value as 'Arial' | 'Calibri',
                    },
                  }))
                }
              >
                <option value="Arial">Font: Arial</option>
                <option value="Calibri">Font: Calibri</option>
              </select>

              <label htmlFor="cv-font-size" className="sr-only">
                Body font size
              </label>
              <select
                id="cv-font-size"
                value={String(
                  cvMode === 'cads' && (draft.typography?.bodyFontSizePt ?? 11) < 10.5
                    ? 10.5
                    : (draft.typography?.bodyFontSizePt ?? 11),
                )}
                onChange={(e) =>
                  updateDraft((prev) => ({
                    ...prev,
                    typography: {
                      fontFamily: prev.typography?.fontFamily ?? 'Arial',
                      bodyFontSizePt: Number(e.target.value) as 10 | 10.5 | 11 | 11.5 | 12,
                    },
                  }))
                }
              >
                {cvMode === 'custom' && <option value="10">Body: 10 pt (Compact)</option>}
                <option value="10.5">Body: 10.5 pt</option>
                <option value="11">Body: 11 pt (CADS default)</option>
                <option value="11.5">Body: 11.5 pt</option>
                <option value="12">Body: 12 pt</option>
              </select>

              <label htmlFor="cv-target-pages" className="sr-only">
                Target page length
              </label>
              <select
                id="cv-target-pages"
                value={String(targetPageLimit)}
                onChange={(e) =>
                  updateDraft((prev) => ({
                    ...prev,
                    targetPageLimit: Number(e.target.value) === 2 ? 2 : 1,
                  }))
                }
              >
                <option value="1">Target: 1 Page (Recommended)</option>
                <option value="2">Target: 2 Pages (Max)</option>
              </select>
            </div>
          </div>

          <p className="required-legend">
            {cvMode === 'cads'
              ? 'CADS Student Mode follows the SUTech CADS Student Toolkit structure (Profile, Education, Experience, Projects, Certificates and awards, Skills) — not officially endorsed or certified by CADS.'
              : 'Custom Mode enables custom sections, custom section ordering, and standalone Languages / Extracurricular sections.'}{' '}
            Fields marked with <span className="required-star">*</span> are required for export.
          </p>

          {cvMode === 'cads' && hasCustomOnlyContent && (
            <div className="mode-preserve-banner" role="note">
              <strong>Custom-mode entries preserved:</strong> Your{' '}
              {[
                draft.extracurriculars.length > 0 ? 'Extracurricular Activities' : '',
                (draft.customSections?.length ?? 0) > 0 ? 'Custom Sections' : '',
              ]
                .filter(Boolean)
                .join(' and ')}{' '}
              are safely kept in your draft. In CADS mode, include student activity roles under{' '}
              <strong>Experience</strong> or <strong>Education → Student activities</strong>, or
              switch back to <strong>Custom Mode</strong> anytime without data loss.
            </div>
          )}

          <JobTailoringPanel
            jobDescription={draft.jobDescription ?? ''}
            cv={normalizedCv}
            onChange={(jobDescription) => updateDraft((prev) => ({ ...prev, jobDescription }))}
          />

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

          {editorSectionOrder.map((sectionKey, posIdx) => {
            if (sectionKey === 'objective') {
              return (
                <CareerObjectiveSection
                  key="objective"
                  draft={draft}
                  errorMessage={errorMap['objective-text']}
                  onChange={(objective) => updateDraft((prev) => ({ ...prev, objective }))}
                />
              );
            }
            if (sectionKey === 'education') {
              return (
                <EducationSection
                  key="education"
                  entries={draft.education}
                  errors={errorMap}
                  onChange={(education) => updateDraft((prev) => ({ ...prev, education }))}
                />
              );
            }
            if (sectionKey === 'experience') {
              return (
                <ExperienceSection
                  key="experience"
                  cvMode={cvMode}
                  noExperienceYet={draft.noExperienceYet}
                  entries={draft.experience}
                  errors={errorMap}
                  onToggleNone={(noExperienceYet) =>
                    updateDraft((prev) => ({ ...prev, noExperienceYet }))
                  }
                  onChange={(experience) => updateDraft((prev) => ({ ...prev, experience }))}
                />
              );
            }
            if (sectionKey === 'projects') {
              return (
                <ProjectsSection
                  key="projects"
                  noProjectsYet={Boolean(draft.noProjectsYet)}
                  entries={draft.projects}
                  errors={errorMap}
                  onToggleNone={(noProjectsYet) =>
                    updateDraft((prev) => ({ ...prev, noProjectsYet }))
                  }
                  onChange={(projects) => updateDraft((prev) => ({ ...prev, projects }))}
                />
              );
            }
            if (sectionKey === 'publications') {
              return (
                <PublicationsSection
                  key="publications"
                  entries={draft.publications ?? []}
                  sectionLinks={draft.publicationLinks ?? []}
                  errors={errorMap}
                  onChange={(publications) => updateDraft((prev) => ({ ...prev, publications }))}
                  onChangeSectionLinks={(publicationLinks) =>
                    updateDraft((prev) => ({ ...prev, publicationLinks }))
                  }
                />
              );
            }
            if (sectionKey === 'certificates') {
              return (
                <CertificatesSection
                  key="certificates"
                  noCertificatesYet={draft.noCertificatesYet}
                  entries={draft.certificates}
                  errors={errorMap}
                  onToggleNone={(noCertificatesYet) =>
                    updateDraft((prev) => ({ ...prev, noCertificatesYet }))
                  }
                  onChange={(certificates) => updateDraft((prev) => ({ ...prev, certificates }))}
                />
              );
            }
            if (sectionKey === 'skills') {
              return (
                <SkillsSection
                  key="skills"
                  cvMode={cvMode}
                  skills={draft.skills}
                  languages={draft.languages}
                  onChangeLanguages={(languages) => updateDraft((prev) => ({ ...prev, languages }))}
                  evidenceOptions={evidenceOptions}
                  errors={errorMap}
                  onChange={(skills) => updateDraft((prev) => ({ ...prev, skills }))}
                />
              );
            }
            if (sectionKey === 'extracurriculars') {
              return (
                <ExtracurricularSection
                  key="extracurriculars"
                  entries={draft.extracurriculars}
                  errors={errorMap}
                  onChange={(extracurriculars) =>
                    updateDraft((prev) => ({ ...prev, extracurriculars }))
                  }
                />
              );
            }
            if (sectionKey === 'languages') {
              return (
                <LanguagesSection
                  key="languages"
                  entries={draft.languages}
                  errors={errorMap}
                  onChange={(languages) => updateDraft((prev) => ({ ...prev, languages }))}
                />
              );
            }
            const custom = (draft.customSections ?? []).find((s) => s.id === sectionKey);
            if (!custom) return null;
            return (
              <CustomSectionEditor
                key={custom.id}
                section={custom}
                positionIndex={posIdx}
                totalSections={editorSectionOrder.length}
                errors={errorMap}
                onChange={(updated) =>
                  updateDraft((prev) => ({
                    ...prev,
                    customSections: (prev.customSections ?? []).map((s) =>
                      s.id === custom.id ? updated : s,
                    ),
                  }))
                }
                onMoveUp={() => handleMoveSection(custom.id, -1)}
                onMoveDown={() => handleMoveSection(custom.id, 1)}
                onRemove={() => handleRemoveCustomSection(custom.id)}
              />
            );
          })}

          {cvMode === 'custom' && (
            <section className="editor-section add-custom-section-box">
              <div className="section-header-row">
                <h2>Add a Custom Section</h2>
                <span className="section-optional-tag">Optional</span>
              </div>
              <p className="field-hint">
                Need a section such as <strong>Publications</strong>, <strong>Research</strong>,{' '}
                <strong>Open Source</strong>, or <strong>Volunteering</strong>? Add it below and use
                the <strong>↑</strong> / <strong>↓</strong> arrows to move it to your preferred
                location in the CV.
              </p>
              <button
                type="button"
                className="btn btn-teal"
                onClick={handleAddCustomSection}
              >
                + Add New Section
              </button>
            </section>
          )}

          <ReviewBeforeExportPanel
            draft={draft}
            cv={normalizedCv}
            pdfPageCount={pdfPageCount}
            onJumpToField={focusField}
            onChangeFilenameStem={(customFilenameStem) =>
              updateDraft((prev) => ({ ...prev, customFilenameStem }))
            }
            onChangeFilenamePreset={(filenamePreset) =>
              updateDraft((prev) => ({ ...prev, filenamePreset }))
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
            targetPageLimit={targetPageLimit}
            overflowLines={overflowLines}
            layoutItems={pdfLayoutItems}
            isCheckingPageCount={isCheckingPageCount}
            pdfPageError={pdfPageError}
            shortenSuggestions={shortenSuggestions}
            isDraftValid={isDraftValid}
            remainingRequiredCount={allValidationErrors.length}
            isCvReadyForFeedback={isCvReadyForFeedback}
            isExample={draft.isExample}
            isCvUnlocked={isCvUnlocked}
            onRequestFeedback={requestFeedbackModal}
            onJumpToField={focusField}
          />
        </aside>
      </main>

      <FeedbackModal
        open={feedbackModalOpen}
        isUnlockGate={!isCvUnlocked}
        onClose={() => setFeedbackModalOpen(false)}
        onSubmitted={(message) => {
          setIsCvUnlocked(true);
          setFeedbackModalOpen(false);
          setStatusTone('success');
          setStatusMessage(message);
          setStudentsHelped((prev) => prev + 1);
        }}
      />

      <ImportCvModal
        open={importModalOpen}
        existingDraft={draft}
        onClose={() => setImportModalOpen(false)}
        onApply={(nextDraft, summary) => {
          setDraft(nextDraft);
          setHasAttemptedExport(false);
          setImportModalOpen(false);
          setStatusTone('success');
          setStatusMessage(summary);
        }}
      />

      <ConfirmDialog
        open={pendingConfirm !== null}
        title={
          pendingConfirm?.kind === 'clear'
            ? 'Clear current draft?'
            : 'Replace current draft with example?'
        }
        message={
          pendingConfirm?.kind === 'clear'
            ? 'This will clear all fields in the editor and remove any saved draft from this browser.'
            : 'Loading the selected example CV will replace your current draft in the editor.'
        }
        confirmLabel={pendingConfirm?.kind === 'clear' ? 'Clear Draft' : 'Load Example'}
        onCancel={() => setPendingConfirm(null)}
        onConfirm={() => {
          const action = pendingConfirm;
          setPendingConfirm(null);
          if (action?.kind === 'clear') {
            performClearDraft();
          } else if (action?.kind === 'loadExample') {
            performLoadExample(action.presetId);
          }
        }}
      />
    </div>
  );
}

export default App;
