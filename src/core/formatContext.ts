import { RULE_LABELS, type Issue, type ScanReport } from './types';

function formatMetricsLines(metrics: Record<string, string | number>): string[] {
  return Object.entries(metrics).map(([key, value]) => `- **${key}:** \`${value}\``);
}

function formatIssueBody(issue: Issue, index?: number): string {
  const heading =
    index !== undefined
      ? `### ${index + 1}. [${issue.severity.toUpperCase()}] ${issue.title}`
      : `## [${issue.severity.toUpperCase()}] ${issue.title}`;

  const lines: string[] = [
    heading,
    `- **Rule:** ${RULE_LABELS[issue.ruleId]} (\`${issue.ruleId}\`)`,
    `- **Selector:** \`${issue.selector}\``,
    `- **Summary:** ${issue.summary}`,
  ];

  if (issue.rect) {
    lines.push(
      `- **Bounds:** \`top=${issue.rect.top}px, left=${issue.rect.left}px, ${issue.rect.width}×${issue.rect.height}px\``,
    );
  }

  const metricLines = formatMetricsLines(issue.metrics);
  if (metricLines.length > 0) {
    lines.push('- **Measurements:**');
    for (const m of metricLines) {
      lines.push(`  ${m}`);
    }
  }

  lines.push('');
  lines.push('**HTML snippet**');
  lines.push('```html');
  lines.push(issue.htmlSnippet);
  lines.push('```');
  lines.push('');
  lines.push(`**Fix direction:** ${issue.fixDirection}`);

  return lines.join('\n');
}

export function formatIssueContext(
  issue: Issue,
  report: Pick<ScanReport, 'url' | 'viewport' | 'scannedAt'>,
): string {
  const scrollPos =
    report.viewport.scrollY !== undefined ? ` · scrollY: \`${report.viewport.scrollY}px\`` : '';
  const header = [
    '# UI Regression Guard — Fix Context',
    `- **URL:** ${report.url || '(unknown)'}`,
    `- **Viewport:** \`${report.viewport.width}×${report.viewport.height}\` @ \`${report.viewport.devicePixelRatio}x\` (scroll: \`${report.viewport.scrollWidth}×${report.viewport.scrollHeight}\`${scrollPos})`,
    `- **Scanned:** ${report.scannedAt}`,
    '',
  ].join('\n');

  return `${header}${formatIssueBody(issue)}\n`;
}

export function formatAllIssuesContext(report: ScanReport): string {
  const scrollPos =
    report.viewport.scrollY !== undefined ? ` · scrollY: \`${report.viewport.scrollY}px\`` : '';
  const lines: string[] = [
    '# UI Regression Guard — Scan Report',
    `- **URL:** ${report.url || '(unknown)'}`,
    `- **Title:** ${report.title || '(untitled)'}`,
    `- **Viewport:** \`${report.viewport.width}×${report.viewport.height}\` @ \`${report.viewport.devicePixelRatio}x\` (scroll: \`${report.viewport.scrollWidth}×${report.viewport.scrollHeight}\`${scrollPos})`,
    `- **Summary:** ${report.summary.total} issue(s) — ${report.summary.high} High, ${report.summary.medium} Medium, ${report.summary.low} Low`,
    `- **Scan time:** ${report.durationMs}ms`,
    '',
  ];

  if (report.notices.length > 0) {
    lines.push('## Surface Notices');
    for (const notice of report.notices) {
      lines.push(`- **${notice.kind}:** ${notice.message}`);
    }
    lines.push('');
  }

  if (report.issues.length === 0) {
    lines.push('No DOM regressions detected by the 5 active rules.');
    return `${lines.join('\n')}\n`;
  }

  lines.push('## Detected Issues');
  lines.push('');
  for (let i = 0; i < report.issues.length; i++) {
    lines.push(formatIssueBody(report.issues[i], i));
    if (i < report.issues.length - 1) {
      lines.push('');
      lines.push('---');
      lines.push('');
    }
  }

  return `${lines.join('\n')}\n`;
}
