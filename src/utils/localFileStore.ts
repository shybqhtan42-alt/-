// Persistent IndexedDB store for large uploaded files/videos in static/offline browser environments

const DB_NAME = 'al_basheer_files_db';
const DB_VERSION = 1;
const STORE_NAME = 'files';
export const IDB_FILE_PREFIX = 'idb-file://';

interface StoredFileRecord {
  id: string;
  blob: Blob;
  fileName: string;
  mimeType: string;
  savedAt: number;
}

const memoryObjectUrls = new Map<string, string>();

export function isIdbFileUrl(url?: string | null): boolean {
  return Boolean(url && url.startsWith(IDB_FILE_PREFIX));
}

function extractIdFromUrl(url: string): string {
  return url.slice(IDB_FILE_PREFIX.length).split('?')[0].split('#')[0];
}

function openFilesDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Failed to open IndexedDB'));
  });
}

export async function saveBlobToLocalStore(
  blob: Blob,
  fileName: string,
  mimeType?: string
): Promise<string> {
  const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const safeMime = mimeType || blob.type || 'application/octet-stream';
  const record: StoredFileRecord = {
    id,
    blob,
    fileName,
    mimeType: safeMime,
    savedAt: Date.now(),
  };

  const db = await openFilesDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Failed to store file in IndexedDB'));
  });

  const idbUrl = `${IDB_FILE_PREFIX}${id}`;
  try {
    memoryObjectUrls.set(id, URL.createObjectURL(blob));
  } catch (_) {}
  return idbUrl;
}

export async function getBlobFromLocalStore(
  idbUrl: string
): Promise<{ blob: Blob; fileName: string; mimeType: string } | null> {
  if (!isIdbFileUrl(idbUrl)) return null;
  const id = extractIdFromUrl(idbUrl);
  try {
    const db = await openFilesDb();
    const record = await new Promise<StoredFileRecord | undefined>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(id);
      req.onsuccess = () => resolve(req.result as StoredFileRecord | undefined);
      req.onerror = () => reject(req.error);
    });
    if (!record || !record.blob) return null;
    return {
      blob: record.blob,
      fileName: record.fileName,
      mimeType: record.mimeType || record.blob.type || 'application/octet-stream',
    };
  } catch {
    return null;
  }
}

export async function resolveLocalStoreObjectUrl(src?: string | null): Promise<string | null> {
  if (!src || !isIdbFileUrl(src)) return null;
  const id = extractIdFromUrl(src);
  const cached = memoryObjectUrls.get(id);
  if (cached) return cached;

  const entry = await getBlobFromLocalStore(src);
  if (!entry) return null;
  const objectUrl = URL.createObjectURL(entry.blob);
  memoryObjectUrls.set(id, objectUrl);
  return objectUrl;
}
