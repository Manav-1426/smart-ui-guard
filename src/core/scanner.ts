import { DEFAULT_RULES } from './rules';
import {
  SEVERITY_ORDER,
  type Issue,
  type RuleContext,
  type ScanOptions,
  type ScanReport,
  type SurfaceNotice,
  type ViewportInfo,
} from './types';

function collectSurfaceNotices(doc: Document, win: Window, viewport: ViewportInfo): SurfaceNotice[] {
  const notices: SurfaceNotice[] = [];
  const contentType = doc.contentType?.toLowerCase() ?? '';

  if (
    contentType.includes('pdf') ||
    doc.querySelector('embed[type="application/pdf"], object[type="application/pdf"]')
  ) {
    notices.push({
      kind: 'pdf-embed',
      message:
        'This page embeds or renders a PDF viewer. DOM checks cover only the surrounding shell, not document pages.',
    });
  }

  const canvases = Array.from(doc.querySelectorAll('canvas'));
  const viewportArea = Math.max(1, viewport.width * viewport.height);
  const largeCanvas = canvases.some((canvas) => {
    const rect = canvas.getBoundingClientRect();
    return (rect.width * rect.height) / viewportArea >= 0.35;
  });
  if (largeCanvas) {
    notices.push({
      kind: 'canvas-heavy',
      message:
        'Large <canvas> surface detected (e.g., slide/design/chart viewer). Text or shapes drawn inside the canvas cannot be inspected via DOM rules.',
    });
  }

  let crossOriginIframes = 0;
  for (const iframe of Array.from(doc.querySelectorAll('iframe'))) {
    try {
      // Accessing contentDocument throws SecurityError for cross-origin frames.
      if (!iframe.contentDocument) {
        const src = iframe.getAttribute('src') ?? '';
        if (src && !src.startsWith('about:')) {
          crossOriginIframes += 1;
        }
      }
    } catch {
      crossOriginIframes += 1;
    }
  }

  if (crossOriginIframes > 0) {
    const noun = crossOriginIframes === 1 ? 'iframe' : 'iframes';
    notices.push({
      kind: 'cross-origin-iframe',
      message: `${crossOriginIframes} cross-origin ${noun} detected. Same-origin policy prevents inspecting content inside embedded third-party frames.`,
    });
  }

  // Note: detect narrow mobile emulation cleanly without trusting UA strings alone.
  void win;
  return notices;
}

export function scanDocument(
  doc: Document = document,
  win: Window = window,
  options: ScanOptions = {},
): ScanReport {
  const startedAt = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const docEl = doc.documentElement;

  const viewport: ViewportInfo = {
    width: Math.round(win.innerWidth || docEl.clientWidth || 0),
    height: Math.round(win.innerHeight || docEl.clientHeight || 0),
    devicePixelRatio: Math.round((win.devicePixelRatio || 1) * 100) / 100,
    scrollWidth: Math.round(docEl.scrollWidth || 0),
    scrollHeight: Math.round(docEl.scrollHeight || 0),
    scrollX: Math.round(win.scrollX || 0),
    scrollY: Math.round(win.scrollY || 0),
  };

  const ctx: RuleContext = {
    doc,
    win,
    viewport,
    isMobile: viewport.width > 0 && viewport.width <= 640,
    maxIssuesPerRule: options.maxIssuesPerRule ?? 25,
    includeLowContrastAAA: options.includeLowContrastAAA ?? false,
  };

  const issues: Issue[] = [];
  for (const rule of DEFAULT_RULES) {
    const ruleIssues = rule.run(ctx);
    issues.push(...ruleIssues);
  }

  issues.sort((a, b) => {
    const sevDiff = SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity];
    if (sevDiff !== 0) return sevDiff;
    return a.ruleId.localeCompare(b.ruleId);
  });

  const summary = {
    total: issues.length,
    high: issues.filter((i) => i.severity === 'high').length,
    medium: issues.filter((i) => i.severity === 'medium').length,
    low: issues.filter((i) => i.severity === 'low').length,
  };

  const notices = collectSurfaceNotices(doc, win, viewport);
  const finishedAt = typeof performance !== 'undefined' ? performance.now() : Date.now();

  return {
    url: win.location?.href ?? doc.URL ?? '',
    title: doc.title ?? '',
    scannedAt: new Date().toISOString(),
    durationMs: Math.max(0, Math.round(finishedAt - startedAt)),
    viewport,
    summary,
    issues,
    notices,
  };
}
