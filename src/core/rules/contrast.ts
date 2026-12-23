import {
  contrastRatio,
  formatColor,
  parseColor,
  resolveEffectiveBackground,
} from '../color';
import {
  buildSelector,
  hasDirectText,
  isElementVisible,
  makeIssueId,
  toRectInfo,
  truncateHtmlSnippet,
} from '../domUtils';
import type { GuardRule, Issue, RuleContext } from '../types';

function isLargeText(fontSizePx: number, fontWeightRaw: string): boolean {
  const numericWeight =
    fontWeightRaw === 'bold'
      ? 700
      : fontWeightRaw === 'normal'
        ? 400
        : Number.parseInt(fontWeightRaw, 10) || 400;
  return fontSizePx >= 24 || (fontSizePx >= 18.66 && numericWeight >= 700);
}

export const contrastRule: GuardRule = {
  id: 'contrast',
  name: 'Contrast Regression',
  run(ctx: RuleContext): Issue[] {
    if (!ctx.doc.body) return [];

    const issues: Issue[] = [];
    const seen = new Set<string>();

    for (const el of Array.from(ctx.doc.body.querySelectorAll('*'))) {
      if (issues.length >= ctx.maxIssuesPerRule) break;
      if (!hasDirectText(el)) continue;
      if (!isElementVisible(el, ctx.win)) continue;

      const style = ctx.win.getComputedStyle(el);
      const fg = parseColor(style.color);
      if (!fg) continue;

      const bgInfo = resolveEffectiveBackground(el, ctx.win);
      // Skip elements painted over background images/gradients unless contrast is unresolvable;
      // DOM-only checks cannot sample rendered image pixels accurately.
      if (bgInfo.hasBackgroundImage) continue;

      const ratio = contrastRatio(fg, bgInfo.color);
      const fontSizePx = Number.parseFloat(style.fontSize) || 16;
      const large = isLargeText(fontSizePx, style.fontWeight);
      const aaThreshold = large ? 3.0 : 4.5;
      const aaaThreshold = large ? 4.5 : 7.0;

      const failsAA = ratio < aaThreshold;
      const failsAAAOnly = !failsAA && ctx.includeLowContrastAAA && ratio < aaaThreshold;
      if (!failsAA && !failsAAAOnly) continue;

      const selector = buildSelector(el);
      if (seen.has(selector)) continue;
      seen.add(selector);

      // Floor to 2 decimals so a failing ratio (e.g. 4.496) never displays as 4.5.
      const displayRatio = Math.floor(ratio * 100) / 100;
      const severity = ratio < 2.8 ? 'high' : failsAA ? 'medium' : 'low';
      const targetLevel = failsAA ? 'AA' : 'AAA';
      const required = failsAA ? aaThreshold : aaaThreshold;

      const sampleText = (el.textContent ?? '').replace(/\s+/g, ' ').trim();
      const snippetText = sampleText.length > 36 ? `${sampleText.slice(0, 33)}...` : sampleText;

      issues.push({
        id: makeIssueId('contrast', issues.length, selector),
        ruleId: 'contrast',
        severity,
        title: `Low text contrast (${displayRatio}:1, WCAG ${targetLevel})`,
        summary: `"${snippetText}" has ${displayRatio}:1 contrast against ${formatColor(bgInfo.color)} (needs ≥ ${required}:1 for ${large ? 'large' : 'normal'} text).`,
        selector,
        htmlSnippet: truncateHtmlSnippet(el),
        metrics: {
          contrastRatio: displayRatio,
          requiredRatio: required,
          wcagLevel: targetLevel,
          foreground: formatColor(fg),
          background: formatColor(bgInfo.color),
          fontSizePx: Math.round(fontSizePx * 10) / 10,
          assumedCanvasWhite: bgInfo.isAssumedCanvasDefault ? 'yes' : 'no',
        },
        fixDirection:
          `Darken or lighten the text color (${formatColor(fg)}) or adjust the background (${formatColor(bgInfo.color)}) until contrast reaches at least ${required}:1.`,
        rect: toRectInfo(el.getBoundingClientRect()),
      });
    }

    return issues;
  },
};
