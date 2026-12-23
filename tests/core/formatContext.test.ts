import { describe, expect, it } from 'vitest';
import { formatAllIssuesContext, formatIssueContext } from '../../src/core/formatContext';
import type { Issue, ScanReport } from '../../src/core/types';

const sampleIssue: Issue = {
  id: 'contrast-0-abc',
  ruleId: 'contrast',
  severity: 'high',
  title: 'Low text contrast (2.1:1, WCAG AA)',
  summary: '"Muted" has 2.1:1 contrast against #ffffff (needs >= 4.5:1).',
  selector: '#muted-note',
  htmlSnippet: '<p id="muted-note" style="color: #b0b0b0">Muted</p>',
  metrics: {
    contrastRatio: 2.1,
    requiredRatio: 4.5,
    foreground: '#b0b0b0',
    background: '#ffffff',
  },
  fixDirection: 'Darken the text color until contrast reaches at least 4.5:1.',
  rect: { top: 120, left: 24, width: 180, height: 22 },
};

const sampleReport: ScanReport = {
  url: 'http://localhost:5173/dashboard',
  title: 'Dashboard',
  scannedAt: '2026-12-23T16:30:00.000Z',
  durationMs: 12,
  viewport: { width: 1280, height: 720, devicePixelRatio: 2, scrollWidth: 1280, scrollHeight: 900, scrollX: 0, scrollY: 240 },
  summary: { total: 1, high: 1, medium: 0, low: 0 },
  issues: [sampleIssue],
  notices: [
    { kind: 'canvas-heavy', message: 'Large <canvas> surface detected.' },
  ],
};

describe('formatContext Markdown exporter', () => {
  it('formats a single issue with URL, viewport, selector, snippet, and fix direction', () => {
    const md = formatIssueContext(sampleIssue, sampleReport);
    expect(md).toContain('# UI Regression Guard — Fix Context');
    expect(md).toContain('http://localhost:5173/dashboard');
    expect(md).toContain('1280×720');
    expect(md).toContain('scrollY: `240px`');
    expect(md).toContain('`#muted-note`');
    expect(md).toContain('```html');
    expect(md).toContain('contrastRatio:** `2.1`');
    expect(md).toContain('**Fix direction:**');
  });

  it('formats full report including summary and surface notices', () => {
    const md = formatAllIssuesContext(sampleReport);
    expect(md).toContain('# UI Regression Guard — Scan Report');
    expect(md).toContain('1 issue(s) — 1 High, 0 Medium, 0 Low');
    expect(md).toContain('## Surface Notices');
    expect(md).toContain('canvas-heavy');
    expect(md).toContain('### 1. [HIGH] Low text contrast');
  });
});
