import { RULE_LABELS, type Issue } from '../../core/types';

interface IssueCardProps {
  issue: Issue;
  expanded: boolean;
  copied: boolean;
  isNew?: boolean;
  onToggleExpand: () => void;
  onHoverStart: () => void;
  onHoverEnd: () => void;
  onCopyFix: () => void;
}

export function IssueCard({
  issue,
  expanded,
  copied,
  isNew = false,
  onToggleExpand,
  onHoverStart,
  onHoverEnd,
  onCopyFix,
}: IssueCardProps) {
  return (
    <article
      className={`card sev-${issue.severity}${expanded ? ' selected' : ''}`}
      onMouseEnter={onHoverStart}
      onMouseLeave={onHoverEnd}
    >
      <button
        type="button"
        className="card-head"
        onClick={onToggleExpand}
        aria-expanded={expanded}
      >
        <div className="card-row">
          <span className="badge-group">
            <span className={`badge ${issue.severity}`}>{issue.severity}</span>
            {isNew && <span className="badge new-flag">New</span>}
          </span>
          <span className="rule-tag">{RULE_LABELS[issue.ruleId]}</span>
        </div>
        <h2 className="card-title">{issue.title}</h2>
        <p className="card-summary">{issue.summary}</p>
      </button>

      {expanded && (
        <div className="card-details">
          <div className="metrics-grid">
            {Object.entries(issue.metrics).map(([key, value]) => (
              <div key={key} className="metric-item">
                <span className="metric-key">{key}</span>
                <span className="metric-val">{String(value)}</span>
              </div>
            ))}
          </div>
          <pre className="snippet-box">{issue.htmlSnippet}</pre>
          <p className="fix-note">
            <strong>Fix direction:</strong> {issue.fixDirection}
          </p>
        </div>
      )}

      <div className="card-footer">
        <span className="selector-preview" title={issue.selector}>
          {issue.selector}
        </span>
        <button
          type="button"
          className={`mini-btn${copied ? ' copied' : ''}`}
          onClick={onCopyFix}
        >
          {copied ? 'Copied' : 'Copy Fix'}
        </button>
      </div>
    </article>
  );
}
