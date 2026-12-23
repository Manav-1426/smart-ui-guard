import { RULE_LABELS } from '../../core/types';

interface LoadingViewProps {
  message?: string;
}

export function LoadingView({ message = 'Scanning live DOM…' }: LoadingViewProps) {
  return (
    <div className="status-box" role="status" aria-live="polite">
      <div className="spinner" aria-hidden="true" />
      <p className="status-title">{message}</p>
      <p className="status-text">
        Evaluating collision, overflow, WCAG contrast, touch targets, and media/a11y rules.
      </p>
    </div>
  );
}

interface EmptyCleanViewProps {
  hasFilter: boolean;
  onClearFilter: () => void;
}

export function EmptyCleanView({ hasFilter, onClearFilter }: EmptyCleanViewProps) {
  if (hasFilter) {
    return (
      <div className="status-box">
        <p className="status-title">No issues match this severity filter</p>
        <p className="status-text">Switch back to All to inspect other findings on this page.</p>
        <button type="button" className="mini-btn" onClick={onClearFilter}>
          Show all issues
        </button>
      </div>
    );
  }

  return (
    <div className="status-box ok">
      <p className="status-title">No DOM issues detected</p>
      <p className="status-text">All 5 deterministic checks passed on the visible DOM:</p>
      <ul className="rule-checklist">
        {Object.values(RULE_LABELS).map((label) => (
          <li key={label}>{label}</li>
        ))}
      </ul>
    </div>
  );
}

interface ErrorViewProps {
  title: string;
  message: string;
  hint?: string;
  onRetry?: () => void;
}

export function ErrorView({ title, message, hint, onRetry }: ErrorViewProps) {
  return (
    <div className="status-box err" role="alert">
      <p className="status-title">{title}</p>
      <p className="status-text">{message}</p>
      {hint && <p className="status-text">{hint}</p>}
      {onRetry && (
        <button type="button" className="mini-btn" onClick={onRetry}>
          Retry Scan
        </button>
      )}
    </div>
  );
}
