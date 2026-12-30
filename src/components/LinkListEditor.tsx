import { useState } from 'react';
import {
  LINK_DISPLAY_MODE_OPTIONS,
  LINK_LAYOUT_OPTIONS,
  createNewCVLink,
  detectPlatformFromUrl,
  formatLinkDisplayText,
  getDefaultDisplayMode,
  getPlatformIconText,
  getPlatformsForContext,
  isPlaceholderOrLocalUrl,
  isSafeHttpUrl,
  isUnsafeUrlScheme,
  type LinkContext,
} from '../model/links';
import type { CVLink, LinkDisplayMode, LinkLayout } from '../model/types';

interface LinkListEditorProps {
  title: string;
  context: LinkContext;
  fieldPrefix: string;
  links: CVLink[];
  onChange: (links: CVLink[]) => void;
  linkLayout?: LinkLayout;
  onChangeLayout?: (layout: LinkLayout) => void;
  allowLinkedTitle?: boolean;
  addButtonLabel?: string;
  compact?: boolean;
  errors?: Record<string, string>;
}

export function LinkListEditor({
  title,
  context,
  fieldPrefix,
  links,
  onChange,
  linkLayout,
  onChangeLayout,
  allowLinkedTitle = false,
  addButtonLabel = '+ Add Link',
  compact = false,
  errors = {},
}: LinkListEditorProps) {
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set());
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [dismissedCountTip, setDismissedCountTip] = useState(false);
  const [lastDeleted, setLastDeleted] = useState<{ link: CVLink; index: number } | null>(null);

  const platforms = getPlatformsForContext(context);
  const displayModeOptions = allowLinkedTitle
    ? LINK_DISPLAY_MODE_OPTIONS
    : LINK_DISPLAY_MODE_OPTIONS.filter((opt) => opt.value !== 'linked-title');

  const reindex = (list: CVLink[]): CVLink[] =>
    list.map((item, idx) => ({ ...item, order: idx }));

  const handleAdd = () => {
    const created = createNewCVLink(context, links.length);
    const next = reindex([...links, created]);
    onChange(next);
    setExpandedIds((prev) => new Set(prev).add(created.id));
    setLastDeleted(null);
  };

  const handleUpdate = (index: number, patch: Partial<CVLink>) => {
    let next = links.map((item, i) => (i === index ? { ...item, ...patch } : item));
    // Enforce at most one 'linked-title' per entry
    if (patch.displayMode === 'linked-title') {
      next = next.map((item, i) =>
        i !== index && item.displayMode === 'linked-title'
          ? { ...item, displayMode: 'platform-label' as LinkDisplayMode }
          : item,
      );
    }
    onChange(reindex(next));
  };

  const handleUrlChange = (index: number, newUrl: string) => {
    const current = links[index];
    const trimmed = newUrl.trim();
    const patch: Partial<CVLink> = { url: newUrl };
    // Auto-detect platform when user pastes a URL and hasn't customized a different platform
    if (trimmed && (!current.url.trim() || current.type === platforms[0] || current.type === 'Custom Link')) {
      const detected = detectPlatformFromUrl(trimmed, context);
      if (platforms.includes(detected)) {
        patch.type = detected;
        patch.displayMode = getDefaultDisplayMode(detected, context);
      }
    }
    handleUpdate(index, patch);
  };

  const handleMove = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= links.length) return;
    const next = [...links];
    [next[index], next[target]] = [next[target], next[index]];
    onChange(reindex(next));
  };

  const handleDelete = (index: number) => {
    const removed = links[index];
    const next = reindex(links.filter((_, i) => i !== index));
    onChange(next);
    if (removed) {
      setLastDeleted({ link: removed, index });
    }
  };

  const handleUndoDelete = () => {
    if (!lastDeleted) return;
    const next = [...links];
    const insertAt = Math.min(lastDeleted.index, next.length);
    next.splice(insertAt, 0, lastDeleted.link);
    onChange(reindex(next));
    setLastDeleted(null);
  };

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const visibleCount = links.filter((l) => l.visible !== false && l.url.trim().length > 0).length;
  const showHeaderTip = context === 'header' && visibleCount > 3 && !dismissedCountTip;
  const showProjectTip = context === 'project' && visibleCount > 3 && !dismissedCountTip;

  return (
    <div className={`link-list-editor ${compact ? 'is-compact' : ''}`}>
      <div className="link-list-header">
        <div className="link-list-title-group">
          <span className="link-list-title">
            {title} {links.length > 0 && <span className="link-count-pill">({links.length})</span>}
          </span>
          {onChangeLayout && (
            <label className="link-layout-select-wrap">
              <span className="link-layout-label">Layout:</span>
              <select
                id={`${fieldPrefix}-linkLayout`}
                aria-label={`${title} layout`}
                value={linkLayout ?? 'auto'}
                onChange={(e) => onChangeLayout(e.target.value as LinkLayout)}
              >
                {LINK_LAYOUT_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
        <button
          type="button"
          className="btn btn-small btn-secondary"
          onClick={handleAdd}
        >
          {addButtonLabel}
        </button>
      </div>

      {(showHeaderTip || showProjectTip) && (
        <div className="link-readability-tip" role="note">
          <span>
            {showHeaderTip
              ? 'Consider keeping your three most relevant professional links in the header and moving additional links to related sections.'
              : 'Tip: Consider prioritizing the 2–3 most useful resources for this project, or hyperlink the project title.'}
          </span>
          <button
            type="button"
            className="btn btn-small btn-secondary"
            onClick={() => setDismissedCountTip(true)}
          >
            Dismiss
          </button>
        </div>
      )}

      {lastDeleted && (
        <div className="link-undo-bar" role="status">
          <span>Removed link “{lastDeleted.link.label || lastDeleted.link.type}”.</span>
          <button type="button" className="btn btn-small btn-secondary" onClick={handleUndoDelete}>
            Undo
          </button>
        </div>
      )}

      {links.length > 0 && (
        <div className="link-items-stack">
          {links.map((link, idx) => {
            const urlFieldId = `${fieldPrefix}-link-${idx}-url`;
            const labelFieldId = `${fieldPrefix}-link-${idx}-label`;
            const isExpanded = expandedIds.has(link.id) || !link.url.trim() || Boolean(errors[urlFieldId]) || Boolean(errors[labelFieldId]);
            const previewText = formatLinkDisplayText(link);
            const urlError =
              errors[urlFieldId] ??
              (link.visible !== false && link.url.trim() && isUnsafeUrlScheme(link.url)
                ? 'Unsafe URL scheme rejected. Use https://.'
                : link.visible !== false && link.url.trim() && !isSafeHttpUrl(link.url)
                  ? 'Enter a valid https:// URL.'
                  : undefined);
            const suspicious = isPlaceholderOrLocalUrl(link.url);

            return (
              <div
                key={link.id}
                className={`link-item-card ${link.visible === false ? 'is-hidden-link' : ''}`}
                draggable
                onDragStart={() => setDragIndex(idx)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => {
                  if (dragIndex === null || dragIndex === idx) return;
                  const next = [...links];
                  const [moved] = next.splice(dragIndex, 1);
                  next.splice(idx, 0, moved);
                  onChange(reindex(next));
                  setDragIndex(null);
                }}
                onDragEnd={() => setDragIndex(null)}
              >
                <div className="link-item-summary">
                  <span className="link-platform-badge" aria-hidden="true">
                    {getPlatformIconText(link.type)}
                  </span>
                  <div className="link-summary-copy">
                    <span className="link-summary-primary">
                      {link.displayMode === 'linked-title'
                        ? `${link.type} (Linked on title)`
                        : previewText || link.type}
                    </span>
                    {link.visible === false && (
                      <span className="link-hidden-pill">Hidden</span>
                    )}
                  </div>
                  <div className="link-item-actions">
                    {isSafeHttpUrl(link.url) && (
                      <a
                        href={link.url.trim()}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn btn-small btn-secondary"
                        title={`Open ${link.url.trim()} in a new tab`}
                      >
                        Open ↗
                      </a>
                    )}
                    <button
                      type="button"
                      className="btn btn-small btn-secondary"
                      aria-pressed={link.visible === false}
                      onClick={() => handleUpdate(idx, { visible: link.visible === false })}
                      title={link.visible === false ? 'Show link in CV' : 'Hide link without deleting'}
                    >
                      {link.visible === false ? 'Show' : 'Hide'}
                    </button>
                    <button
                      type="button"
                      className="btn btn-small btn-secondary"
                      onClick={() => toggleExpand(link.id)}
                      aria-expanded={isExpanded}
                    >
                      {isExpanded ? 'Done' : 'Edit'}
                    </button>
                    <button
                      type="button"
                      className="btn btn-small btn-secondary"
                      disabled={idx === 0}
                      onClick={() => handleMove(idx, -1)}
                      aria-label={`Move ${link.type} link up`}
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      className="btn btn-small btn-secondary"
                      disabled={idx === links.length - 1}
                      onClick={() => handleMove(idx, 1)}
                      aria-label={`Move ${link.type} link down`}
                    >
                      ↓
                    </button>
                    <button
                      type="button"
                      className="btn btn-small btn-ghost-danger"
                      onClick={() => handleDelete(idx)}
                      aria-label={`Delete ${link.type} link`}
                    >
                      Delete
                    </button>
                  </div>
                </div>

                {isExpanded && (
                  <div className="link-item-fields">
                    <div className="field-grid-2">
                      <div className="field-group">
                        <label htmlFor={`${fieldPrefix}-link-${idx}-type`}>Platform / Type</label>
                        <select
                          id={`${fieldPrefix}-link-${idx}-type`}
                          value={platforms.includes(link.type) ? link.type : 'Custom Link'}
                          onChange={(e) => {
                            const newType = e.target.value;
                            handleUpdate(idx, {
                              type: newType,
                              displayMode: getDefaultDisplayMode(newType, context),
                            });
                          }}
                        >
                          {platforms.map((p) => (
                            <option key={p} value={p}>
                              {p}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="field-group">
                        <label htmlFor={`${fieldPrefix}-link-${idx}-mode`}>Display format</label>
                        <select
                          id={`${fieldPrefix}-link-${idx}-mode`}
                          value={link.displayMode}
                          onChange={(e) =>
                            handleUpdate(idx, {
                              displayMode: e.target.value as LinkDisplayMode,
                            })
                          }
                        >
                          {displayModeOptions.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="field-grid-2">
                      <div className="field-group">
                        <label htmlFor={urlFieldId}>URL *</label>
                        <input
                          id={urlFieldId}
                          type="url"
                          placeholder="https://..."
                          value={link.url}
                          onChange={(e) => handleUrlChange(idx, e.target.value)}
                          aria-invalid={Boolean(urlError)}
                        />
                        {urlError && (
                          <p className="field-error" role="alert">
                            {urlError}
                          </p>
                        )}
                        {!urlError && suspicious === 'localhost' && (
                          <p className="field-warning">
                            Localhost URLs cannot be opened by recruiters—use a public URL.
                          </p>
                        )}
                        {!urlError && suspicious === 'private' && (
                          <p className="field-warning">
                            This looks like a private/temporary share link—verify public access.
                          </p>
                        )}
                      </div>

                      <div className="field-group">
                        <label htmlFor={labelFieldId}>
                          Display text {link.displayMode === 'custom-label' ? '*' : '(optional)'}
                        </label>
                        <input
                          id={labelFieldId}
                          type="text"
                          placeholder={
                            link.displayMode === 'custom-label'
                              ? 'e.g., Live Demo, Source Code, Paper'
                              : previewText || link.type
                          }
                          value={link.label ?? ''}
                          onChange={(e) => handleUpdate(idx, { label: e.target.value })}
                          aria-invalid={Boolean(errors[labelFieldId])}
                        />
                        {errors[labelFieldId] && (
                          <p className="field-error" role="alert">
                            {errors[labelFieldId]}
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
