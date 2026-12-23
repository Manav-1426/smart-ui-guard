import { scanDocument } from '../core/scanner';
import { ext } from '../shared/browser';
import type { ContentRequest, ContentResponse } from '../shared/messages';
import { clearHighlights, highlightMany, highlightSingle } from './overlay';

const GUARD_FLAG = '__smartUiGuardContentInstalled__';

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
