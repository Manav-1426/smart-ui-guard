import type { RectInfo } from './types';

export const OVERLAY_ROOT_ID = 'smart-ui-guard-overlay-root';

export function isGuardElement(el: Element): boolean {
  return el.id === OVERLAY_ROOT_ID || Boolean(el.closest(`#${OVERLAY_ROOT_ID}`));
}

export function toRectInfo(rect: DOMRect): RectInfo {
  return {
    top: Math.round(rect.top),
    left: Math.round(rect.left),
    width: Math.round(rect.width),
    height: Math.round(rect.height),
  };
}

export function isElementVisible(el: Element, win: Window): boolean {
  if (isGuardElement(el)) return false;

  const tag = el.tagName.toLowerCase();
  if (tag === 'script' || tag === 'style' || tag === 'noscript' || tag === 'template' || tag === 'meta' || tag === 'link') {
    return false;
  }

  if (el instanceof HTMLElement && el.hidden) return false;
  if (el.getAttribute('aria-hidden') === 'true') return false;

  const style = win.getComputedStyle(el);
  if (style.display === 'none' || style.visibility === 'hidden' || style.visibility === 'collapse') {
    return false;
  }
  const opacity = Number.parseFloat(style.opacity || '1');
  if (Number.isFinite(opacity) && opacity <= 0.01) {
    return false;
  }

  const rect = el.getBoundingClientRect();
  return rect.width > 0 && rect.height > 0;
}

export function escapeCssIdentifier(value: string): string {
  if (typeof CSS !== 'undefined' && typeof CSS.escape === 'function') {
    return CSS.escape(value);
  }
  return value.replace(/[^a-zA-Z0-9_-]/g, (ch) => `\\${ch}`);
}

export function buildSelector(el: Element): string {
  const doc = el.ownerDocument;
  if (el.id) {
    const escapedId = `#${escapeCssIdentifier(el.id)}`;
    try {
      if (doc.querySelectorAll(escapedId).length === 1) {
        return escapedId;
      }
    } catch {
      // Fall through to structural path if selector engine rejects ID syntax.
    }
  }

  const parts: string[] = [];
  let current: Element | null = el;
  let depth = 0;

  while (current && current.nodeType === 1 && depth < 5) {
    const tag = current.tagName.toLowerCase();
    if (tag === 'html' || tag === 'body') {
      parts.unshift(tag);
      break;
    }

    if (current.id) {
      const escapedId = `#${escapeCssIdentifier(current.id)}`;
      try {
        if (doc.querySelectorAll(escapedId).length === 1) {
          parts.unshift(escapedId);
          break;
        }
      } catch {
        // Continue climbing.
      }
    }

    let segment = tag;
    const classList = Array.from(current.classList)
      .filter((cls) => cls.length > 0 && cls.length <= 32 && !cls.includes(':'))
      .slice(0, 2);

    if (classList.length > 0) {
      segment += classList.map((cls) => `.${escapeCssIdentifier(cls)}`).join('');
    }

    const parent = current.parentElement;
    if (parent) {
      const sameTagSiblings = Array.from(parent.children).filter(
        (child) => child.tagName === current?.tagName,
      );
      if (sameTagSiblings.length > 1) {
        const index = sameTagSiblings.indexOf(current) + 1;
        segment += `:nth-of-type(${index})`;
      }
    }

    parts.unshift(segment);
    const candidate = parts.join(' > ');
    try {
      if (doc.querySelectorAll(candidate).length === 1) {
        return candidate;
      }
    } catch {
      // Continue climbing for a valid selector.
    }

    current = current.parentElement;
    depth += 1;
  }

  return parts.join(' > ') || el.tagName.toLowerCase();
}

export function truncateHtmlSnippet(el: Element, maxLen = 180): string {
  const raw = el.outerHTML.replace(/\s+/g, ' ').trim();
  if (raw.length <= maxLen) return raw;
  return `${raw.slice(0, maxLen - 3)}...`;
}

export function hasDirectText(el: Element): boolean {
  for (const node of Array.from(el.childNodes)) {
    if (node.nodeType === 3 && (node.textContent?.trim().length ?? 0) > 0) {
      return true;
    }
  }
  return false;
}

const OVERLAY_ROLES = new Set(['dialog', 'alertdialog', 'menu', 'listbox', 'tooltip', 'combobox']);

export function isInIntentionalOverlay(el: Element, win: Window): boolean {
  let current: Element | null = el;
  while (current && current.tagName.toLowerCase() !== 'body') {
    const tag = current.tagName.toLowerCase();
    if (tag === 'dialog' && current.hasAttribute('open')) return true;

    const role = current.getAttribute('role')?.toLowerCase();
    if (role && OVERLAY_ROLES.has(role)) return true;
    if (current.getAttribute('aria-modal') === 'true') return true;

    const style = win.getComputedStyle(current);
    if (style.position === 'fixed' || style.position === 'sticky') {
      return true;
    }
    if (style.position === 'absolute') {
      const z = Number.parseInt(style.zIndex || '0', 10);
      if (Number.isFinite(z) && z >= 10) {
        return true;
      }
    }
    current = current.parentElement;
  }
  return false;
}

export interface OverlapResult {
  width: number;
  height: number;
  area: number;
}

export function rectsOverlap(a: DOMRect, b: DOMRect, minPx = 3): OverlapResult | null {
  const left = Math.max(a.left, b.left);
  const right = Math.min(a.right, b.right);
  const top = Math.max(a.top, b.top);
  const bottom = Math.min(a.bottom, b.bottom);
  const width = right - left;
  const height = bottom - top;

  if (width < minPx || height < minPx) {
    return null;
  }
  return {
    width: Math.round(width),
    height: Math.round(height),
    area: Math.round(width * height),
  };
}

export function makeIssueId(ruleId: string, index: number, selector: string): string {
  let hash = 0;
  for (let i = 0; i < selector.length; i++) {
    hash = (hash * 31 + selector.charCodeAt(i)) | 0;
  }
  return `${ruleId}-${index}-${Math.abs(hash).toString(36)}`;
}
