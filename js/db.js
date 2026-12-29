// Saving to IndexedDB, the browser's built-in database.
// If the browser blocks it, the app keeps working in memory and says so.

const wait = request => new Promise((resolve, reject) => {
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
});

export async function openDb(name = 'next-stop') {
  const request = indexedDB.open(name, 1);
  request.onupgradeneeded = () => {
    request.result.createObjectStore('drives', { keyPath: 'id' });
    request.result.createObjectStore('meta');
  };
  const db = await wait(request);

  const write = (storeName, work) => new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.oncomplete = () => resolve();
    tx.onerror = tx.onabort = () => reject(tx.error);
    work(tx.objectStore(storeName));
  });

  return {
    persistent: true,
    all: () => wait(db.transaction('drives').objectStore('drives').getAll()),
    get: id => wait(db.transaction('drives').objectStore('drives').get(id)),
    // One transaction for all records: either every change is saved or none is.
    put: records => write('drives', s => records.forEach(r => s.put(r))),
    remove: ids => write('drives', s => ids.forEach(id => s.delete(id))),
    getMeta: key => wait(db.transaction('meta').objectStore('meta').get(key)),
    setMeta: (key, value) => write('meta', s => s.put(value, key)),
  };
}

export function memoryDb(records = []) {
  const drives = new Map(records.map(r => [r.id, r])), meta = new Map();
  return {
    persistent: false,
    all: async () => [...drives.values()],
    get: async id => drives.get(id),
    put: async list => list.forEach(r => drives.set(r.id, r)),
    remove: async ids => ids.forEach(id => drives.delete(id)),
    getMeta: async key => meta.get(key),
    setMeta: async (key, value) => { meta.set(key, value); },
  };
}
