// A pretend browser running Lovebird's real saving code. Each device has its own copy of
// the modules and its own storage, so two can edit the same event in one test.

import { setMaxListeners } from 'node:events';
import { fileURLToPath } from 'node:url';
import { createServer as createVite } from 'vite';
import { createServer } from './firebase.js';

const root = fileURLToPath(new URL('../..', import.meta.url));
const firebase = fileURLToPath(new URL('./firebase.js', import.meta.url));

process.env.VITE_FIREBASE_CONFIG = '{"projectId":"test"}';

const page = () => { const target = new EventTarget(); setMaxListeners(0, target); return Object.assign(target, { visibilityState: 'visible', activeElement: null }); };
Object.assign(globalThis, {
  window: page(),
  document: page(),
  location: { hostname: 'lovebird.test' }, // not localhost, so nothing touches data/
  IDBKeyRange: { bound: (from, to) => ({ from, to }) },
});
Object.defineProperty(globalThis, 'navigator', { value: { onLine: true }, configurable: true });

// Just enough IndexedDB for db.js.
export function createStorage() {
  const stores = { kv: new Map(), images: new Map() };
  const answer = (value) => { const req = {}; queueMicrotask(() => { req.result = value; req.onsuccess(); }); return req; };
  const db = {
    transaction: (name) => ({
      objectStore: () => ({
        get: (key) => answer(structuredClone(stores[name].get(key))),
        put: (value, key) => { stores[name].set(key ?? value.id, structuredClone(value)); return answer(key); },
        delete: (key) => { stores[name].delete(key); return answer(); },
        getAll: (range) => answer([...stores[name]].filter(([k]) => !range || (k >= range.from && k <= range.to)).map(([, v]) => structuredClone(v))),
      }),
    }),
  };
  return { open: () => answer(db) };
}

export const wait = (ms) => new Promise((done) => { setTimeout(done, ms); });

/** Waits for something to become true, and says what it was waiting for if it doesn't. */
export async function until(what, check) {
  const end = Date.now() + 5000;
  while (!(await check())) {
    if (Date.now() > end) throw new Error(`Still waiting: ${what}`);
    await wait(5);
  }
}

const open = new Set();

export function startOnline(options) {
  globalThis.testServer = createServer(options);
  return globalThis.testServer;
}

/** Opens Lovebird. Pass a storage that was used before to reopen the same browser. */
export async function openDevice(email, storage = createStorage()) {
  const vite = await createVite({
    root, configFile: false, envDir: false, appType: 'custom', logLevel: 'error',
    server: { middlewareMode: true, hmr: false, ws: false, watch: null },
    optimizeDeps: { noDiscovery: true, include: [] },
    resolve: { alias: ['app', 'auth', 'firestore'].map((name) => ({ find: `firebase/${name}`, replacement: firebase })) },
  });
  const load = (path) => vite.ssrLoadModule(`/src/lib/${path}.js`);
  const [store, cloud, photos] = [await load('store'), await load('cloudSync'), await load('photos')];
  globalThis.indexedDB = storage;
  await store.boot(); // keeps hold of this storage from here on
  const stop = cloud.startCloud(20);
  await until('Firebase to load', () => cloud.getCloud().ready);
  const device = {
    ...store, storage, cloud, photos,
    status: (id = store.getState().id) => cloud.getCloud().status[id],
    async signIn() {
      globalThis.testAccount = { uid: `uid-${email}`, email, displayName: email };
      await cloud.signIn();
    },
    async close() {
      open.delete(device);
      stop();
      await wait(450); // the last change is written to storage after 400 ms
      await vite.close();
    },
  };
  open.add(device);
  return device;
}

export const closeAll = () => Promise.all([...open].map((d) => d.close()));
