import {
  buildSelector,
  getClippedVisibleRect,
  hasDirectText,
  isElementVisible,
  isInIntentionalOverlay,
  isVisuallyHidden,
  makeIssueId,
  rectsOverlap,
  toRectInfo,
  truncateHtmlSnippet,
} from '../domUtils';
import type { GuardRule, Issue, RuleContext } from '../types';

const INTERACTIVE_TAGS = new Set(['a', 'button', 'input', 'select', 'textarea']);
const MAX_CANDIDATES = 220;

interface Candidate {
  el: Element;
  rect: DOMRect;
  area: number;
  label: string;
  isInline: boolean;
  blockParent: Element | null;
  floatRoot: Element | null;
}

function getNearestFloatRoot(el: Element, win: Window): Element | null {
  let current: Element | null = el;
  while (current && current.tagName.toLowerCase() !== 'body') {
    const floatVal = win.getComputedStyle(current).float;
    if (floatVal === 'left' || floatVal === 'right') {
      return current;
    }
    current = current.parentElement;
  }
  return null;
}

function getNearestBlockContainer(el: Element, win: Window): Element | null {
  let current = el.parentElement;
  while (current) {
    const display = win.getComputedStyle(current).display;
    if (display !== 'inline' && display !== 'contents') {
      return current;
    }
    current = current.parentElement;
  }
  return null;
}

function isCollisionCandidate(el: Element): boolean {
  const tag = el.tagName.toLowerCase();
  if (INTERACTIVE_TAGS.has(tag)) return true;
  if (el.getAttribute('role') === 'button' || el.getAttribute('role') === 'link') return true;
  return hasDirectText(el);
}

function getReadableLabel(el: Element): string {
  const text = (el.textContent ?? '').replace(/\s+/g, ' ').trim();
  if (text.length > 0) {
    return text.length > 42 ? `${text.slice(0, 39)}...` : text;
  }
  return el.tagName.toLowerCase();
}

export const collisionRule: GuardRule = {
  id: 'collision',
  name: 'Collision / Overlap',
  run(ctx: RuleContext): Issue[] {
    const all = ctx.doc.body ? Array.from(ctx.doc.body.querySelectorAll('*')) : [];
    const candidates: Candidate[] = [];

    for (const el of all) {
      if (candidates.length >= MAX_CANDIDATES) break;
      if (!isCollisionCandidate(el)) continue;
      if (!isElementVisible(el, ctx.win)) continue;
      if (isVisuallyHidden(el, ctx.win)) continue;
      if (isInIntentionalOverlay(el, ctx.win)) continue;

      const rect = getClippedVisibleRect(el, ctx.win);
      if (!rect || rect.width < 8 || rect.height < 8) continue;

      // Skip huge structural wrappers so inner text comparisons stay meaningful.
      if (rect.width > ctx.viewport.width * 0.92 && rect.height > ctx.viewport.height * 0.6) {
        continue;
      }

      const style = ctx.win.getComputedStyle(el);
      const isInline = style.display === 'inline' && style.position === 'static';

      candidates.push({
        el,
        rect,
        area: rect.width * rect.height,
        label: getReadableLabel(el),
        isInline,
        blockParent: isInline ? getNearestBlockContainer(el, ctx.win) : null,
        floatRoot: getNearestFloatRoot(el, ctx.win),
      });
    }

    const issues: Issue[] = [];
    const seenPairs = new Set<string>();

    for (let i = 0; i < candidates.length; i++) {
      if (issues.length >= ctx.maxIssuesPerRule) break;
      const a = candidates[i];

      for (let j = i + 1; j < candidates.length; j++) {
        if (issues.length >= ctx.maxIssuesPerRule) break;
        const b = candidates[j];

        // Quick vertical reject before containment/DOM checks.
        if (b.rect.top >= a.rect.bottom - 3 || a.rect.top >= b.rect.bottom - 3) {
          continue;
        }
        if (a.el.contains(b.el) || b.el.contains(a.el)) {
          continue;
        }
        // Two static inline spans wrapping inside the same block flow share
        // multi-line bounding boxes without visually overlapping each other.
        if (a.isInline && b.isInline && a.blockParent !== null && a.blockParent === b.blockParent) {
          continue;
        }
        // Normal-flow block boxes extend underneath CSS floats even though their
        // line boxes wrap cleanly around the float without visual overlap.
        if (a.floatRoot !== b.floatRoot && (a.floatRoot !== null || b.floatRoot !== null)) {
          continue;
        }

        const overlap = rectsOverlap(a.rect, b.rect, 4);
        if (!overlap) continue;

        const minArea = Math.min(a.area, b.area);
        const overlapRatio = minArea > 0 ? Math.min(1, overlap.area / minArea) : 0;
        if (overlapRatio < 0.12) continue;

        const selA = buildSelector(a.el);
        const selB = buildSelector(b.el);
        const pairKey = selA < selB ? `${selA}||${selB}` : `${selB}||${selA}`;
        if (seenPairs.has(pairKey)) continue;
        seenPairs.add(pairKey);

        const severity = overlapRatio >= 0.35 ? 'high' : 'medium';

        issues.push({
          id: makeIssueId('collision', issues.length, pairKey),
          ruleId: 'collision',
          severity,
          title: 'Overlapping elements detected',
          summary: `"${a.label}" overlaps "${b.label}" by ${overlap.width}×${overlap.height}px (${Math.round(overlapRatio * 100)}% of the smaller element).`,
          selector: selA,
          htmlSnippet: truncateHtmlSnippet(a.el),
          metrics: {
            overlapWidthPx: overlap.width,
            overlapHeightPx: overlap.height,
            overlapAreaPx2: overlap.area,
            overlapRatioPercent: Math.round(overlapRatio * 100),
            collidesWith: selB,
          },
          fixDirection:
            'Inspect flex/grid wrapping, negative margins, or absolute positioning offsets so both elements retain distinct layout boxes at this viewport width.',
          rect: toRectInfo(a.rect),
        });
      }
    }

    return issues;
  },
};
