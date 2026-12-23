import { OVERLAY_ROOT_ID } from '../core/domUtils';
import type { Severity } from '../core/types';
import type { HighlightItem } from '../shared/messages';

const SEVERITY_STYLES: Record<Severity, { border: string; fill: string; tagBg: string }> = {
  high: {
    border: '#dc2626',
    fill: 'rgba(220, 38, 38, 0.14)',
    tagBg: '#b91c1c',
  },
  medium: {
    border: '#d97706',
    fill: 'rgba(217, 119, 6, 0.14)',
    tagBg: '#b45309',
  },
  low: {
    border: '#2563eb',
    fill: 'rgba(37, 99, 235, 0.12)',
    tagBg: '#1d4ed8',
  },
};

let activeItems: HighlightItem[] = [];
let activeElements: Array<{ el: Element; item: HighlightItem }> = [];
let listenersBound = false;
let rafId: number | null = null;

function getOrCreateContainer(): ShadowRoot {
  let host = document.getElementById(OVERLAY_ROOT_ID);
  if (!host) {
    host = document.createElement('div');
    host.id = OVERLAY_ROOT_ID;
    host.style.position = 'fixed';
    host.style.inset = '0';
    host.style.pointerEvents = 'none';
    host.style.zIndex = '2147483647';
    document.documentElement.appendChild(host);
  }

  const shadow = host.shadowRoot ?? host.attachShadow({ mode: 'open' });
  if (!shadow.querySelector('style')) {
    const style = document.createElement('style');
    style.textContent = `
      .layer {
        position: fixed;
        inset: 0;
        pointer-events: none;
        overflow: hidden;
      }
      .box {
        position: fixed;
        box-sizing: border-box;
        border-radius: 3px;
        pointer-events: none;
        transition: top 80ms ease-out, left 80ms ease-out, width 80ms ease-out, height 80ms ease-out;
      }
      .tag {
        position: absolute;
        left: -2px;
        top: -20px;
        max-width: 240px;
        padding: 2px 6px;
        border-radius: 3px;
        color: #f8fafc;
        font: 600 10px/1.4 ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
        letter-spacing: 0.02em;
      }
    `;
    shadow.appendChild(style);
    const layer = document.createElement('div');
    layer.className = 'layer';
    shadow.appendChild(layer);
  }

  return shadow;
}

function renderBoxes(): void {
  const host = document.getElementById(OVERLAY_ROOT_ID);
  if (!host?.shadowRoot) return;
  const layer = host.shadowRoot.querySelector('.layer');
  if (!layer) return;

  layer.textContent = '';

  for (const { el, item } of activeElements) {
    if (!el.isConnected) continue;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) continue;

    const palette = SEVERITY_STYLES[item.severity];
    const box = document.createElement('div');
    box.className = 'box';
    box.style.top = `${Math.round(rect.top) - 2}px`;
    box.style.left = `${Math.round(rect.left) - 2}px`;
    box.style.width = `${Math.round(rect.width) + 4}px`;
    box.style.height = `${Math.round(rect.height) + 4}px`;
    box.style.border = `2px solid ${palette.border}`;
    box.style.backgroundColor = palette.fill;

    const tag = document.createElement('div');
    tag.className = 'tag';
    tag.style.backgroundColor = palette.tagBg;
    if (rect.top < 24) {
      tag.style.top = `${Math.round(rect.height) + 4}px`;
    }
    tag.textContent = item.label;
    box.appendChild(tag);

    layer.appendChild(box);
  }
}

function scheduleReposition(): void {
  if (rafId !== null) return;
  rafId = window.requestAnimationFrame(() => {
    rafId = null;
    if (activeItems.length > 0) {
      renderBoxes();
    }
  });
}

function bindViewportListeners(): void {
  if (listenersBound) return;
  listenersBound = true;
  window.addEventListener('scroll', scheduleReposition, { passive: true, capture: true });
  window.addEventListener('resize', scheduleReposition, { passive: true });
}

export function highlightSingle(item: HighlightItem, scroll = false): boolean {
  let target: Element | null = null;
  try {
    target = document.querySelector(item.selector);
  } catch {
    return false;
  }
  if (!target) return false;

  getOrCreateContainer();
  bindViewportListeners();
  activeItems = [item];
  activeElements = [{ el: target, item }];

  if (scroll) {
    target.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
  }
  renderBoxes();
  return true;
}

export function highlightMany(items: HighlightItem[]): number {
  getOrCreateContainer();
  bindViewportListeners();

  const resolved: Array<{ el: Element; item: HighlightItem }> = [];
  for (const item of items) {
    try {
      const target = document.querySelector(item.selector);
      if (target) {
        resolved.push({ el: target, item });
      }
    } catch {
      // Skip invalid selector cleanly.
    }
  }

  activeItems = resolved.map((r) => r.item);
  activeElements = resolved;
  renderBoxes();
  return resolved.length;
}

export function clearHighlights(): void {
  activeItems = [];
  activeElements = [];
  const host = document.getElementById(OVERLAY_ROOT_ID);
  if (host) {
    host.remove();
  }
}
