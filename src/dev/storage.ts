// Local drafts of the mapping tool in IndexedDB (ARQUITECTURA §12 · 5), one per floor, so a
// reload does not lose work. Everything is optional: inside a sandboxed frame IndexedDB may be
// missing or throw, and then the tool keeps working without drafts.
import type { DraftState } from './session';

export interface StoredDraft extends DraftState {
  floorId: string;
  baseDatasetVersion: string;
  savedAt: number;
  /** Original plan file chosen by the user (restored with the draft). */
  planBlob?: Blob;
  planName?: string;
}

export interface DraftStore {
  get(floorId: string): Promise<StoredDraft | null>;
  put(d: StoredDraft): Promise<void>;
  delete(floorId: string): Promise<void>;
}

const DB_NAME = 'simonmap-dev';
const STORE = 'drafts';

const wrap = <T>(req: IDBRequest<T>): Promise<T> =>
  new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('IndexedDB'));
  });

export async function openDraftStore(): Promise<DraftStore | null> {
  try {
    if (typeof indexedDB === 'undefined') return null;
    const open = indexedDB.open(DB_NAME, 1);
    open.onupgradeneeded = () => {
      if (!open.result.objectStoreNames.contains(STORE)) {
        open.result.createObjectStore(STORE, { keyPath: 'floorId' });
      }
    };
    const db = await wrap(open);
    const tx = (mode: IDBTransactionMode): IDBObjectStore =>
      db.transaction(STORE, mode).objectStore(STORE);
    return {
      async get(floorId) {
        try {
          return ((await wrap(tx('readonly').get(floorId))) as StoredDraft | undefined) ?? null;
        } catch {
          return null;
        }
      },
      async put(d) {
        await wrap(tx('readwrite').put(d));
      },
      async delete(floorId) {
        await wrap(tx('readwrite').delete(floorId));
      },
    };
  } catch {
    return null;
  }
}
