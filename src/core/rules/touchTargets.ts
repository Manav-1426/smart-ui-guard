import {
  buildSelector,
  getEffectiveHitRect,
  isElementVisible,
  isVisuallyHidden,
  makeIssueId,
  toRectInfo,
  truncateHtmlSnippet,
} from '../domUtils';
import type { GuardRule, Issue, RuleContext } from '../types';

const INTERACTIVE_SELECTOR = [
  'a[href]',
  'button',
  'input:not([type="hidden"])',
  'select',
  'textarea',
  '[role="button"]',
  '[role="link"]',
  '[role="checkbox"]',
  '[role="radio"]',
  '[role="tab"]',
  '[role="menuitem"]',
].join(',');

export const touchTargetsRule: GuardRule = {
  id: 'touch-target',
  name: 'Touch / Click Target',
  run(ctx: RuleContext): Issue[] {
    if (!ctx.doc.body) return [];

    const minSize = ctx.isMobile ? 44 : 24;
    const issues: Issue[] = [];
    const seen = new Set<string>();

    const elements = Array.from(ctx.doc.body.querySelectorAll(INTERACTIVE_SELECTOR));
    for (const el of elements) {
      if (issues.length >= ctx.maxIssuesPerRule) break;
      if (!isElementVisible(el, ctx.win)) continue;
      if (isVisuallyHidden(el, ctx.win)) continue;
      if (el instanceof HTMLButtonElement || el instanceof HTMLInputElement || el instanceof HTMLSelectElement) {
        if (el.disabled) continue;
      }

      const tag = el.tagName.toLowerCase();
      // Inline text links inside paragraphs are exempt from WCAG 2.2 Target Size AA.
      if (tag === 'a') {
        const display = ctx.win.getComputedStyle(el).display;
        const parentTag = el.parentElement?.tagName.toLowerCase();
        if (display === 'inline' && (parentTag === 'p' || parentTag === 'li' || parentTag === 'blockquote')) {
          continue;
        }
      }

      const rect = getEffectiveHitRect(el, ctx.win);
      if (rect.width >= minSize && rect.height >= minSize) continue;

      const formatDim = (value: number) =>
        value < minSize && Math.round(value) >= minSize
          ? Math.floor(value * 100) / 100
          : Math.round(value);
      const width = formatDim(rect.width);
      const height = formatDim(rect.height);

      const selector = buildSelector(el);
      if (seen.has(selector)) continue;
      seen.add(selector);

      const severeTiny = width < 16 || height < 16;
      const severity = severeTiny ? 'high' : ctx.isMobile ? 'medium' : 'low';

      issues.push({
        id: makeIssueId('touch-target', issues.length, selector),
        ruleId: 'touch-target',
        severity,
        title: `Small ${ctx.isMobile ? 'touch' : 'click'} target (${width}×${height}px)`,
        summary: `<${tag}> measures ${width}×${height}px, below the ${minSize}×${minSize}px ${ctx.isMobile ? 'mobile' : 'WCAG 2.2 AA desktop'} guideline.`,
        selector,
        htmlSnippet: truncateHtmlSnippet(el),
        metrics: {
          widthPx: width,
          heightPx: height,
          recommendedMinPx: minSize,
          mode: ctx.isMobile ? 'mobile' : 'desktop',
        },
        fixDirection: `Increase padding or set min-width/min-height to at least ${minSize}px (or wrap the control in a larger hit area) without cramping adjacent controls.`,
        rect: toRectInfo(rect),
      });
    }

    return issues;
  },
};
