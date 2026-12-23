export {
  blendColors,
  contrastRatio,
  formatColor,
  parseColor,
  relativeLuminance,
  resolveEffectiveBackground,
} from './color';
export {
  buildIssueFingerprint,
  diffReports,
  normalizeBaselineKey,
  type DiffResult,
} from './diff';
export { formatAllIssuesContext, formatIssueContext } from './formatContext';
export { DEFAULT_RULES } from './rules';
export { scanDocument } from './scanner';
export {
  RULE_LABELS,
  SEVERITY_ORDER,
  type GuardRule,
  type Issue,
  type RectInfo,
  type RuleContext,
  type RuleId,
  type ScanOptions,
  type ScanReport,
  type ScanSummary,
  type Severity,
  type SurfaceNotice,
  type ViewportInfo,
} from './types';
