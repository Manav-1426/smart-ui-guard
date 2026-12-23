import type { ScanSummary, Severity } from '../../core/types';

export type SeverityFilter = 'all' | Severity;

interface FilterBarProps {
  summary: ScanSummary;
  filter: SeverityFilter;
  onFilterChange: (next: SeverityFilter) => void;
  showAllHighlights: boolean;
  onToggleHighlights: () => void;
  copiedAll: boolean;
  onCopyAll: () => void;
  disabled: boolean;
}

export function FilterBar({
  summary,
  filter,
  onFilterChange,
  showAllHighlights,
  onToggleHighlights,
  copiedAll,
  onCopyAll,
  disabled,
}: FilterBarProps) {
  return (
    <div className="filter-bar">
      <div className="pills" role="group" aria-label="Filter by severity">
        <button
          type="button"
          className={`pill${filter === 'all' ? ' active' : ''}`}
          aria-pressed={filter === 'all'}
          onClick={() => onFilterChange('all')}
        >
          All {summary.total}
        </button>
        <button
          type="button"
          className={`pill${filter === 'high' ? ' active' : ''}`}
          aria-pressed={filter === 'high'}
          onClick={() => onFilterChange('high')}
        >
          <span className="pill-dot high" aria-hidden="true" />
          High {summary.high}
        </button>
        <button
          type="button"
          className={`pill${filter === 'medium' ? ' active' : ''}`}
          aria-pressed={filter === 'medium'}
          onClick={() => onFilterChange('medium')}
        >
          <span className="pill-dot medium" aria-hidden="true" />
          Med {summary.medium}
        </button>
        <button
          type="button"
          className={`pill${filter === 'low' ? ' active' : ''}`}
          aria-pressed={filter === 'low'}
          onClick={() => onFilterChange('low')}
        >
          <span className="pill-dot low" aria-hidden="true" />
          Low {summary.low}
        </button>
      </div>
      <div className="toolbar-actions">
        <button
          type="button"
          className={`tool-btn${showAllHighlights ? ' active' : ''}`}
          onClick={onToggleHighlights}
          disabled={disabled || summary.total === 0}
        >
          {showAllHighlights ? 'Hide Highlights' : 'Highlight All'}
        </button>
        <button
          type="button"
          className={`tool-btn${copiedAll ? ' copied' : ''}`}
          onClick={onCopyAll}
          disabled={disabled || summary.total === 0}
        >
          {copiedAll ? 'Copied Markdown' : 'Copy All Context'}
        </button>
      </div>
    </div>
  );
}
