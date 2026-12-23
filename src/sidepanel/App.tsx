import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { diffReports } from '../core/diff';
import { formatAllIssuesContext, formatIssueContext } from '../core/formatContext';
import type { Issue, ScanReport } from '../core/types';
import { ensureContentScriptAndSend, ext } from '../shared/browser';
import {
  isRestrictedUrl,
  type ContentResponse,
  type HighlightItem,
  type TabChangedEvent,
} from '../shared/messages';
import { clearBaseline, loadBaseline, saveBaseline } from '../shared/storage';
import { BaselineBar } from './components/BaselineBar';
import { FilterBar, type SeverityFilter } from './components/FilterBar';
import { Header } from './components/Header';
import { IssueCard } from './components/IssueCard';
import { EmptyCleanView, ErrorView, LoadingView } from './components/StatusView';

type ViewState =
  | { kind: 'loading' }
  | { kind: 'restricted'; reason: string; hint?: string }
  | { kind: 'error'; message: string; hint?: string }
  | { kind: 'ready'; report: ScanReport };

const NOTICE_TITLES = {
  'canvas-heavy': 'Canvas Viewer Detected',
  'pdf-embed': 'PDF Viewer Detected',
  'cross-origin-iframe': 'Cross-Origin Frame Detected',
} as const;

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    textarea.remove();
    return ok;
  }
}

function toHighlightItem(issue: Issue): HighlightItem {
  return {
    selector: issue.selector,
    severity: issue.severity,
    label: `${issue.severity.toUpperCase()} · ${issue.ruleId}`,
  };
}

function getPinnedTabId(): number | null {
  try {
    const raw = new URLSearchParams(window.location.search).get('tabId');
    if (!raw) return null;
    const parsed = Number.parseInt(raw, 10);
    return Number.isInteger(parsed) && parsed >= 0 ? parsed : null;
  } catch {
    return null;
  }
}

export function App() {
  const pinnedTabIdRef = useRef<number | null>(getPinnedTabId());
  const [state, setState] = useState<ViewState>({ kind: 'loading' });
  const [activeUrl, setActiveUrl] = useState('');
  const [activeTabId, setActiveTabId] = useState<number | null>(null);
  const [filter, setFilter] = useState<SeverityFilter>('all');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [showAllHighlights, setShowAllHighlights] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [copiedAll, setCopiedAll] = useState(false);
  const [isFullScanning, setIsFullScanning] = useState(false);
  const [baseline, setBaseline] = useState<ScanReport | null>(null);
  const [baselineError, setBaselineError] = useState<string | null>(null);
  const [onlyNew, setOnlyNew] = useState(false);
  const copyTimerRef = useRef<number | null>(null);
  const scanGenRef = useRef(0);

  const runScan = useCallback(async (fullPage = false) => {
    const gen = ++scanGenRef.current;
    setState({ kind: 'loading' });
    setIsFullScanning(fullPage);
    setExpandedId(null);
    setShowAllHighlights(false);
    setBaselineError(null);
    let resolvedUrl = '';

    try {
      const pinnedTabId = pinnedTabIdRef.current;
      const tab =
        pinnedTabId !== null
          ? await ext.tabs.get(pinnedTabId)
          : (await ext.tabs.query({ active: true, currentWindow: true }))[0];
      if (gen !== scanGenRef.current) return;

      resolvedUrl = tab?.url ?? '';
      const tabId = tab?.id ?? null;
      setActiveUrl(resolvedUrl);
      setActiveTabId(tabId);

      const check = isRestrictedUrl(resolvedUrl);
      if (check.restricted) {
        setState({
          kind: 'restricted',
          reason: check.reason ?? 'This page cannot be inspected.',
          hint: resolvedUrl.startsWith('about:') || resolvedUrl.startsWith('chrome:')
            ? 'Try opening any localhost app, website, or local .html file.'
            : undefined,
        });
        return;
      }

      if (tabId === null) {
        setState({ kind: 'error', message: 'Could not find an active browser tab.' });
        return;
      }

      const response = await ensureContentScriptAndSend<ContentResponse>(tabId, {
        type: 'SUG_SCAN',
        fullPage,
      });
      if (gen !== scanGenRef.current) return;

      if (!response || !response.ok || !response.report) {
        setState({
          kind: 'error',
          message: response && !response.ok ? response.error : 'Scanner returned an empty response.',
        });
        return;
      }

      let storedBaseline: ScanReport | null = null;
      try {
        storedBaseline = await loadBaseline(response.report.url);
      } catch {
        // Keep the live scan visible even if baseline storage read fails.
        storedBaseline = null;
      }
      if (gen !== scanGenRef.current) return;

      setActiveUrl(response.report.url);
      setActiveTabId(tabId);
      setBaseline(storedBaseline);
      if (!storedBaseline) {
        setOnlyNew(false);
      }
      setState({ kind: 'ready', report: response.report });
    } catch (error) {
      if (gen !== scanGenRef.current) return;
      const raw = error instanceof Error ? error.message : 'Unable to scan this page.';
      const isFileUrl = resolvedUrl.startsWith('file://');
      setState({
        kind: 'error',
        message: raw,
        hint: isFileUrl
          ? 'Enable "Allow access to file URLs" for Smart UI Regression Guard in your browser extension settings, then retry.'
          : 'Reload the tab once if it was open before loading the extension.',
      });
    } finally {
      if (gen === scanGenRef.current) {
        setIsFullScanning(false);
      }
    }
  }, []);

  useEffect(() => {
    void runScan();
  }, []);

  useEffect(() => {
    if (pinnedTabIdRef.current !== null) return;
    const listener = (message: unknown) => {
      if (
        typeof message === 'object' &&
        message !== null &&
        (message as TabChangedEvent).type === 'SUG_TAB_CHANGED'
      ) {
        void runScan();
      }
    };
    ext.runtime.onMessage.addListener(listener);
    return () => {
      ext.runtime.onMessage.removeListener(listener);
    };
  }, [runScan]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const report = state.kind === 'ready' ? state.report : null;

  const diff = useMemo(() => {
    if (!report || !baseline) return null;
    return diffReports(baseline, report);
  }, [report, baseline]);

  const filteredIssues = useMemo(() => {
    if (!report) return [];
    let list = report.issues;
    if (onlyNew && diff) {
      list = list.filter((issue) => diff.newIssueIds.has(issue.id));
    }
    if (filter !== 'all') {
      list = list.filter((issue) => issue.severity === filter);
    }
    return list;
  }, [report, filter, onlyNew, diff]);

  const sendHighlight = useCallback(
    async (issue: Issue, scroll: boolean) => {
      if (activeTabId === null) return;
      try {
        await ext.tabs.sendMessage(activeTabId, {
          type: 'SUG_HIGHLIGHT',
          item: toHighlightItem(issue),
          scroll,
        });
      } catch {
        // Ignore transient disconnect when tab reloads.
      }
    },
    [activeTabId],
  );

  const clearHighlights = useCallback(async () => {
    if (activeTabId === null) return;
    try {
      await ext.tabs.sendMessage(activeTabId, { type: 'SUG_CLEAR_HIGHLIGHTS' });
    } catch {
      // Ignore if tab navigated away.
    }
  }, [activeTabId]);

  const handleHoverEnd = useCallback(() => {
    if (showAllHighlights && activeTabId !== null) {
      void ext.tabs.sendMessage(activeTabId, {
        type: 'SUG_HIGHLIGHT_ALL',
        items: filteredIssues.map(toHighlightItem),
      });
      return;
    }
    if (expandedId && report) {
      const selected = report.issues.find((i) => i.id === expandedId);
      if (selected) {
        void sendHighlight(selected, false);
        return;
      }
    }
    void clearHighlights();
  }, [showAllHighlights, activeTabId, filteredIssues, expandedId, report, sendHighlight, clearHighlights]);

  const handleToggleHighlights = useCallback(async () => {
    if (activeTabId === null) return;
    if (showAllHighlights) {
      setShowAllHighlights(false);
      await clearHighlights();
      return;
    }
    setShowAllHighlights(true);
    try {
      await ext.tabs.sendMessage(activeTabId, {
        type: 'SUG_HIGHLIGHT_ALL',
        items: filteredIssues.map(toHighlightItem),
      });
    } catch {
      setShowAllHighlights(false);
    }
  }, [activeTabId, showAllHighlights, filteredIssues, clearHighlights]);

  const handleCopySingle = useCallback(
    async (issue: Issue) => {
      if (!report) return;
      const md = formatIssueContext(issue, report);
      const ok = await copyText(md);
      if (ok) {
        setCopiedId(issue.id);
        setCopiedAll(false);
        if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
        copyTimerRef.current = window.setTimeout(() => setCopiedId(null), 1600);
      }
    },
    [report],
  );

  const handleCopyAll = useCallback(async () => {
    if (!report) return;
    const md = formatAllIssuesContext(report);
    const ok = await copyText(md);
    if (ok) {
      setCopiedAll(true);
      setCopiedId(null);
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = window.setTimeout(() => setCopiedAll(false), 1600);
    }
  }, [report]);

  const handleSaveBaseline = useCallback(async () => {
    if (!report) return;
    const gen = scanGenRef.current;
    setBaselineError(null);
    try {
      await saveBaseline(report);
      if (gen !== scanGenRef.current) return;
      setBaseline(report);
      setOnlyNew(false);
    } catch (error) {
      if (gen !== scanGenRef.current) return;
      const message = error instanceof Error ? error.message : 'Failed to save baseline.';
      setBaselineError(`Could not save baseline: ${message}`);
    }
  }, [report]);

  const handleClearBaseline = useCallback(async () => {
    if (!report) return;
    const gen = scanGenRef.current;
    setBaselineError(null);
    try {
      await clearBaseline(report.url);
      if (gen !== scanGenRef.current) return;
      setBaseline(null);
      setOnlyNew(false);
    } catch (error) {
      if (gen !== scanGenRef.current) return;
      const message = error instanceof Error ? error.message : 'Failed to clear baseline.';
      setBaselineError(`Could not clear baseline: ${message}`);
    }
  }, [report]);

  return (
    <div className="app">
      <Header
        url={report?.url ?? activeUrl}
        report={report}
        scanning={state.kind === 'loading'}
        fullScanning={state.kind === 'loading' && isFullScanning}
        onScan={() => void runScan(false)}
        onFullScan={() => void runScan(true)}
      />

      {report && (
        <BaselineBar
          diff={diff}
          onlyNew={onlyNew}
          onToggleOnlyNew={() => {
            setOnlyNew((prev) => !prev);
            setShowAllHighlights(false);
            void clearHighlights();
          }}
          onSaveBaseline={() => void handleSaveBaseline()}
          onClearBaseline={() => void handleClearBaseline()}
        />
      )}

      {report && (
        <FilterBar
          summary={report.summary}
          filter={filter}
          onFilterChange={(next) => {
            setFilter(next);
            setShowAllHighlights(false);
            void clearHighlights();
          }}
          showAllHighlights={showAllHighlights}
          onToggleHighlights={() => void handleToggleHighlights()}
          copiedAll={copiedAll}
          onCopyAll={() => void handleCopyAll()}
          disabled={false}
        />
      )}

      {report && baselineError && (
        <section className="notices" aria-live="polite">
          <div className="notice">
            <strong>Baseline Error</strong>
            {baselineError}
          </div>
        </section>
      )}

      {report && report.notices.length > 0 && (
        <section className="notices" aria-label="Surface limitations">
          {report.notices.map((notice) => (
            <div key={notice.kind} className="notice">
              <strong>{NOTICE_TITLES[notice.kind]}</strong>
              {notice.message}
            </div>
          ))}
        </section>
      )}

      <main className="content">
        {state.kind === 'loading' && (
          <LoadingView
            message={
              isFullScanning
                ? 'Scrolling & hydrating lazy content…'
                : 'Scanning live DOM…'
            }
          />
        )}

        {state.kind === 'restricted' && (
          <ErrorView
            title="Page cannot be scanned"
            message={state.reason}
            hint={state.hint}
          />
        )}

        {state.kind === 'error' && (
          <ErrorView
            title="Scan failed"
            message={state.message}
            hint={state.hint}
            onRetry={() => void runScan()}
          />
        )}

        {report && filteredIssues.length === 0 && (
          <EmptyCleanView
            hasFilter={(filter !== 'all' || onlyNew) && report.summary.total > 0}
            onClearFilter={() => {
              setFilter('all');
              setOnlyNew(false);
            }}
          />
        )}

        {report &&
          filteredIssues.map((issue) => (
            <IssueCard
              key={issue.id}
              issue={issue}
              expanded={expandedId === issue.id}
              copied={copiedId === issue.id}
              isNew={Boolean(diff?.newIssueIds.has(issue.id))}
              onToggleExpand={() => {
                const next = expandedId === issue.id ? null : issue.id;
                setExpandedId(next);
                if (next) {
                  void sendHighlight(issue, true);
                } else if (!showAllHighlights) {
                  void clearHighlights();
                }
              }}
              onHoverStart={() => void sendHighlight(issue, false)}
              onHoverEnd={handleHoverEnd}
              onCopyFix={() => void handleCopySingle(issue)}
            />
          ))}
      </main>

      <footer className="footer-hint">
        Hover an issue to highlight · Click to scroll &amp; inspect
      </footer>
    </div>
  );
}
