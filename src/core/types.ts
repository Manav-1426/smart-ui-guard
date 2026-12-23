export type Severity = 'high' | 'medium' | 'low';

export type RuleId =
  | 'collision'
  | 'overflow'
  | 'contrast'
  | 'touch-target'
  | 'media-a11y';

export interface RectInfo {
  top: number;
  left: number;
  width: number;
  height: number;
}

export interface Issue {
  id: string;
  ruleId: RuleId;
  severity: Severity;
  title: string;
  summary: string;
  selector: string;
  htmlSnippet: string;
  metrics: Record<string, string | number>;
  fixDirection: string;
  rect: RectInfo | null;
}

export interface ViewportInfo {
  width: number;
  height: number;
  devicePixelRatio: number;
  scrollWidth: number;
  scrollHeight: number;
  scrollX?: number;
  scrollY?: number;
}

export interface SurfaceNotice {
  kind: 'canvas-heavy' | 'pdf-embed' | 'cross-origin-iframe';
  message: string;
}

export interface ScanSummary {
  total: number;
  high: number;
  medium: number;
  low: number;
}

export interface ScanReport {
  url: string;
  title: string;
  scannedAt: string;
  durationMs: number;
  viewport: ViewportInfo;
  summary: ScanSummary;
  issues: Issue[];
  notices: SurfaceNotice[];
}

export interface ScanOptions {
  maxIssuesPerRule?: number;
  includeLowContrastAAA?: boolean;
}

export interface RuleContext {
  doc: Document;
  win: Window;
  viewport: ViewportInfo;
  isMobile: boolean;
  maxIssuesPerRule: number;
  includeLowContrastAAA: boolean;
}

export interface GuardRule {
  id: RuleId;
  name: string;
  run: (ctx: RuleContext) => Issue[];
}

export const RULE_LABELS: Record<RuleId, string> = {
  collision: 'Collision / Overlap',
  overflow: 'Overflow & Clipping',
  contrast: 'Contrast Regression',
  'touch-target': 'Touch / Click Target',
  'media-a11y': 'Media & Basic A11y',
};

export const SEVERITY_ORDER: Record<Severity, number> = {
  high: 0,
  medium: 1,
  low: 2,
};
