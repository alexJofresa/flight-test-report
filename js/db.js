// Minimal IndexedDB wrapper.
//   "reports": the flight test reports, keyed by id.
//   "kv":      small key/value store (e.g. the downloaded EN 926-2 reference), added in DB version 2.
import { IS_BETA } from './env.js';

const DB_NAME = IS_BETA ? 'flight-test-report-beta' : 'flight-test-report';
const DB_VERSION = 2;
const REPORTS = 'reports';
const KV = 'kv';

let dbPromise;

function open() {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(REPORTS)) db.createObjectStore(REPORTS, { keyPath: 'id' });
        if (!db.objectStoreNames.contains(KV)) db.createObjectStore(KV);
      };
      req.onsuccess = () => {
        const db = req.result;
        // If a newer version of the app opens the database (e.g. in another tab), let it upgrade.
        db.onversionchange = () => { db.close(); dbPromise = null; };
        resolve(db);
      };
      req.onerror = () => reject(req.error);
    });
  }
  return dbPromise;
}

async function run(store, mode, fn) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, mode);
    const req = fn(tx.objectStore(store));
    tx.oncomplete = () => resolve(req && req.result);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

export const db = {
  all: () => run(REPORTS, 'readonly', (s) => s.getAll()),
  get: (id) => run(REPORTS, 'readonly', (s) => s.get(id)),
  put: (report) => run(REPORTS, 'readwrite', (s) => s.put(report)),
  delete: (id) => run(REPORTS, 'readwrite', (s) => s.delete(id)),
};

export const kv = {
  get: (key) => run(KV, 'readonly', (s) => s.get(key)),
  put: (key, value) => run(KV, 'readwrite', (s) => s.put(value, key)),
};

// Ask the browser not to evict our data (best effort; iOS grants it to installed apps).
export async function requestPersistence() {
  try {
    if (navigator.storage && navigator.storage.persist && !(await navigator.storage.persisted())) {
      await navigator.storage.persist();
    }
  } catch { /* ignore */ }
}
