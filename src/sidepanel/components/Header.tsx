import type { ScanReport } from '../../core/types';

interface HeaderProps {
  url: string;
  report: ScanReport | null;
  scanning: boolean;
  fullScanning: boolean;
  onScan: () => void;
  onFullScan: () => void;
}

function displayHost(rawUrl: string): string {
  if (!rawUrl) return 'No active tab';
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol === 'file:') {
      return `file://${parsed.pathname.split('/').pop() || 'local file'}`;
    }
    return `${parsed.host}${parsed.pathname === '/' ? '' : parsed.pathname}`;
  } catch {
    return rawUrl;
  }
}

export function Header({
  url,
  report,
  scanning,
  fullScanning,
  onScan,
  onFullScan,
}: HeaderProps) {
  return (
    <header className="header">
      <div className="header-top">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true">
            <svg width="14" height="14" viewBox="0 0 16 16" fill="none">
              <rect x="2.25" y="2.25" width="11.5" height="11.5" rx="2" stroke="#F8FAFC" strokeWidth="1.5" />
              <circle cx="11.5" cy="4.5" r="2" fill="#10B981" />
              <rect x="4.5" y="8.25" width="7" height="1.5" rx="0.75" fill="#F59E0B" />
            </svg>
          </span>
          <h1 className="brand-name">Smart UI Guard</h1>
        </div>
        <div className="header-actions">
          <button
            type="button"
            className="scan-btn-secondary"
            onClick={onFullScan}
            disabled={scanning}
            title="Scroll down to hydrate lazy content, restore scroll position, then scan"
          >
            {fullScanning ? 'Hydrating…' : 'Full Scan'}
          </button>
          <button
            type="button"
            className="scan-btn"
            onClick={onScan}
            disabled={scanning}
          >
            {scanning && !fullScanning ? 'Scanning…' : 'Scan Page'}
          </button>
        </div>
      </div>
      <div className="header-meta">
        <span className="meta-url" title={url}>
          {displayHost(url)}
        </span>
        {report && (
          <span className="meta-stats">
            {report.viewport.width}×{report.viewport.height} · {report.durationMs}ms
          </span>
        )}
      </div>
    </header>
  );
}
