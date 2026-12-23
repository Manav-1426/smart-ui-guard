import type { ScanReport, Severity } from '../core/types';

export interface HighlightItem {
  selector: string;
  severity: Severity;
  label: string;
}

export type ContentRequest =
  | { type: 'SUG_PING' }
  | { type: 'SUG_SCAN'; includeLowContrastAAA?: boolean; fullPage?: boolean }
  | { type: 'SUG_HIGHLIGHT'; item: HighlightItem; scroll?: boolean }
  | { type: 'SUG_HIGHLIGHT_ALL'; items: HighlightItem[] }
  | { type: 'SUG_CLEAR_HIGHLIGHTS' };

export type ContentResponse =
  | { ok: true; report?: ScanReport; count?: number }
  | { ok: false; error: string };

export interface TabChangedEvent {
  type: 'SUG_TAB_CHANGED';
  tabId: number;
  url?: string;
}

const RESTRICTED_PREFIXES = [
  'about:',
  'chrome:',
  'chrome-extension:',
  'edge:',
  'moz-extension:',
  'view-source:',
  'devtools:',
  'data:',
  'blob:',
];

export function isRestrictedUrl(url: string | undefined): { restricted: boolean; reason?: string } {
  if (!url) {
    return { restricted: true, reason: 'No active page URL available.' };
  }
  const lower = url.toLowerCase();
  if (RESTRICTED_PREFIXES.some((prefix) => lower.startsWith(prefix))) {
    return {
      restricted: true,
      reason: 'Browser internal pages block extension scripts for security. Open a regular http(s) or local file URL to scan.',
    };
  }
  if (lower.startsWith('https://chromewebstore.google.com') || lower.startsWith('https://addons.mozilla.org')) {
    return {
      restricted: true,
      reason: 'Extension store pages restrict content script injection.',
    };
  }
  return { restricted: false };
}
