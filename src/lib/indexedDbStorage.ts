import type { StateStorage } from "zustand/middleware";

const DB_NAME = "slap228-db";
const DB_VERSION = 1;
const STORE_NAME = "kv";

let dbPromise: Promise<IDBDatabase | null> | null = null;

function openSlapDb(): Promise<IDBDatabase | null> {
  if (typeof window === "undefined" || typeof indexedDB === "undefined") {
    return Promise.resolve(null);
  }
  if (dbPromise) return dbPromise;

  dbPromise = new Promise<IDBDatabase | null>((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });

  return dbPromise;
}

function idbGet(db: IDBDatabase, key: string): Promise<string | null> {
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, "readonly");
      const req = tx.objectStore(STORE_NAME).get(key);
      req.onsuccess = () =>
        resolve(typeof req.result === "string" ? req.result : null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

function idbSet(db: IDBDatabase, key: string, value: string): Promise<void> {
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).put(value, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

function idbRemove(db: IDBDatabase, key: string): Promise<void> {
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

/**
 * Zero-dependency async IndexedDB StateStorage for Zustand persist.
 * - Replaces the ~5 MB localStorage ceiling with 100+ MB of local browser storage.
 * - Automatically migrates any existing legacy localStorage tray data on first read
 *   and removes the heavy base64 payload from localStorage.
 * - Gracefully falls back to localStorage if IndexedDB is blocked in private mode.
 */
export const indexedDbStateStorage: StateStorage = {
  async getItem(name: string): Promise<string | null> {
    const db = await openSlapDb();
    if (!db) {
      try {
        return window.localStorage.getItem(name);
      } catch {
        return null;
      }
    }

    const fromIdb = await idbGet(db, name);
    if (fromIdb !== null) return fromIdb;

    // One-time transparent migration from legacy localStorage into IndexedDB
    try {
      const legacy = window.localStorage.getItem(name);
      if (legacy !== null) {
        await idbSet(db, name, legacy);
        window.localStorage.removeItem(name);
        return legacy;
      }
    } catch {
      // Ignore storage access restrictions
    }

    return null;
  },

  async setItem(name: string, value: string): Promise<void> {
    const db = await openSlapDb();
    if (!db) {
      try {
        window.localStorage.setItem(name, value);
      } catch {
        // Ignore quota errors in restricted fallback mode
      }
      return;
    }
    await idbSet(db, name, value);
  },

  async removeItem(name: string): Promise<void> {
    const db = await openSlapDb();
    if (db) {
      await idbRemove(db, name);
    }
    try {
      window.localStorage.removeItem(name);
    } catch {
      // Ignore
    }
  },
};
