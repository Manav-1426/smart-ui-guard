export interface ExtensionTab {
  id?: number;
  url?: string;
  title?: string;
  active?: boolean;
  windowId?: number;
}

export interface MessageSender {
  tab?: ExtensionTab;
}

export interface ExtensionEvent<T extends (...args: never[]) => unknown> {
  addListener: (cb: T) => void;
  removeListener: (cb: T) => void;
}

export interface WebExtApi {
  runtime: {
    lastError?: { message?: string };
    getURL: (path: string) => string;
    onMessage: ExtensionEvent<
      (message: unknown, sender: MessageSender, sendResponse: (response: unknown) => void) => boolean | void
    >;
    sendMessage: <T = unknown>(message: unknown) => Promise<T>;
  };
  tabs: {
    query: (queryInfo: { active?: boolean; currentWindow?: boolean }) => Promise<ExtensionTab[]>;
    get: (tabId: number) => Promise<ExtensionTab>;
    create: (createProperties: { url: string }) => Promise<ExtensionTab>;
    sendMessage: <T = unknown>(tabId: number, message: unknown) => Promise<T>;
    onActivated: ExtensionEvent<(activeInfo: { tabId: number; windowId: number }) => void>;
    onUpdated: ExtensionEvent<(tabId: number, changeInfo: { status?: string; url?: string }, tab: ExtensionTab) => void>;
  };
  scripting?: {
    executeScript: (injection: { target: { tabId: number }; files: string[] }) => Promise<unknown>;
  };
  action?: {
    onClicked: ExtensionEvent<(tab: ExtensionTab) => void>;
  };
  sidePanel?: {
    open?: (options: { windowId?: number; tabId?: number }) => Promise<void>;
    setPanelBehavior?: (behavior: { openPanelOnActionClick: boolean }) => Promise<void>;
  };
  sidebarAction?: {
    open?: () => Promise<void>;
  };
}

interface RawCallbackTabs {
  query: (queryInfo: { active?: boolean; currentWindow?: boolean }, cb?: (tabs: ExtensionTab[]) => void) => Promise<ExtensionTab[]> | void;
  get: (tabId: number, cb?: (tab: ExtensionTab) => void) => Promise<ExtensionTab> | void;
  create: (createProperties: { url: string }, cb?: (tab: ExtensionTab) => void) => Promise<ExtensionTab> | void;
  sendMessage: (tabId: number, message: unknown, cb?: (res: unknown) => void) => Promise<unknown> | void;
  onActivated: ExtensionEvent<(activeInfo: { tabId: number; windowId: number }) => void>;
  onUpdated: ExtensionEvent<(tabId: number, changeInfo: { status?: string; url?: string }, tab: ExtensionTab) => void>;
}

interface RawWebExt {
  runtime: {
    lastError?: { message?: string };
    getURL: (path: string) => string;
    onMessage: WebExtApi['runtime']['onMessage'];
    sendMessage: (message: unknown, cb?: (res: unknown) => void) => Promise<unknown> | void;
  };
  tabs: RawCallbackTabs;
  scripting?: {
    executeScript: (injection: { target: { tabId: number }; files: string[] }) => Promise<unknown>;
  };
  action?: WebExtApi['action'];
  sidePanel?: WebExtApi['sidePanel'];
  sidebarAction?: WebExtApi['sidebarAction'];
}

function getRawApi(): RawWebExt {
  const g = globalThis as unknown as { browser?: RawWebExt; chrome?: RawWebExt };
  const api = g.browser ?? g.chrome;
  if (!api) {
    throw new Error('WebExtension API is not available in this context.');
  }
  return api;
}

function isPromiseLike<T>(value: unknown): value is Promise<T> {
  return typeof value === 'object' && value !== null && 'then' in value && typeof (value as Promise<T>).then === 'function';
}

export const ext: WebExtApi = {
  get runtime() {
    const raw = getRawApi();
    return {
      get lastError() {
        return raw.runtime.lastError;
      },
      getURL(path: string) {
        return raw.runtime.getURL(path);
      },
      onMessage: raw.runtime.onMessage,
      sendMessage<T = unknown>(message: unknown): Promise<T> {
        return new Promise<T>((resolve, reject) => {
          try {
            const maybePromise = raw.runtime.sendMessage(message, (response: unknown) => {
              const err = raw.runtime.lastError;
              if (err?.message) {
                reject(new Error(err.message));
              } else {
                resolve(response as T);
              }
            });
            if (isPromiseLike<T>(maybePromise)) {
              maybePromise.then(resolve, reject);
            }
          } catch (error) {
            reject(error);
          }
        });
      },
    };
  },
  get tabs() {
    const raw = getRawApi();
    return {
      query(queryInfo: { active?: boolean; currentWindow?: boolean }) {
        return new Promise<ExtensionTab[]>((resolve, reject) => {
          try {
            const maybePromise = raw.tabs.query(queryInfo, (tabs: ExtensionTab[]) => {
              const err = raw.runtime.lastError;
              if (err?.message) {
                reject(new Error(err.message));
              } else {
                resolve(tabs ?? []);
              }
            });
            if (isPromiseLike<ExtensionTab[]>(maybePromise)) {
              maybePromise.then(resolve, reject);
            }
          } catch (error) {
            reject(error);
          }
        });
      },
      get(tabId: number) {
        return new Promise<ExtensionTab>((resolve, reject) => {
          try {
            const maybePromise = raw.tabs.get(tabId, (tab: ExtensionTab) => {
              const err = raw.runtime.lastError;
              if (err?.message) {
                reject(new Error(err.message));
              } else {
                resolve(tab);
              }
            });
            if (isPromiseLike<ExtensionTab>(maybePromise)) {
              maybePromise.then(resolve, reject);
            }
          } catch (error) {
            reject(error);
          }
        });
      },
      create(createProperties: { url: string }) {
        return new Promise<ExtensionTab>((resolve, reject) => {
          try {
            const maybePromise = raw.tabs.create(createProperties, (tab: ExtensionTab) => {
              const err = raw.runtime.lastError;
              if (err?.message) {
                reject(new Error(err.message));
              } else {
                resolve(tab);
              }
            });
            if (isPromiseLike<ExtensionTab>(maybePromise)) {
              maybePromise.then(resolve, reject);
            }
          } catch (error) {
            reject(error);
          }
        });
      },
      sendMessage<T = unknown>(tabId: number, message: unknown): Promise<T> {
        return new Promise<T>((resolve, reject) => {
          try {
            const maybePromise = raw.tabs.sendMessage(tabId, message, (response: unknown) => {
              const err = raw.runtime.lastError;
              if (err?.message) {
                reject(new Error(err.message));
              } else {
                resolve(response as T);
              }
            });
            if (isPromiseLike<T>(maybePromise)) {
              maybePromise.then(resolve, reject);
            }
          } catch (error) {
            reject(error);
          }
        });
      },
      onActivated: raw.tabs.onActivated,
      onUpdated: raw.tabs.onUpdated,
    };
  },
  get scripting() {
    return getRawApi().scripting;
  },
  get action() {
    return getRawApi().action;
  },
  get sidePanel() {
    return getRawApi().sidePanel;
  },
  get sidebarAction() {
    return getRawApi().sidebarAction;
  },
};

export async function ensureContentScriptAndSend<T>(tabId: number, message: unknown): Promise<T> {
  try {
    return await ext.tabs.sendMessage<T>(tabId, message);
  } catch {
    if (!ext.scripting) {
      throw new Error('Content script is unavailable on this tab.');
    }
    await ext.scripting.executeScript({
      target: { tabId },
      files: ['content.js'],
    });
    return await ext.tabs.sendMessage<T>(tabId, message);
  }
}
