import {
  buildSelector,
  isElementVisible,
  isLineClamped,
  makeIssueId,
  toRectInfo,
  truncateHtmlSnippet,
} from '../domUtils';
import type { GuardRule, Issue, RuleContext } from '../types';

const CLIPPING_VALUES = new Set(['hidden', 'clip']);
const TEXT_CLIP_TAGS = new Set(['button', 'a', 'h1', 'h2', 'h3', 'h4', 'p', 'span', 'label', 'li', 'td', 'th']);

export const overflowRule: GuardRule = {
  id: 'overflow',
  name: 'Overflow & Clipping',
  run(ctx: RuleContext): Issue[] {
    if (ctx.maxIssuesPerRule <= 0) return [];
    const issues: Issue[] = [];
    const docEl = ctx.doc.documentElement;
    const viewportW = ctx.viewport.width;

    const scrollWidthPx = Math.round(docEl.scrollWidth);
    const pageOverflowPx = scrollWidthPx - viewportW;
    if (pageOverflowPx > 1) {
      let culprit: Element | null = null;
      let maxRightOverflow = 0;

      if (ctx.doc.body) {
        for (const el of Array.from(ctx.doc.body.querySelectorAll('*'))) {
          if (!isElementVisible(el, ctx.win)) continue;
          const rect = el.getBoundingClientRect();
          const rightOverflow = rect.right - viewportW;
          if (rightOverflow > maxRightOverflow) {
            maxRightOverflow = rightOverflow;
            culprit = el;
          }
        }
      }

      const targetEl = culprit ?? ctx.doc.body ?? docEl;
      const selector = buildSelector(targetEl);
      issues.push({
        id: makeIssueId('overflow', issues.length, `page:${selector}`),
        ruleId: 'overflow',
        severity: pageOverflowPx >= 20 ? 'high' : 'medium',
        title: 'Horizontal page overflow',
        summary: `Page content is ${pageOverflowPx}px wider than the ${viewportW}px viewport (scrollWidth: ${scrollWidthPx}px).`,
        selector,
        htmlSnippet: truncateHtmlSnippet(targetEl),
        metrics: {
          overflowPx: pageOverflowPx,
          scrollWidthPx,
          viewportWidthPx: viewportW,
          culpritRightOverflowPx: Math.round(maxRightOverflow),
        },
        fixDirection:
          'Check fixed pixel widths, unbreakable long words/URLs, or wide tables/images on the offending element. Prefer max-width: 100%, min-width: 0 on flex/grid children, or overflow-x: auto for tables.',
        rect: culprit ? toRectInfo(culprit.getBoundingClientRect()) : null,
      });
    }

    if (!ctx.doc.body) return issues;

    for (const el of Array.from(ctx.doc.body.querySelectorAll('*'))) {
      if (issues.length >= ctx.maxIssuesPerRule) break;
      if (!isElementVisible(el, ctx.win)) continue;

      const style = ctx.win.getComputedStyle(el);
      const clipsX = CLIPPING_VALUES.has(style.overflowX);
      const clipsY = CLIPPING_VALUES.has(style.overflowY);
      if (!clipsX && !clipsY) continue;

      const rect = el.getBoundingClientRect();
      if (rect.width < 12 || rect.height < 12) continue;

      const tag = el.tagName.toLowerCase();
      const hasTextContent = (el.textContent?.trim().length ?? 0) > 0;
      const isTextOrControl = TEXT_CLIP_TAGS.has(tag) || el.getAttribute('role') === 'button';

      // Skip deliberate single-line ellipsis and multi-line CSS line-clamp patterns.
      const isEllipsis = style.textOverflow === 'ellipsis' && style.whiteSpace === 'nowrap';
      const isClamped = isLineClamped(el, ctx.win);

      const scrollWidthPx = Math.round(el.scrollWidth);
      const clientWidthPx = Math.round(el.clientWidth);
      const scrollHeightPx = Math.round(el.scrollHeight);
      const clientHeightPx = Math.round(el.clientHeight);
      const horizClipPx = clipsX ? scrollWidthPx - clientWidthPx : 0;
      const vertClipPx = clipsY ? scrollHeightPx - clientHeightPx : 0;

      if (horizClipPx > 3 && hasTextContent && !isEllipsis && !isClamped && (isTextOrControl || horizClipPx > 12)) {
        const selector = buildSelector(el);
        issues.push({
          id: makeIssueId('overflow', issues.length, `clipx:${selector}`),
          ruleId: 'overflow',
          severity: isTextOrControl ? 'high' : 'medium',
          title: 'Horizontally clipped content',
          summary: `<${tag}> overflows its container width by ${horizClipPx}px with overflow-x: ${style.overflowX}.`,
          selector,
          htmlSnippet: truncateHtmlSnippet(el),
          metrics: {
            clippedPx: horizClipPx,
            scrollWidthPx,
            clientWidthPx,
            overflowX: style.overflowX,
          },
          fixDirection:
            'Allow text wrapping, increase container width, or explicitly opt into text-overflow: ellipsis with a full-text title/tooltip if truncation is intentional.',
          rect: toRectInfo(rect),
        });
      } else if (vertClipPx > 4 && hasTextContent && isTextOrControl && !isClamped) {
        const selector = buildSelector(el);
        issues.push({
          id: makeIssueId('overflow', issues.length, `clipy:${selector}`),
          ruleId: 'overflow',
          severity: 'medium',
          title: 'Vertically clipped text',
          summary: `<${tag}> overflows its container height by ${vertClipPx}px with overflow-y: ${style.overflowY}.`,
          selector,
          htmlSnippet: truncateHtmlSnippet(el),
          metrics: {
            clippedPx: vertClipPx,
            scrollHeightPx,
            clientHeightPx,
            overflowY: style.overflowY,
          },
          fixDirection:
            'Replace fixed height with min-height or adjust line-height/padding so text is not cut off vertically.',
          rect: toRectInfo(rect),
        });
      }
    }

    return issues;
  },
};
