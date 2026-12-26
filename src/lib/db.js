// IndexedDB: one record per event, a few settings, and a store for photos.
// Everything stays in this browser on this computer.
//
//   kv 'plan:<id>'   one event
//   kv 'settings'    API key, sharing key, model
//   kv 'active'      the event that was open last
//   kv 'folder'      the folder you chose to save to (see folder.js)
//   kv 'state'       the only plan, from before there were events; moved on first start

const DB_NAME = 'lovebird';
let dbPromise = null;

function openDb() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('kv')) db.createObjectStore('kv');
      if (!db.objectStoreNames.contains('images')) db.createObjectStore('images', { keyPath: 'id' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

function promisify(req) {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function store(name, mode = 'readonly') {
  return (await openDb()).transaction(name, mode).objectStore(name);
}

export async function getValue(key) {
  return promisify((await store('kv')).get(key));
}

export async function setValue(key, value) {
  return promisify((await store('kv', 'readwrite')).put(value, key));
}

export async function deleteValue(key) {
  return promisify((await store('kv', 'readwrite')).delete(key));
}

const PLAN = 'plan:';

export async function loadPlans() {
  const plans = await promisify((await store('kv')).getAll(IDBKeyRange.bound(PLAN, PLAN + '\uffff')));
  return plans.filter((p) => p && p.id);
}

export const savePlan = (plan) => setValue(PLAN + plan.id, plan);
export const deletePlan = (id) => deleteValue(PLAN + id);

export async function putImage(record) {
  await promisify((await store('images', 'readwrite')).put(record));
  return record.id;
}

export async function getImage(id) {
  return promisify((await store('images')).get(id));
}

export async function getAllImages() {
  return promisify((await store('images')).getAll());
}

export async function deleteImage(id) {
  return promisify((await store('images', 'readwrite')).delete(id));
}
