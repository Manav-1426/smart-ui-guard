import { scanDocument } from '../core/scanner';
import { ext } from '../shared/browser';
import type { ContentRequest, ContentResponse } from '../shared/messages';
import { clearHighlights, highlightMany, highlightSingle } from './overlay';

const GUARD_FLAG = '__smartUiGuardContentInstalled__';
const MAX_HYDRATION_STEPS = 20;
const HYDRATION_STEP_DELAY_MS = 140;

function waitMs(ms: number): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms);
  });
}

let inFlightHydration: Promise<void> | null = null;

async function runHydrationSteps(): Promise<void> {
  const origX = window.scrollX || 0;
  const origY = window.scrollY || 0;
  const step = Math.max(300, Math.round((window.innerHeight || 720) * 0.85));

  try {
    let targetY = 0;
    let steps = 0;
    while (steps < MAX_HYDRATION_STEPS) {
      const maxScroll = Math.max(
        0,
        (document.documentElement.scrollHeight || 0) - (window.innerHeight || 0),
      );
      if (maxScroll <= 0) break;

      const clampedY = Math.min(targetY, maxScroll);
      window.scrollTo({ top: clampedY, behavior: 'instant' });
      await waitMs(HYDRATION_STEP_DELAY_MS);
      steps += 1;

      if (clampedY >= maxScroll) break;
      targetY += step;
    }
  } finally {
    window.scrollTo({ left: origX, top: origY, behavior: 'instant' });
    await waitMs(100);
  }
}

function hydrateFullPage(): Promise<void> {
  if (!inFlightHydration) {
    inFlightHydration = runHydrationSteps().finally(() => {
      inFlightHydration = null;
    });
  }
  return inFlightHydration;
}

function isContentRequest(message: unknown): message is ContentRequest {
  return (
    typeof message === 'object' &&
    message !== null &&
    'type' in message &&
    typeof (message as { type: unknown }).type === 'string'
  );
}

const winRecord = window as unknown as Record<string, boolean>;

if (!winRecord[GUARD_FLAG]) {
  winRecord[GUARD_FLAG] = true;

  ext.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (!isContentRequest(message)) return false;

    const reply = (res: ContentResponse) => sendResponse(res);

    try {
      switch (message.type) {
        case 'SUG_PING':
          reply({ ok: true });
          return false;

        case 'SUG_SCAN': {
          if (message.fullPage) {
            void hydrateFullPage()
              .then(() => {
                const report = scanDocument(document, window, {
                  includeLowContrastAAA: message.includeLowContrastAAA ?? false,
                });
                reply({ ok: true, report });
              })
              .catch((err) => {
                const msg = err instanceof Error ? err.message : 'Full-page scan failed.';
                reply({ ok: false, error: msg });
              });
            return true;
          }
          const report = scanDocument(document, window, {
            includeLowContrastAAA: message.includeLowContrastAAA ?? false,
          });
          reply({ ok: true, report });
          return false;
        }

        case 'SUG_HIGHLIGHT': {
          const found = highlightSingle(message.item, message.scroll ?? false);
          reply(found ? { ok: true } : { ok: false, error: 'Element is no longer in the DOM.' });
          return false;
        }

        case 'SUG_HIGHLIGHT_ALL': {
          const count = highlightMany(message.items);
          reply({ ok: true, count });
          return false;
        }

        case 'SUG_CLEAR_HIGHLIGHTS':
          clearHighlights();
          reply({ ok: true });
          return false;

        default:
          return false;
      }
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Unexpected scanner error.';
      reply({ ok: false, error: msg });
      return false;
    }
  });
}
