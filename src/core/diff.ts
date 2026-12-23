import type { Issue, ScanReport } from './types';

export interface DiffResult {
  baselineKey: string;
  baselineSavedAt: string;
  baselineTotal: number;
  currentTotal: number;
  newIssues: Issue[];
  resolvedIssues: Issue[];
  persistingIssues: Issue[];
  newIssueIds: Set<string>;
}

/**
 * Normalizes a page URL to a stable baseline key (origin + pathname for HTTP/S,
 * pathname for file://) so query/hash changes don't orphan saved baselines.
 */
export function normalizeBaselineKey(rawUrl: string): string {
  if (!rawUrl) return 'unknown';
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol === 'file:') {
      return `file:${parsed.pathname}`;
    }
    return `${parsed.origin}${parsed.pathname}`;
  } catch {
    return rawUrl;
  }
}

/**
 * Builds a scan-stable fingerprint for an issue, independent of list index
 * and parenthetical numeric measurements that shift slightly between runs.
 */
export function buildIssueFingerprint(issue: Issue): string {
  const baseTitle = issue.title.replace(/\([^)]*\)/g, '').replace(/\s+/g, ' ').trim().toLowerCase();
  const collidesWith =
    typeof issue.metrics.collidesWith === 'string' ? `|${issue.metrics.collidesWith}` : '';
  return `${issue.ruleId}|${issue.selector}|${baseTitle}${collidesWith}`;
}

export function diffReports(baseline: ScanReport, current: ScanReport): DiffResult {
  const baselineCounts = new Map<string, Issue[]>();
  for (const issue of baseline.issues) {
    const fp = buildIssueFingerprint(issue);
    const list = baselineCounts.get(fp);
    if (list) {
      list.push(issue);
    } else {
      baselineCounts.set(fp, [issue]);
    }
  }

  const newIssues: Issue[] = [];
  const persistingIssues: Issue[] = [];
  const newIssueIds = new Set<string>();

  for (const issue of current.issues) {
    const fp = buildIssueFingerprint(issue);
    const bucket = baselineCounts.get(fp);
    if (bucket && bucket.length > 0) {
      bucket.pop();
      persistingIssues.push(issue);
    } else {
      newIssues.push(issue);
      newIssueIds.add(issue.id);
    }
  }

  const resolvedIssues: Issue[] = [];
  for (const remaining of baselineCounts.values()) {
    resolvedIssues.push(...remaining);
  }

  return {
    baselineKey: normalizeBaselineKey(current.url || baseline.url),
    baselineSavedAt: baseline.scannedAt,
    baselineTotal: baseline.summary.total,
    currentTotal: current.summary.total,
    newIssues,
    resolvedIssues,
    persistingIssues,
    newIssueIds,
  };
}
