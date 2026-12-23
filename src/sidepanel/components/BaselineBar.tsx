import type { DiffResult } from '../../core/diff';

interface BaselineBarProps {
  diff: DiffResult | null;
  onlyNew: boolean;
  onToggleOnlyNew: () => void;
  onSaveBaseline: () => void;
  onClearBaseline: () => void;
}

function formatSavedTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export function BaselineBar({
  diff,
  onlyNew,
  onToggleOnlyNew,
  onSaveBaseline,
  onClearBaseline,
}: BaselineBarProps) {
  if (!diff) {
    return (
      <section className="baseline-bar" aria-label="Baseline comparison">
        <span className="baseline-label">No baseline saved for this path</span>
        <button type="button" className="mini-btn" onClick={onSaveBaseline}>
          Save Baseline
        </button>
      </section>
    );
  }

  const hasNew = diff.newIssues.length > 0;
  const savedLabel = formatSavedTime(diff.baselineSavedAt);

  return (
    <section className="baseline-bar active" aria-label="Baseline comparison">
      <div className="baseline-top">
        <div className="diff-counts">
          <span className={`diff-chip ${hasNew ? 'new' : 'clean'}`}>
            +{diff.newIssues.length} new
          </span>
          <span className="diff-chip fixed">−{diff.resolvedIssues.length} fixed</span>
          <span className="diff-chip same">{diff.persistingIssues.length} same</span>
        </div>
        {savedLabel && <span className="baseline-time">vs {savedLabel}</span>}
      </div>
      <div className="baseline-actions">
        <button
          type="button"
          className={`mini-btn${onlyNew ? ' toggle-on' : ''}`}
          aria-pressed={onlyNew}
          onClick={onToggleOnlyNew}
          disabled={!hasNew && !onlyNew}
        >
          {onlyNew ? 'Showing New Only' : 'Only New'}
        </button>
        <div className="baseline-right">
          <button type="button" className="mini-btn" onClick={onSaveBaseline}>
            Update
          </button>
          <button type="button" className="mini-btn" onClick={onClearBaseline}>
            Clear
          </button>
        </div>
      </div>
    </section>
  );
}
