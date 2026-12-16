import type { DailyRecord, DomainMeta, HourlyLogEntry } from './types';

const DB_NAME = 'screenly_local_db';
const DB_VERSION = 2;
const STORE_DAILY = 'dailyRecords';
const STORE_HOURLY = 'hourlyLogs';
const STORE_META = 'domainMeta';

let dbPromise: Promise<IDBDatabase | null> | null = null;

function openDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') {
    return Promise.resolve(null);
  }
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve) => {
    try {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_DAILY)) {
          db.createObjectStore(STORE_DAILY, { keyPath: 'date' });
        }
        if (!db.objectStoreNames.contains(STORE_HOURLY)) {
          const hourly = db.createObjectStore(STORE_HOURLY, { keyPath: 'id' });
          hourly.createIndex('by_date', 'date', { unique: false });
        }
        if (!db.objectStoreNames.contains(STORE_META)) {
          db.createObjectStore(STORE_META, { keyPath: 'domain' });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });

  return dbPromise;
}

export async function idbPutDailyRecords(records: DailyRecord[]): Promise<void> {
  if (records.length === 0) return;
  const db = await openDb();
  if (!db) return;

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction([STORE_DAILY, STORE_HOURLY], 'readwrite');
      const dailyStore = tx.objectStore(STORE_DAILY);
      const hourlyStore = tx.objectStore(STORE_HOURLY);

      for (const rec of records) {
        dailyStore.put(rec);
        for (const [hourKey, domainMap] of Object.entries(rec.hours ?? {})) {
          const hourNum = Number(hourKey);
          if (Number.isNaN(hourNum)) continue;
          const entry: HourlyLogEntry = {
            id: `${rec.date}:${hourNum}`,
            date: rec.date,
            hour: hourNum,
            domains: domainMap,
            updatedAt: rec.updatedAt,
          };
          hourlyStore.put(entry);
        }
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function idbGetAllDailyRecords(): Promise<Record<string, DailyRecord>> {
  const db = await openDb();
  if (!db) return {};

  return new Promise((resolve) => {
    try {
      const tx = db.transaction([STORE_DAILY, STORE_HOURLY], 'readonly');
      const dailyReq = tx.objectStore(STORE_DAILY).getAll();
      const hourlyReq = tx.objectStore(STORE_HOURLY).getAll();

      let dailyList: DailyRecord[] = [];
      let hourlyList: HourlyLogEntry[] = [];

      dailyReq.onsuccess = () => {
        dailyList = (dailyReq.result as DailyRecord[]) ?? [];
      };
      hourlyReq.onsuccess = () => {
        hourlyList = (hourlyReq.result as HourlyLogEntry[]) ?? [];
      };

      tx.oncomplete = () => {
        const out: Record<string, DailyRecord> = {};
        for (const item of dailyList) {
          if (item?.date) {
            out[item.date] = {
              date: item.date,
              domains: item.domains ?? {},
              visits: item.visits ?? {},
              hours: item.hours ?? {},
              titles: item.titles ?? {},
              tabSwitches: item.tabSwitches ?? 0,
              updatedAt: item.updatedAt ?? 0,
            };
          }
        }
        // Reconcile granular hourly logs
        for (const entry of hourlyList) {
          if (!entry?.date) continue;
          if (!out[entry.date]) {
            out[entry.date] = {
              date: entry.date,
              domains: {},
              visits: {},
              hours: {},
              titles: {},
              tabSwitches: 0,
              updatedAt: entry.updatedAt ?? 0,
            };
          }
          out[entry.date].hours[String(entry.hour)] = entry.domains ?? {};
        }
        resolve(out);
      };
      tx.onerror = () => resolve({});
    } catch {
      resolve({});
    }
  });
}

export async function idbPutDomainMetaBulk(items: DomainMeta[]): Promise<void> {
  if (items.length === 0) return;
  const db = await openDb();
  if (!db) return;

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_META, 'readwrite');
      const store = tx.objectStore(STORE_META);
      for (const item of items) {
        store.put(item);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function idbGetAllDomainMeta(): Promise<Record<string, DomainMeta>> {
  const db = await openDb();
  if (!db) return {};

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_META, 'readonly');
      const store = tx.objectStore(STORE_META);
      const req = store.getAll();
      req.onsuccess = () => {
        const out: Record<string, DomainMeta> = {};
        for (const item of (req.result as DomainMeta[]) ?? []) {
          if (item?.domain) out[item.domain] = item;
        }
        resolve(out);
      };
      req.onerror = () => resolve({});
    } catch {
      resolve({});
    }
  });
}

export async function idbDeleteRecordsByDateKeys(dateKeys: string[]): Promise<void> {
  if (dateKeys.length === 0) return;
  const db = await openDb();
  if (!db) return;

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction([STORE_DAILY, STORE_HOURLY], 'readwrite');
      const dailyStore = tx.objectStore(STORE_DAILY);
      const hourlyStore = tx.objectStore(STORE_HOURLY);
      const byDate = hourlyStore.index('by_date');

      for (const dateKey of dateKeys) {
        dailyStore.delete(dateKey);
        const cursorReq = byDate.openKeyCursor(IDBKeyRange.only(dateKey));
        cursorReq.onsuccess = () => {
          const cursor = cursorReq.result;
          if (cursor) {
            hourlyStore.delete(cursor.primaryKey);
            cursor.continue();
          }
        };
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function idbClearAll(): Promise<void> {
  const db = await openDb();
  if (!db) return;

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction([STORE_DAILY, STORE_HOURLY, STORE_META], 'readwrite');
      tx.objectStore(STORE_DAILY).clear();
      tx.objectStore(STORE_HOURLY).clear();
      tx.objectStore(STORE_META).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}
