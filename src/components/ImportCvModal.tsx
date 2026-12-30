import { useEffect, useMemo, useRef, useState } from 'react';
import { extractFromFile, extractFromPlainText } from '../importer/extractors';
import {
  applyImportedDraft,
  collectAllProposedEntryIds,
  findDuplicateEntryIds,
} from '../importer/merge';
import { parseExtractedDocument } from '../importer/parser';
import {
  ImportExtractionError,
  MAX_IMPORT_FILE_LABEL,
  type ImportErrorCode,
  type ImportMergeMode,
  type ParsedImportResult,
} from '../importer/types';
import {
  BULLET_LIMITS,
  CERTIFICATE_CATEGORIES,
  LANGUAGE_PROFICIENCIES,
  MONTHS,
  PROJECT_TYPES,
} from '../model/constants';
import { deduplicateSkills } from '../model/normalize';
import { isDraftPopulated } from '../model/storage';
import type {
  CVDraft,
  CertificateCategory,
  EntryPriority,
  GpaStatus,
  LanguageProficiency,
  ProjectType,
} from '../model/types';
import { countNonEmptyBullets } from '../model/validation';

interface ImportCvModalProps {
  open: boolean;
  existingDraft: CVDraft;
  onApply: (nextDraft: CVDraft, summary: string) => void;
  onClose: () => void;
}

type SourceTab = 'file' | 'paste';

export function ImportCvModal({
  open,
  existingDraft,
  onApply,
  onClose,
}: ImportCvModalProps) {
  const [sourceTab, setSourceTab] = useState<SourceTab>('file');
  const [pastedText, setPastedText] = useState('');
  const [isExtracting, setIsExtracting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<ImportErrorCode | null>(null);
  const [parsed, setParsed] = useState<ParsedImportResult | null>(null);
  const [reviewedDraft, setReviewedDraft] = useState<CVDraft | null>(null);
  const [skillsText, setSkillsText] = useState('');
  const [includedIds, setIncludedIds] = useState<Set<string>>(new Set());
  const [mergeMode, setMergeMode] = useState<ImportMergeMode>('fill');
  const [confirmReplace, setConfirmReplace] = useState(false);
  const [copiedUnmapped, setCopiedUnmapped] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);

  const existingPopulated = useMemo(() => isDraftPopulated(existingDraft), [existingDraft]);

  const duplicateIds = useMemo(() => {
    if (!reviewedDraft) return new Set<string>();
    return findDuplicateEntryIds(existingDraft, reviewedDraft);
  }, [existingDraft, reviewedDraft]);

  // Reset all temporary upload/extraction state whenever the modal closes
  useEffect(() => {
    if (!open) {
      setSourceTab('file');
      setPastedText('');
      setIsExtracting(false);
      setErrorMsg(null);
      setErrorCode(null);
      setParsed(null);
      setReviewedDraft(null);
      setSkillsText('');
      setIncludedIds(new Set());
      setMergeMode('fill');
      setConfirmReplace(false);
      setCopiedUnmapped(false);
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

  const enterReview = (result: ParsedImportResult) => {
    setParsed(result);
    setReviewedDraft(result.proposed);
    const categoryLines = (result.proposed.skills.categories ?? [])
      .filter((c) => c.items.length > 0)
      .map((c) => (c.name ? `${c.name}: ${c.items.join(', ')}` : c.items.join(', ')));
    if (result.proposed.skills.technical.length > 0) {
      categoryLines.push(result.proposed.skills.technical.join(', '));
    }
    setSkillsText(categoryLines.join('\n'));
    const dupes = findDuplicateEntryIds(existingDraft, result.proposed);
    const initialIncluded = new Set<string>();
    for (const id of collectAllProposedEntryIds(result.proposed)) {
      if (!existingPopulated || !dupes.has(id)) {
        initialIncluded.add(id);
      }
    }
    setIncludedIds(initialIncluded);
    setMergeMode(existingPopulated ? 'fill' : 'replace');
    setConfirmReplace(false);
    setErrorMsg(null);
    setErrorCode(null);
  };

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setIsExtracting(true);
    setErrorMsg(null);
    setErrorCode(null);
    try {
      const extracted = await extractFromFile(file);
      const result = parseExtractedDocument(extracted);
      enterReview(result);
    } catch (err: unknown) {
      if (err instanceof ImportExtractionError) {
        setErrorCode(err.code);
        setErrorMsg(err.message);
      } else {
        setErrorCode('EXTRACTION_FAILED');
        setErrorMsg(
          err instanceof Error
            ? err.message
            : 'Could not extract text from this file. Try “Paste CV text” instead.',
        );
      }
    } finally {
      setIsExtracting(false);
    }
  };

  const handleExtractPaste = () => {
    setErrorMsg(null);
    setErrorCode(null);
    try {
      const extracted = extractFromPlainText(pastedText, 'paste');
      const result = parseExtractedDocument(extracted);
      enterReview(result);
    } catch (err: unknown) {
      if (err instanceof ImportExtractionError) {
        setErrorCode(err.code);
        setErrorMsg(err.message);
      } else {
        setErrorCode('EXTRACTION_FAILED');
        setErrorMsg('Could not parse the pasted text.');
      }
    }
  };

  const toggleIncluded = (id: string) => {
    setIncludedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleApply = () => {
    if (!reviewedDraft) return;
    if (existingPopulated && mergeMode === 'replace' && !confirmReplace) return;

    const parsedCategories: NonNullable<CVDraft['skills']['categories']> = [];
    const parsedFlat: string[] = [];
    for (const rawLine of skillsText.split('\n')) {
      const line = rawLine.trim();
      if (!line) continue;
      const match = line.match(/^([^,;—–:]{2,45})\s*(?:—|–|:)\s+(.+)$/);
      if (match) {
        const name = match[1].trim();
        const items = deduplicateSkills(
          match[2]
            .split(/[,;]+/)
            .map((s) => s.trim())
            .filter(Boolean),
        );
        if (items.length > 0) {
          parsedCategories.push({
            id: `imp-skill-cat-${parsedCategories.length + 1}`,
            name,
            items,
          });
        }
      } else {
        for (const s of line.split(/[,;]+/)) {
          const clean = s.trim();
          if (clean) parsedFlat.push(clean);
        }
      }
    }

    const finalReviewed: CVDraft = {
      ...reviewedDraft,
      skills: {
        technical: deduplicateSkills(parsedFlat),
        categories: parsedCategories,
        personal: reviewedDraft.skills.personal ?? [],
      },
    };

    const effectiveMode: ImportMergeMode = existingPopulated ? mergeMode : 'replace';
    const merged = applyImportedDraft(existingDraft, finalReviewed, includedIds, effectiveMode);
    const modeLabel =
      effectiveMode === 'fill'
        ? 'Filled empty fields and added selected entries from your imported CV.'
        : 'Applied reviewed imported CV to the builder.';
    onApply(merged, modeLabel);
  };

  const handleCopyUnmapped = async () => {
    if (!parsed || parsed.unmappedLines.length === 0) return;
    try {
      await navigator.clipboard.writeText(parsed.unmappedLines.join('\n'));
      setCopiedUnmapped(true);
      window.setTimeout(() => setCopiedUnmapped(false), 2000);
    } catch {
      setCopiedUnmapped(false);
    }
  };

  const needsReviewBadge = (key: string) => {
    const reason = parsed?.needsReview[key];
    if (!reason) return null;
    return (
      <span className="needs-review-badge" title={reason}>
        Needs review: {reason}
      </span>
    );
  };

  return (
    <div className="dialog-backdrop" role="presentation" onClick={onClose}>
      <div
        className="import-modal-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="import-modal-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="import-modal-header">
          <div>
            <h2 id="import-modal-title" className="dialog-title">
              Import existing CV
            </h2>
            <p className="field-hint">
              100% browser-only extraction. Supports <code>cv-revised.md</code> from the{' '}
              <strong>Student CV Reviewer</strong> (<code>review-student-cv</code>) skill, plus PDF,
              Word, Markdown, and plain text. Your file never leaves your device.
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

        <div className="import-modal-body">
          {!parsed || !reviewedDraft ? (
            <div className="import-source-step">
              <div className="mode-switch" role="tablist" aria-label="Import source">
                <button
                  type="button"
                  role="tab"
                  aria-selected={sourceTab === 'file'}
                  className={`btn btn-small ${sourceTab === 'file' ? 'btn-primary' : 'btn-secondary'}`}
                  onClick={() => {
                    setSourceTab('file');
                    setErrorMsg(null);
                  }}
                >
                  Upload file (.pdf, .docx, .md, .txt)
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={sourceTab === 'paste'}
                  className={`btn btn-small ${sourceTab === 'paste' ? 'btn-primary' : 'btn-secondary'}`}
                  onClick={() => {
                    setSourceTab('paste');
                    setErrorMsg(null);
                  }}
                >
                  Paste CV text
                </button>
              </div>

              {sourceTab === 'file' ? (
                <div className="import-upload-box">
                  <label htmlFor="import-cv-file" className="field-label">
                    Choose a PDF, Word (.docx), Markdown (.md), or plain-text (.txt) CV
                  </label>
                  <input
                    ref={fileInputRef}
                    id="import-cv-file"
                    type="file"
                    accept=".pdf,.docx,.txt,.md,.markdown,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain,text/markdown"
                    disabled={isExtracting}
                    onChange={(e) => void handleFileChange(e)}
                  />
                  <p className="field-hint">
                    Supported formats: `.pdf` (selectable text), `.docx`, `.md`, `.txt`. Maximum file size:{' '}
                    <strong>{MAX_IMPORT_FILE_LABEL}</strong>.
                  </p>
                  {isExtracting && (
                    <p className="status-inline" role="status" aria-live="polite">
                      Extracting text locally in your browser…
                    </p>
                  )}
                </div>
              ) : (
                <div className="field">
                  <label htmlFor="import-paste-textarea">
                    Paste your CV text or <code>cv-revised.md</code> from Student CV Reviewer
                  </label>
                  <textarea
                    id="import-paste-textarea"
                    rows={10}
                    value={pastedText}
                    placeholder="Paste cv-revised.md from the Student CV Reviewer (review-student-cv) skill, or text copied from any CV..."
                    onChange={(e) => setPastedText(e.target.value)}
                  />
                  <div className="import-paste-actions">
                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={handleExtractPaste}
                    >
                      Extract &amp; Review
                    </button>
                  </div>
                </div>
              )}

              {errorMsg && (
                <div className="import-error-box" role="alert">
                  <p>{errorMsg}</p>
                  {errorCode === 'SCANNED_PDF' && (
                    <button
                      type="button"
                      className="btn btn-small btn-teal"
                      onClick={() => {
                        setSourceTab('paste');
                        setErrorMsg(null);
                      }}
                    >
                      Switch to Paste CV text
                    </button>
                  )}
                </div>
              )}
            </div>
          ) : (
            <div className="import-review-step">
              {parsed.warnings.length > 0 && (
                <div className="import-warning-box" role="alert">
                  {parsed.warnings.map((w, i) => (
                    <p key={i}>{w}</p>
                  ))}
                </div>
              )}

              {existingPopulated && (
                <fieldset className="import-mode-fieldset">
                  <legend>How should this import be applied to your current draft?</legend>
                  <label className="radio-option">
                    <input
                      type="radio"
                      name="import-merge-mode"
                      checked={mergeMode === 'fill'}
                      onChange={() => {
                        setMergeMode('fill');
                        setConfirmReplace(false);
                        if (reviewedDraft) {
                          const dupes = findDuplicateEntryIds(existingDraft, reviewedDraft);
                          setIncludedIds(
                            new Set(
                              collectAllProposedEntryIds(reviewedDraft).filter(
                                (id) => !dupes.has(id),
                              ),
                            ),
                          );
                        }
                      }}
                    />
                    <span>
                      <strong>Fill empty fields (recommended)</strong> — Keep your populated fields
                      and existing entries, and add only checked new items.
                    </span>
                  </label>
                  <label className="radio-option">
                    <input
                      type="radio"
                      name="import-merge-mode"
                      checked={mergeMode === 'replace'}
                      onChange={() => {
                        setMergeMode('replace');
                        if (reviewedDraft) {
                          // Replace mode starts from the complete imported document with every valid entry included
                          setIncludedIds(new Set(collectAllProposedEntryIds(reviewedDraft)));
                        }
                      }}
                    />
                    <span>
                      <strong>Replace current draft</strong> — Overwrite your current builder form
                      with the reviewed import below.
                    </span>
                  </label>
                  {mergeMode === 'replace' && (
                    <label className="checkbox-field replace-confirm-check">
                      <input
                        type="checkbox"
                        checked={confirmReplace}
                        onChange={(e) => setConfirmReplace(e.target.checked)}
                      />
                      <span>I confirm I want to replace my current draft.</span>
                    </label>
                  )}
                </fieldset>
              )}

              {/* 1. Contact Information */}
              <section className="import-review-section">
                <h3>1. Contact Information</h3>
                <div className="field-grid two-col">
                  <div className="field">
                    <label htmlFor="imp-fullName">Full name</label>
                    <input
                      id="imp-fullName"
                      type="text"
                      value={reviewedDraft.contact.fullName}
                      onChange={(e) =>
                        setReviewedDraft({
                          ...reviewedDraft,
                          contact: { ...reviewedDraft.contact, fullName: e.target.value },
                        })
                      }
                    />
                    {needsReviewBadge('contact-fullName')}
                  </div>
                  <div className="field">
                    <label htmlFor="imp-targetRole">Target job title</label>
                    <input
                      id="imp-targetRole"
                      type="text"
                      value={reviewedDraft.contact.targetRole}
                      onChange={(e) =>
                        setReviewedDraft({
                          ...reviewedDraft,
                          contact: { ...reviewedDraft.contact, targetRole: e.target.value },
                        })
                      }
                    />
                    {needsReviewBadge('contact-targetRole')}
                  </div>
                  <div className="field">
                    <label htmlFor="imp-city">City</label>
                    <input
                      id="imp-city"
                      type="text"
                      value={reviewedDraft.contact.city}
                      onChange={(e) =>
                        setReviewedDraft({
                          ...reviewedDraft,
                          contact: { ...reviewedDraft.contact, city: e.target.value },
                        })
                      }
                    />
                    {needsReviewBadge('contact-location')}
                  </div>
                  <div className="field">
                    <label htmlFor="imp-country">Country</label>
                    <input
                      id="imp-country"
                      type="text"
                      value={reviewedDraft.contact.country}
                      onChange={(e) =>
                        setReviewedDraft({
                          ...reviewedDraft,
                          contact: { ...reviewedDraft.contact, country: e.target.value },
                        })
                      }
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="imp-email">Email</label>
                    <input
                      id="imp-email"
                      type="email"
                      value={reviewedDraft.contact.email}
                      onChange={(e) =>
                        setReviewedDraft({
                          ...reviewedDraft,
                          contact: { ...reviewedDraft.contact, email: e.target.value },
                        })
                      }
                    />
                    {needsReviewBadge('contact-email')}
                  </div>
                  <div className="field">
                    <label htmlFor="imp-phone">Phone</label>
                    <input
                      id="imp-phone"
                      type="tel"
                      value={reviewedDraft.contact.phone}
                      onChange={(e) =>
                        setReviewedDraft({
                          ...reviewedDraft,
                          contact: { ...reviewedDraft.contact, phone: e.target.value },
                        })
                      }
                    />
                    {needsReviewBadge('contact-phone')}
                  </div>
                  <div className="field">
                    <label htmlFor="imp-linkedin">LinkedIn URL</label>
                    <input
                      id="imp-linkedin"
                      type="url"
                      value={reviewedDraft.contact.linkedinUrl}
                      onChange={(e) =>
                        setReviewedDraft({
                          ...reviewedDraft,
                          contact: { ...reviewedDraft.contact, linkedinUrl: e.target.value },
                        })
                      }
                    />
                    {needsReviewBadge('contact-linkedinUrl')}
                  </div>
                  <div className="field">
                    <label htmlFor="imp-github">GitHub URL (optional)</label>
                    <input
                      id="imp-github"
                      type="url"
                      value={reviewedDraft.contact.githubUrl}
                      onChange={(e) =>
                        setReviewedDraft({
                          ...reviewedDraft,
                          contact: { ...reviewedDraft.contact, githubUrl: e.target.value },
                        })
                      }
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="imp-portfolio">Portfolio URL (optional)</label>
                    <input
                      id="imp-portfolio"
                      type="url"
                      value={reviewedDraft.contact.portfolioUrl}
                      onChange={(e) =>
                        setReviewedDraft({
                          ...reviewedDraft,
                          contact: { ...reviewedDraft.contact, portfolioUrl: e.target.value },
                        })
                      }
                    />
                  </div>
                </div>
              </section>

              {/* 2. Career Objective */}
              <section className="import-review-section">
                <h3>2. Career Objective</h3>
                {needsReviewBadge('objective-text')}
                <textarea
                  aria-label="Reviewed Career Objective"
                  rows={3}
                  value={reviewedDraft.objective.text}
                  onChange={(e) =>
                    setReviewedDraft({
                      ...reviewedDraft,
                      objective: { ...reviewedDraft.objective, text: e.target.value },
                    })
                  }
                />
              </section>

              {/* 3. Education */}
              {reviewedDraft.education.length > 0 && (
                <section className="import-review-section">
                  <h3>3. Education ({reviewedDraft.education.length})</h3>
                  {reviewedDraft.education.map((edu, idx) => {
                    const isDupe = duplicateIds.has(edu.id);
                    return (
                      <div key={edu.id} className="import-entry-card">
                        <div className="import-entry-top">
                          <label className="checkbox-field">
                            <input
                              type="checkbox"
                              checked={includedIds.has(edu.id)}
                              onChange={() => toggleIncluded(edu.id)}
                            />
                            <strong>Include Education #{idx + 1}</strong>
                          </label>
                          {existingPopulated && isDupe && (
                            <span className="dupe-badge">Already in your draft</span>
                          )}
                        </div>
                        {needsReviewBadge(`${edu.id}-org`)}
                        {needsReviewBadge(`${edu.id}-date`)}
                        {needsReviewBadge(`${edu.id}-gpa`)}
                        <div className="field-grid two-col">
                          <div className="field">
                            <label htmlFor={`imp-edu-deg-${idx}`}>Degree</label>
                            <input
                              id={`imp-edu-deg-${idx}`}
                              type="text"
                              value={edu.degreeName}
                              onChange={(e) => {
                                const next = [...reviewedDraft.education];
                                next[idx] = { ...edu, degreeName: e.target.value };
                                setReviewedDraft({ ...reviewedDraft, education: next });
                              }}
                            />
                          </div>
                          <div className="field">
                            <label htmlFor={`imp-edu-uni-${idx}`}>University</label>
                            <input
                              id={`imp-edu-uni-${idx}`}
                              type="text"
                              value={edu.universityName}
                              onChange={(e) => {
                                const next = [...reviewedDraft.education];
                                next[idx] = { ...edu, universityName: e.target.value };
                                setReviewedDraft({ ...reviewedDraft, education: next });
                              }}
                            />
                          </div>
                          <div className="field">
                            <label htmlFor={`imp-edu-month-${idx}`}>Graduation month</label>
                            <select
                              id={`imp-edu-month-${idx}`}
                              value={edu.graduationMonth}
                              onChange={(e) => {
                                const next = [...reviewedDraft.education];
                                next[idx] = { ...edu, graduationMonth: e.target.value };
                                setReviewedDraft({ ...reviewedDraft, education: next });
                              }}
                            >
                              <option value="">Select month</option>
                              {MONTHS.map((m) => (
                                <option key={m.value} value={m.value}>
                                  {m.label}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div className="field">
                            <label htmlFor={`imp-edu-year-${idx}`}>Graduation year</label>
                            <input
                              id={`imp-edu-year-${idx}`}
                              type="text"
                              value={edu.graduationYear}
                              onChange={(e) => {
                                const next = [...reviewedDraft.education];
                                next[idx] = { ...edu, graduationYear: e.target.value };
                                setReviewedDraft({ ...reviewedDraft, education: next });
                              }}
                            />
                          </div>
                          <div className="field">
                            <label htmlFor={`imp-edu-gpastatus-${idx}`}>GPA status</label>
                            <select
                              id={`imp-edu-gpastatus-${idx}`}
                              value={edu.gpaStatus}
                              onChange={(e) => {
                                const next = [...reviewedDraft.education];
                                next[idx] = { ...edu, gpaStatus: e.target.value as GpaStatus };
                                setReviewedDraft({ ...reviewedDraft, education: next });
                              }}
                            >
                              <option value="above_or_equal_3">3.00 or higher</option>
                              <option value="below_3">Below 3.00</option>
                              <option value="unavailable">Unavailable / not applicable</option>
                            </select>
                          </div>
                          {edu.gpaStatus !== 'unavailable' && (
                            <div className="field-grid two-col">
                              <div className="field">
                                <label htmlFor={`imp-edu-gpa-${idx}`}>Earned GPA</label>
                                <input
                                  id={`imp-edu-gpa-${idx}`}
                                  type="text"
                                  value={edu.gpaEarned}
                                  onChange={(e) => {
                                    const next = [...reviewedDraft.education];
                                    next[idx] = { ...edu, gpaEarned: e.target.value };
                                    setReviewedDraft({ ...reviewedDraft, education: next });
                                  }}
                                />
                              </div>
                              <div className="field">
                                <label htmlFor={`imp-edu-scale-${idx}`}>Scale</label>
                                <input
                                  id={`imp-edu-scale-${idx}`}
                                  type="text"
                                  value={edu.gpaScale}
                                  onChange={(e) => {
                                    const next = [...reviewedDraft.education];
                                    next[idx] = { ...edu, gpaScale: e.target.value };
                                    setReviewedDraft({ ...reviewedDraft, education: next });
                                  }}
                                />
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </section>
              )}

              {/* 4. Experience */}
              {reviewedDraft.experience.length > 0 && (
                <section className="import-review-section">
                  <h3>4. Experience ({reviewedDraft.experience.length})</h3>
                  {reviewedDraft.experience.map((exp, idx) => {
                    const isDupe = duplicateIds.has(exp.id);
                    const limits = BULLET_LIMITS[exp.priority];
                    const bulletCount = countNonEmptyBullets(exp.bullets);
                    const countMismatch = bulletCount < limits.min || bulletCount > limits.max;
                    return (
                      <div key={exp.id} className="import-entry-card">
                        <div className="import-entry-top">
                          <label className="checkbox-field">
                            <input
                              type="checkbox"
                              checked={includedIds.has(exp.id)}
                              onChange={() => toggleIncluded(exp.id)}
                            />
                            <strong>Include Experience #{idx + 1}</strong>
                          </label>
                          {existingPopulated && isDupe && (
                            <span className="dupe-badge">Already in your draft</span>
                          )}
                        </div>
                        {needsReviewBadge(`${exp.id}-date`)}
                        {needsReviewBadge(`${exp.id}-location`)}
                        {needsReviewBadge(`${exp.id}-bullets`)}
                        <div className="field-grid two-col">
                          <div className="field">
                            <label htmlFor={`imp-exp-role-${idx}`}>Role</label>
                            <input
                              id={`imp-exp-role-${idx}`}
                              type="text"
                              value={exp.role}
                              onChange={(e) => {
                                const next = [...reviewedDraft.experience];
                                next[idx] = { ...exp, role: e.target.value };
                                setReviewedDraft({ ...reviewedDraft, experience: next });
                              }}
                            />
                          </div>
                          <div className="field">
                            <label htmlFor={`imp-exp-org-${idx}`}>Organization</label>
                            <input
                              id={`imp-exp-org-${idx}`}
                              type="text"
                              value={exp.organization}
                              onChange={(e) => {
                                const next = [...reviewedDraft.experience];
                                next[idx] = { ...exp, organization: e.target.value };
                                setReviewedDraft({ ...reviewedDraft, experience: next });
                              }}
                            />
                          </div>
                          <div className="field">
                            <label htmlFor={`imp-exp-loc-${idx}`}>Location</label>
                            <input
                              id={`imp-exp-loc-${idx}`}
                              type="text"
                              value={exp.location}
                              onChange={(e) => {
                                const next = [...reviewedDraft.experience];
                                next[idx] = { ...exp, location: e.target.value };
                                setReviewedDraft({ ...reviewedDraft, experience: next });
                              }}
                            />
                          </div>
                          <div className="field">
                            <label htmlFor={`imp-exp-priority-${idx}`}>Priority</label>
                            <select
                              id={`imp-exp-priority-${idx}`}
                              value={exp.priority}
                              onChange={(e) => {
                                const next = [...reviewedDraft.experience];
                                next[idx] = {
                                  ...exp,
                                  priority: e.target.value as EntryPriority,
                                };
                                setReviewedDraft({ ...reviewedDraft, experience: next });
                              }}
                            >
                              <option value="key">Key (3–5 bullets)</option>
                              <option value="supporting">Supporting (1–2 bullets)</option>
                            </select>
                          </div>
                        </div>
                        {countMismatch && (
                          <p className="needs-review-badge">
                            Priority note: {bulletCount} extracted bullet
                            {bulletCount === 1 ? '' : 's'}. Key entries need 3–5 bullets and
                            Supporting entries need 1–2 bullets. Every extracted bullet is preserved
                            so you can edit freely.
                          </p>
                        )}
                        <div className="field">
                          <label htmlFor={`imp-exp-bullets-${idx}`}>
                            Contribution bullets (one per line)
                          </label>
                          <textarea
                            id={`imp-exp-bullets-${idx}`}
                            rows={Math.max(2, exp.bullets.length)}
                            value={exp.bullets.join('\n')}
                            onChange={(e) => {
                              const next = [...reviewedDraft.experience];
                              next[idx] = { ...exp, bullets: e.target.value.split('\n') };
                              setReviewedDraft({ ...reviewedDraft, experience: next });
                            }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </section>
              )}

              {/* 5. Projects */}
              {reviewedDraft.projects.length > 0 && (
                <section className="import-review-section">
                  <h3>5. Projects ({reviewedDraft.projects.length})</h3>
                  {reviewedDraft.projects.map((proj, idx) => {
                    const isDupe = duplicateIds.has(proj.id);
                    return (
                      <div key={proj.id} className="import-entry-card">
                        <div className="import-entry-top">
                          <label className="checkbox-field">
                            <input
                              type="checkbox"
                              checked={includedIds.has(proj.id)}
                              onChange={() => toggleIncluded(proj.id)}
                            />
                            <strong>Include Project #{idx + 1}</strong>
                          </label>
                          {existingPopulated && isDupe && (
                            <span className="dupe-badge">Already in your draft</span>
                          )}
                        </div>
                        {needsReviewBadge(`${proj.id}-date`)}
                        {needsReviewBadge(`${proj.id}-bullets`)}
                        <div className="field-grid two-col">
                          <div className="field">
                            <label htmlFor={`imp-proj-title-${idx}`}>Title</label>
                            <input
                              id={`imp-proj-title-${idx}`}
                              type="text"
                              value={proj.title}
                              onChange={(e) => {
                                const next = [...reviewedDraft.projects];
                                next[idx] = { ...proj, title: e.target.value };
                                setReviewedDraft({ ...reviewedDraft, projects: next });
                              }}
                            />
                          </div>
                          <div className="field">
                            <label htmlFor={`imp-proj-type-${idx}`}>Project type</label>
                            <select
                              id={`imp-proj-type-${idx}`}
                              value={proj.projectType}
                              onChange={(e) => {
                                const next = [...reviewedDraft.projects];
                                next[idx] = {
                                  ...proj,
                                  projectType: e.target.value as ProjectType,
                                };
                                setReviewedDraft({ ...reviewedDraft, projects: next });
                              }}
                            >
                              <option value="">None / unspecified</option>
                              {PROJECT_TYPES.map((t) => (
                                <option key={t} value={t}>
                                  {t}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div className="field">
                            <label htmlFor={`imp-proj-tech-${idx}`}>Technologies</label>
                            <input
                              id={`imp-proj-tech-${idx}`}
                              type="text"
                              value={proj.technologies}
                              onChange={(e) => {
                                const next = [...reviewedDraft.projects];
                                next[idx] = { ...proj, technologies: e.target.value };
                                setReviewedDraft({ ...reviewedDraft, projects: next });
                              }}
                            />
                          </div>
                          <div className="field">
                            <label htmlFor={`imp-proj-url-${idx}`}>Repository / demo URL</label>
                            <input
                              id={`imp-proj-url-${idx}`}
                              type="url"
                              value={proj.url}
                              onChange={(e) => {
                                const next = [...reviewedDraft.projects];
                                next[idx] = { ...proj, url: e.target.value };
                                setReviewedDraft({ ...reviewedDraft, projects: next });
                              }}
                            />
                          </div>
                        </div>
                        <div className="field">
                          <label htmlFor={`imp-proj-bullets-${idx}`}>
                            Project bullets (one per line)
                          </label>
                          <textarea
                            id={`imp-proj-bullets-${idx}`}
                            rows={Math.max(2, proj.bullets.length)}
                            value={proj.bullets.join('\n')}
                            onChange={(e) => {
                              const next = [...reviewedDraft.projects];
                              next[idx] = { ...proj, bullets: e.target.value.split('\n') };
                              setReviewedDraft({ ...reviewedDraft, projects: next });
                            }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </section>
              )}

              {/* 6. Certificates and Awards */}
              {reviewedDraft.certificates.length > 0 && (
                <section className="import-review-section">
                  <h3>6. Certificates and Awards ({reviewedDraft.certificates.length})</h3>
                  {reviewedDraft.certificates.map((cert, idx) => {
                    const isDupe = duplicateIds.has(cert.id);
                    return (
                      <div key={cert.id} className="import-entry-card">
                        <div className="import-entry-top">
                          <label className="checkbox-field">
                            <input
                              type="checkbox"
                              checked={includedIds.has(cert.id)}
                              onChange={() => toggleIncluded(cert.id)}
                            />
                            <strong>Include Certificate/Award #{idx + 1}</strong>
                          </label>
                          {existingPopulated && isDupe && (
                            <span className="dupe-badge">Already in your draft</span>
                          )}
                        </div>
                        {needsReviewBadge(`${cert.id}-category`)}
                        {needsReviewBadge(`${cert.id}-org`)}
                        {needsReviewBadge(`${cert.id}-year`)}
                        <div className="field-grid two-col">
                          <div className="field">
                            <label htmlFor={`imp-cert-cat-${idx}`}>Category</label>
                            <select
                              id={`imp-cert-cat-${idx}`}
                              value={cert.category}
                              onChange={(e) => {
                                const next = [...reviewedDraft.certificates];
                                next[idx] = {
                                  ...cert,
                                  category: e.target.value as CertificateCategory,
                                };
                                setReviewedDraft({ ...reviewedDraft, certificates: next });
                              }}
                            >
                              <option value="">Select category</option>
                              {CERTIFICATE_CATEGORIES.map((c) => (
                                <option key={c} value={c}>
                                  {c}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div className="field">
                            <label htmlFor={`imp-cert-name-${idx}`}>Name</label>
                            <input
                              id={`imp-cert-name-${idx}`}
                              type="text"
                              value={cert.name}
                              onChange={(e) => {
                                const next = [...reviewedDraft.certificates];
                                next[idx] = { ...cert, name: e.target.value };
                                setReviewedDraft({ ...reviewedDraft, certificates: next });
                              }}
                            />
                          </div>
                          <div className="field">
                            <label htmlFor={`imp-cert-org-${idx}`}>Organization</label>
                            <input
                              id={`imp-cert-org-${idx}`}
                              type="text"
                              value={cert.organization}
                              onChange={(e) => {
                                const next = [...reviewedDraft.certificates];
                                next[idx] = { ...cert, organization: e.target.value };
                                setReviewedDraft({ ...reviewedDraft, certificates: next });
                              }}
                            />
                          </div>
                          <div className="field">
                            <label htmlFor={`imp-cert-year-${idx}`}>Year</label>
                            <input
                              id={`imp-cert-year-${idx}`}
                              type="text"
                              value={cert.year}
                              onChange={(e) => {
                                const next = [...reviewedDraft.certificates];
                                next[idx] = { ...cert, year: e.target.value };
                                setReviewedDraft({ ...reviewedDraft, certificates: next });
                              }}
                            />
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </section>
              )}

              {/* 7. Skills */}
              <section className="import-review-section">
                <h3>7. Technical Skills</h3>
                {needsReviewBadge('skills-technical')}
                <div className="field">
                  <label htmlFor="imp-skills">
                    Technical skills (one <code>Category: skill1, skill2</code> per line, or comma-separated)
                  </label>
                  <textarea
                    id="imp-skills"
                    rows={4}
                    value={skillsText}
                    onChange={(e) => setSkillsText(e.target.value)}
                  />
                </div>
              </section>

              {/* 8. Extracurricular Activities */}
              {reviewedDraft.extracurriculars.length > 0 && (
                <section className="import-review-section">
                  <h3>8. Extracurricular Activities ({reviewedDraft.extracurriculars.length})</h3>
                  {reviewedDraft.extracurriculars.map((extra, idx) => {
                    const isDupe = duplicateIds.has(extra.id);
                    const limits = BULLET_LIMITS[extra.priority];
                    const bulletCount = countNonEmptyBullets(extra.bullets);
                    const countMismatch = bulletCount < limits.min || bulletCount > limits.max;
                    return (
                      <div key={extra.id} className="import-entry-card">
                        <div className="import-entry-top">
                          <label className="checkbox-field">
                            <input
                              type="checkbox"
                              checked={includedIds.has(extra.id)}
                              onChange={() => toggleIncluded(extra.id)}
                            />
                            <strong>Include Activity #{idx + 1}</strong>
                          </label>
                          {existingPopulated && isDupe && (
                            <span className="dupe-badge">Already in your draft</span>
                          )}
                        </div>
                        {needsReviewBadge(`${extra.id}-date`)}
                        {needsReviewBadge(`${extra.id}-org`)}
                        {needsReviewBadge(`${extra.id}-bullets`)}
                        <div className="field-grid two-col">
                          <div className="field">
                            <label htmlFor={`imp-extra-role-${idx}`}>Role / Activity</label>
                            <input
                              id={`imp-extra-role-${idx}`}
                              type="text"
                              value={extra.role}
                              onChange={(e) => {
                                const next = [...reviewedDraft.extracurriculars];
                                next[idx] = { ...extra, role: e.target.value };
                                setReviewedDraft({ ...reviewedDraft, extracurriculars: next });
                              }}
                            />
                          </div>
                          <div className="field">
                            <label htmlFor={`imp-extra-org-${idx}`}>Organization</label>
                            <input
                              id={`imp-extra-org-${idx}`}
                              type="text"
                              value={extra.organization}
                              onChange={(e) => {
                                const next = [...reviewedDraft.extracurriculars];
                                next[idx] = { ...extra, organization: e.target.value };
                                setReviewedDraft({ ...reviewedDraft, extracurriculars: next });
                              }}
                            />
                          </div>
                          <div className="field">
                            <label htmlFor={`imp-extra-priority-${idx}`}>Priority</label>
                            <select
                              id={`imp-extra-priority-${idx}`}
                              value={extra.priority}
                              onChange={(e) => {
                                const next = [...reviewedDraft.extracurriculars];
                                next[idx] = {
                                  ...extra,
                                  priority: e.target.value as EntryPriority,
                                };
                                setReviewedDraft({ ...reviewedDraft, extracurriculars: next });
                              }}
                            >
                              <option value="key">Key (3–5 bullets)</option>
                              <option value="supporting">Supporting (1–2 bullets)</option>
                            </select>
                          </div>
                        </div>
                        {countMismatch && (
                          <p className="needs-review-badge">
                            Priority note: {bulletCount} extracted bullet
                            {bulletCount === 1 ? '' : 's'}. Key entries need 3–5 bullets and
                            Supporting entries need 1–2 bullets. Every extracted bullet is preserved
                            so you can edit freely.
                          </p>
                        )}
                        <div className="field">
                          <label htmlFor={`imp-extra-bullets-${idx}`}>
                            Activity bullets (one per line)
                          </label>
                          <textarea
                            id={`imp-extra-bullets-${idx}`}
                            rows={Math.max(2, extra.bullets.length)}
                            value={extra.bullets.join('\n')}
                            onChange={(e) => {
                              const next = [...reviewedDraft.extracurriculars];
                              next[idx] = { ...extra, bullets: e.target.value.split('\n') };
                              setReviewedDraft({ ...reviewedDraft, extracurriculars: next });
                            }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </section>
              )}

              {/* 9. Languages */}
              {reviewedDraft.languages.length > 0 && (
                <section className="import-review-section">
                  <h3>9. Languages ({reviewedDraft.languages.length})</h3>
                  {reviewedDraft.languages.map((lang, idx) => {
                    const isDupe = duplicateIds.has(lang.id);
                    return (
                      <div key={lang.id} className="import-entry-card">
                        <div className="import-entry-top">
                          <label className="checkbox-field">
                            <input
                              type="checkbox"
                              checked={includedIds.has(lang.id)}
                              onChange={() => toggleIncluded(lang.id)}
                            />
                            <strong>Include Language #{idx + 1}</strong>
                          </label>
                          {existingPopulated && isDupe && (
                            <span className="dupe-badge">Already in your draft</span>
                          )}
                        </div>
                        {needsReviewBadge(`${lang.id}-proficiency`)}
                        <div className="field-grid two-col">
                          <div className="field">
                            <label htmlFor={`imp-lang-name-${idx}`}>Language</label>
                            <input
                              id={`imp-lang-name-${idx}`}
                              type="text"
                              value={lang.language}
                              onChange={(e) => {
                                const next = [...reviewedDraft.languages];
                                next[idx] = { ...lang, language: e.target.value };
                                setReviewedDraft({ ...reviewedDraft, languages: next });
                              }}
                            />
                          </div>
                          <div className="field">
                            <label htmlFor={`imp-lang-prof-${idx}`}>Proficiency</label>
                            <select
                              id={`imp-lang-prof-${idx}`}
                              value={lang.proficiency}
                              onChange={(e) => {
                                const next = [...reviewedDraft.languages];
                                next[idx] = {
                                  ...lang,
                                  proficiency: e.target.value as LanguageProficiency,
                                };
                                setReviewedDraft({ ...reviewedDraft, languages: next });
                              }}
                            >
                              <option value="">Select proficiency</option>
                              {LANGUAGE_PROFICIENCIES.map((level) => (
                                <option key={level} value={level}>
                                  {level}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </section>
              )}

              {/* Unmapped text */}
              {parsed.unmappedLines.length > 0 && (
                <section className="import-review-section unmapped-box">
                  <div className="import-entry-top">
                    <h3>Unmapped text ({parsed.unmappedLines.length} lines)</h3>
                    <button
                      type="button"
                      className="btn btn-small btn-secondary"
                      onClick={() => void handleCopyUnmapped()}
                    >
                      {copiedUnmapped ? 'Copied!' : 'Copy unmapped text'}
                    </button>
                  </div>
                  <p className="field-hint">
                    These lines could not be assigned automatically. Copy any details you want into
                    the fields above or in the editor after applying.
                  </p>
                  <pre className="unmapped-text-pre">{parsed.unmappedLines.join('\n')}</pre>
                </section>
              )}
            </div>
          )}
        </div>

        <div className="import-modal-footer">
          {parsed && reviewedDraft ? (
            <>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => {
                  setParsed(null);
                  setReviewedDraft(null);
                }}
              >
                Choose another source
              </button>
              <div className="import-footer-right">
                <button type="button" className="btn btn-secondary" onClick={onClose}>
                  Cancel
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={existingPopulated && mergeMode === 'replace' && !confirmReplace}
                  onClick={handleApply}
                >
                  Apply to CV
                </button>
              </div>
            </>
          ) : (
            <button type="button" className="btn btn-secondary" onClick={onClose}>
              Cancel
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
