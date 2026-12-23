import { ext } from '../shared/browser';
import type { TabChangedEvent } from '../shared/messages';

// Chrome: let clicking the toolbar action icon open the side panel automatically.
if (ext.sidePanel?.setPanelBehavior) {
  ext.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {
    // Fallback to action.onClicked below if unsupported.
  });
}

// Firefox / Zen Browser & older Chromium: open sidebar explicitly on icon click.
ext.action?.onClicked.addListener((tab) => {
  if (ext.sidebarAction?.open) {
    ext.sidebarAction.open().catch(() => {
      // User can also open via the browser sidebar toggle.
    });
    return;
  }
  if (ext.sidePanel?.open && tab.windowId !== undefined) {
    ext.sidePanel.open({ windowId: tab.windowId }).catch(() => {
      // Ignore if host disallows programmatic open.
    });
  }
});

function broadcastTabChange(tabId: number, url?: string): void {
  const payload: TabChangedEvent = { type: 'SUG_TAB_CHANGED', tabId, url };
  ext.runtime.sendMessage(payload).catch(() => {
    // Sidepanel is closed; no active listener.
  });
}

ext.tabs.onActivated.addListener(({ tabId }) => {
  ext.tabs
    .query({ active: true, currentWindow: true })
    .then(([tab]) => broadcastTabChange(tab?.id ?? tabId, tab?.url))
    .catch(() => broadcastTabChange(tabId));
});

ext.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (tab.active && (changeInfo.status === 'complete' || changeInfo.url)) {
    broadcastTabChange(tabId, changeInfo.url ?? tab.url);
  }
});
