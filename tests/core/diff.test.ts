import { describe, expect, it } from 'vitest';
import {
  buildIssueFingerprint,
  diffReports,
  normalizeBaselineKey,
} from '../../src/core/diff';
import type { Issue, ScanReport } from '../../src/core/types';

function makeIssue(overrides: Partial<Issue>): Issue {
  return {
    id: overrides.id ?? 'issue-0',
    ruleId: overrides.ruleId ?? 'contrast',
    severity: overrides.severity ?? 'medium',
    title: overrides.title ?? 'Low text contrast (3.2:1, WCAG AA)',
    summary: overrides.summary ?? 'Summary',
    selector: overrides.selector ?? '#card-title',
    htmlSnippet: overrides.htmlSnippet ?? '<h2 id="card-title">Hi</h2>',
    metrics: overrides.metrics ?? {},
    fixDirection: overrides.fixDirection ?? 'Darken text.',
    rect: overrides.rect ?? null,
  };
}

function makeReport(url: string, issues: Issue[], scannedAt = '2026-12-23T17:00:00.000Z'): ScanReport {
  return {
    url,
    title: 'Test Page',
    scannedAt,
    durationMs: 10,
    viewport: { width: 1280, height: 720, devicePixelRatio: 1, scrollWidth: 1280, scrollHeight: 720 },
    summary: {
      total: issues.length,
      high: issues.filter((i) => i.severity === 'high').length,
      medium: issues.filter((i) => i.severity === 'medium').length,
      low: issues.filter((i) => i.severity === 'low').length,
    },
    issues,
    notices: [],
  };
}

describe('baseline diff engine', () => {
  it('normalizes URLs by stripping query and hash noise', () => {
    expect(normalizeBaselineKey('https://example.com/pricing?utm=abc#top')).toBe(
      'https://example.com/pricing',
    );
    expect(normalizeBaselineKey('file:///C:/demo/index.html?v=2')).toBe(
      'file:/C:/demo/index.html',
    );
  });

  it('matches issues with identical rule and selector even when numeric measurements shift', () => {
    const a = makeIssue({ id: 'contrast-0-aaa', title: 'Low text contrast (3.2:1, WCAG AA)' });
    const b = makeIssue({ id: 'contrast-4-bbb', title: 'Low text contrast (2.8:1, WCAG AA)' });
    expect(buildIssueFingerprint(a)).toBe(buildIssueFingerprint(b));
  });

  it('computes new, resolved, and persisting issues accurately with duplicate handling', () => {
    const persisting = makeIssue({ id: 'a1', selector: '#old-contrast' });
    const fixed = makeIssue({ id: 'a2', ruleId: 'overflow', selector: '#wide', title: 'Horizontal page overflow' });
    const dup1 = makeIssue({ id: 'a3', ruleId: 'touch-target', selector: '.icon-btn', title: 'Small click target (18×18px)' });
    const dup2 = makeIssue({ id: 'a4', ruleId: 'touch-target', selector: '.icon-btn', title: 'Small click target (18×18px)' });

    const baseline = makeReport('http://localhost:5173/app?a=1', [persisting, fixed, dup1, dup2]);

    const persistingShifted = makeIssue({
      id: 'b1',
      selector: '#old-contrast',
      title: 'Low text contrast (2.9:1, WCAG AA)',
    });
    const dupRemaining = makeIssue({
      id: 'b2',
      ruleId: 'touch-target',
      selector: '.icon-btn',
      title: 'Small click target (18×18px)',
    });
    const regression = makeIssue({
      id: 'b3',
      ruleId: 'media-a11y',
      severity: 'high',
      selector: '#hero-img',
      title: 'Broken or empty image',
    });

    const current = makeReport('http://localhost:5173/app?b=2', [persistingShifted, dupRemaining, regression]);
    const diff = diffReports(baseline, current);

    expect(diff.baselineKey).toBe('http://localhost:5173/app');
    expect(diff.newIssues.map((i) => i.selector)).toEqual(['#hero-img']);
    expect(diff.resolvedIssues.map((i) => i.selector)).toEqual(['#wide', '.icon-btn']);
    expect(diff.persistingIssues).toHaveLength(2);
    expect(diff.newIssueIds.has('b3')).toBe(true);
    expect(diff.newIssueIds.has('b1')).toBe(false);
  });
});
