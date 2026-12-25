// Certificate images. They are too big for localStorage, so they are kept in
// the browser's own database (IndexedDB) in their original quality.
const DATABASE = 'talentflow';
const STORE = 'certificates';
export const MAX_FILE_MB = 10;

export interface Certificate {
  id: number;
  name: string;
  /** Milliseconds, as given by Date.now() */
  addedAt: number;
  file: Blob;
}

const open = () =>
  new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DATABASE, 1);
    request.onupgradeneeded = () =>
      request.result.createObjectStore(STORE, { keyPath: 'id', autoIncrement: true });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

const run = async <T,>(
  mode: IDBTransactionMode,
  action: (store: IDBObjectStore) => IDBRequest<T> | void
): Promise<T | undefined> => {
  const database = await open();
  try {
    return await new Promise<T | undefined>((resolve, reject) => {
      const transaction = database.transaction(STORE, mode);
      const request = action(transaction.objectStore(STORE));
      transaction.oncomplete = () => resolve(request?.result);
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error);
    });
  } finally {
    database.close();
  }
};

/** Some browsers do not know the type of newer formats such as HEIC. */
export const isImage = (file: File) =>
  file.type.startsWith('image/') || (!file.type && /\.(heic|heif|avif|jxl|tiff?)$/i.test(file.name));

/** Newest first. */
export const loadCertificates = async (): Promise<Certificate[]> =>
  ((await run<Certificate[]>('readonly', (store) => store.getAll())) ?? []).reverse();

export const addCertificates = (files: File[]) =>
  run('readwrite', (store) => {
    for (const file of files) store.add({ name: file.name, addedAt: Date.now(), file });
  });

export const deleteCertificate = (id: number) => run('readwrite', (store) => store.delete(id));

export const deleteAllCertificates = () => {
  try {
    indexedDB.deleteDatabase(DATABASE);
  } catch {
    // The browser blocks its database, so nothing was stored there.
  }
};
