import { normalizeBaselineKey } from '../core/diff';
import type { ScanReport } from '../core/types';

interface ExtensionStorageLocal {
  get: (keys: string | string[], cb?: (items: Record<string, unknown>) => void) => Promise<Record<string, unknown>> | void;
  set: (items: Record<string, unknown>, cb?: () => void) => Promise<void> | void;
  remove: (keys: string | string[], cb?: () => void) => Promise<void> | void;
}

interface RawStorageContainer {
  runtime?: {
    lastError?: { message?: string };
  };
  storage?: {
    local?: ExtensionStorageLocal;
  };
}

function storageKeyForUrl(url: string): string {
  return `sug:baseline:${normalizeBaselineKey(url)}`;
}

function getRawExtensionApi(): RawStorageContainer | null {
  const g = globalThis as unknown as { browser?: RawStorageContainer; chrome?: RawStorageContainer };
  return g.browser ?? g.chrome ?? null;
}

function isPromiseLike<T>(value: unknown): value is Promise<T> {
  return typeof value === 'object' && value !== null && 'then' in value && typeof (value as Promise<T>).then === 'function';
}

export async function saveBaseline(report: ScanReport): Promise<void> {
  const key = storageKeyForUrl(report.url);
  const api = getRawExtensionApi();
  const store = api?.storage?.local ?? null;

  if (store && api) {
    await new Promise<void>((resolve, reject) => {
      try {
        const res = store.set({ [key]: report }, () => {
          const err = api.runtime?.lastError;
          if (err?.message) {
            reject(new Error(err.message));
          } else {
            resolve();
          }
        });
        if (isPromiseLike<void>(res)) {
          res.then(() => resolve(), reject);
        }
      } catch (err) {
        reject(err);
      }
    });
    return;
  }

  window.localStorage.setItem(key, JSON.stringify(report));
}

export async function loadBaseline(url: string): Promise<ScanReport | null> {
  if (!url) return null;
  const key = storageKeyForUrl(url);
  const api = getRawExtensionApi();
  const store = api?.storage?.local ?? null;

  if (store && api) {
    const items = await new Promise<Record<string, unknown>>((resolve, reject) => {
      try {
        const res = store.get(key, (data) => {
          const err = api.runtime?.lastError;
          if (err?.message) {
            reject(new Error(err.message));
          } else {
            resolve(data ?? {});
          }
        });
        if (isPromiseLike<Record<string, unknown>>(res)) {
          res.then((data) => resolve(data ?? {}), reject);
        }
      } catch (err) {
        reject(err);
      }
    });
    const value = items[key];
    return value && typeof value === 'object' ? (value as ScanReport) : null;
  }

  const raw = window.localStorage.getItem(key);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as ScanReport;
  } catch {
    return null;
  }
}

export async function clearBaseline(url: string): Promise<void> {
  if (!url) return;
  const key = storageKeyForUrl(url);
  const api = getRawExtensionApi();
  const store = api?.storage?.local ?? null;

  if (store && api) {
    await new Promise<void>((resolve, reject) => {
      try {
        const res = store.remove(key, () => {
          const err = api.runtime?.lastError;
          if (err?.message) {
            reject(new Error(err.message));
          } else {
            resolve();
          }
        });
        if (isPromiseLike<void>(res)) {
          res.then(() => resolve(), reject);
        }
      } catch (err) {
        reject(err);
      }
    });
    return;
  }

  window.localStorage.removeItem(key);
}
