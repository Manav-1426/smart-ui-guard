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

  while (current && current.nodeType === 1 && depth < 8) {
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
  const roundedW = Math.round(width);
  const roundedH = Math.round(height);
  return {
    width: roundedW,
    height: roundedH,
    area: roundedW * roundedH,
  };
}

export function isVisuallyHidden(el: Element, win: Window): boolean {
  const style = win.getComputedStyle(el);
  if (style.clip && style.clip !== 'auto') {
    const match = style.clip.match(/rect\(\s*([\d.]+)px[,\s]+([\d.]+)px[,\s]+([\d.]+)px[,\s]+([\d.]+)px\s*\)/i);
    if (match) {
      const top = Number(match[1]);
      const right = Number(match[2]);
      const bottom = Number(match[3]);
      const left = Number(match[4]);
      if (right - left <= 1 || bottom - top <= 1) return true;
    }
  }
  if (style.clipPath && /inset\(\s*50%/i.test(style.clipPath)) {
    return true;
  }
  const rect = el.getBoundingClientRect();
  const clipsOverflow =
    style.overflow === 'hidden' ||
    style.overflow === 'clip' ||
    (style.overflowX === 'hidden' && style.overflowY === 'hidden');
  return clipsOverflow && rect.width <= 2 && rect.height <= 2;
}

const OVERFLOW_CLIP_MODES = new Set(['hidden', 'clip', 'scroll', 'auto']);

/**
 * Intersects an element's layout rect with all clipping ancestor boxes
 * so line-clamped or scrolled-out descendants don't appear to collide visually.
 */
export function getClippedVisibleRect(el: Element, win: Window): DOMRect | null {
  const raw = el.getBoundingClientRect();
  if (raw.width <= 0 || raw.height <= 0) return null;

  let left = raw.left;
  let top = raw.top;
  let right = raw.right;
  let bottom = raw.bottom;

  let parent = el.parentElement;
  while (parent && parent.tagName.toLowerCase() !== 'html') {
    const style = win.getComputedStyle(parent);
    const clipsAll = OVERFLOW_CLIP_MODES.has(style.overflow);
    const clipsX = clipsAll || OVERFLOW_CLIP_MODES.has(style.overflowX);
    const clipsY = clipsAll || OVERFLOW_CLIP_MODES.has(style.overflowY);

    if (clipsX || clipsY) {
      const pRect = parent.getBoundingClientRect();
      if (clipsX) {
        left = Math.max(left, pRect.left);
        right = Math.min(right, pRect.right);
      }
      if (clipsY) {
        top = Math.max(top, pRect.top);
        bottom = Math.min(bottom, pRect.bottom);
      }
      if (right - left <= 0 || bottom - top <= 0) {
        return null;
      }
    }
    parent = parent.parentElement;
  }

  const width = right - left;
  const height = bottom - top;
  if (width <= 0 || height <= 0) return null;

  return {
    x: left,
    y: top,
    left,
    top,
    right,
    bottom,
    width,
    height,
    toJSON: () => ({ x: left, y: top, left, top, right, bottom, width, height }),
  };
}

export function isLineClamped(el: Element, win: Window): boolean {
  const candidates: Element[] = [el];
  if (el.firstElementChild) {
    candidates.push(el.firstElementChild);
  }
  for (const node of candidates) {
    const style = win.getComputedStyle(node);
    const webkitClamp = style.getPropertyValue('-webkit-line-clamp').trim();
    const standardClamp = style.getPropertyValue('line-clamp').trim();
    if (
      (webkitClamp && webkitClamp !== 'none' && Number.parseInt(webkitClamp, 10) > 0) ||
      (standardClamp && standardClamp !== 'none' && Number.parseInt(standardClamp, 10) > 0)
    ) {
      return true;
    }
  }
  return false;
}

export function getEffectiveHitRect(el: Element, win: Window): DOMRect {
  const own = el.getBoundingClientRect();
  const display = win.getComputedStyle(el).display;
  if (display !== 'inline' && own.width >= 24 && own.height >= 24) {
    return own;
  }

  let left = own.left;
  let top = own.top;
  let right = own.right;
  let bottom = own.bottom;

  const queue: Element[] = Array.from(el.children);
  let head = 0;
  let visited = 0;

  while (head < queue.length && visited < 40) {
    const child = queue[head++];
    visited += 1;

    const cStyle = win.getComputedStyle(child);
    if (cStyle.display === 'none') {
      continue;
    }

    const isNonHitBox =
      cStyle.visibility === 'hidden' ||
      cStyle.visibility === 'collapse' ||
      cStyle.pointerEvents === 'none';
    if (!isNonHitBox) {
      const cRect = child.getBoundingClientRect();
      if (cRect.width > 0 && cRect.height > 0) {
        left = Math.min(left, cRect.left);
        top = Math.min(top, cRect.top);
        right = Math.max(right, cRect.right);
        bottom = Math.max(bottom, cRect.bottom);
      }
    }

    for (const nested of Array.from(child.children)) {
      queue.push(nested);
    }
    if (child.shadowRoot) {
      for (const shadowChild of Array.from(child.shadowRoot.children)) {
        queue.push(shadowChild);
      }
    }
  }

  const width = right - left;
  const height = bottom - top;
  return {
    x: left,
    y: top,
    left,
    top,
    right,
    bottom,
    width,
    height,
    toJSON: () => ({ x: left, y: top, left, top, right, bottom, width, height }),
  };
}

export function makeIssueId(ruleId: string, index: number, selector: string): string {
  let hash = 0;
  for (let i = 0; i < selector.length; i++) {
    hash = (hash * 31 + selector.charCodeAt(i)) | 0;
  }
  return `${ruleId}-${index}-${Math.abs(hash).toString(36)}`;
}
