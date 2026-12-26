// Stands in for the Firebase packages in tests, so cloudFirebase.js and cloudSync.js run
// for real without a network. It copies the behaviour syncing depends on:
//   - your own write shows up in listeners at once, marked pending, and is taken back if
//     the server refuses it
//   - transactions start again when something they read has changed
//   - the server applies the same access rules as firestore.rules (written again here, so
//     this doesn't test that file)

const DELAY = 5;
const pause = () => new Promise((done) => { setTimeout(done, DELAY); });
const copy = (x) => (x === undefined ? undefined : structuredClone(x));
const fail = (code) => Object.assign(new Error(code), { code });

/** The online side, shared by every device in a test. */
export function createServer({ mayCreate = [] } = {}) {
  return { docs: new Map(), clients: new Set(), mayCreate, attempts: [], writes: [] };
}
const server = () => globalThis.testServer;

// ---------- firebase/app and firebase/auth

export const initializeApp = () => ({});
export function getAuth() { return { user: null, fns: new Set() }; }
export class GoogleAuthProvider { setCustomParameters() {} }
export function onAuthStateChanged(auth, fn) {
  current = auth;
  auth.fns.add(fn);
  setTimeout(() => fn(auth.user), 0);
  return () => auth.fns.delete(fn);
}
export async function signInWithPopup(auth) {
  auth.user = globalThis.testAccount;
  auth.fns.forEach((fn) => fn(auth.user));
}
export async function signOut(auth) {
  auth.user = null;
  auth.fns.forEach((fn) => fn(null));
}
let current = { user: null };

// ---------- firebase/firestore: paths and values

export const getFirestore = () => ({ path: '' });
const join = (from, parts) => [from.path, ...parts].filter(Boolean).join('/');
export const doc = (from, ...parts) => ({ path: join(from, parts), get id() { return this.path.split('/').pop(); } });
export const collection = (from, ...parts) => ({ path: join(from, parts), filters: [] });
export const where = (field, op, value) => ({ field, op, value });
export const query = (from, ...filters) => ({ ...from, filters });
export const serverTimestamp = () => Date.now();
export const arrayUnion = (value) => ({ change: (list) => [...new Set([...list, value])] });
export const arrayRemove = (value) => ({ change: (list) => list.filter((x) => x !== value) });
export class Bytes {
  constructor(bytes) { this.bytes = bytes; }
  static fromUint8Array(bytes) { return new Bytes(bytes); }
  toUint8Array() { return this.bytes; }
}

// ---------- access rules

const asPlain = (data) => Object.fromEntries(Object.entries(data).map(([k, v]) => [k, v && v.toUint8Array ? v : copy(v)]));
const sameValue = (a, b) => JSON.stringify(a) === JSON.stringify(b);

function mayWrite(user, path, before, after) {
  if (!user) return false;
  const [, id, sub] = path.split('/');
  if (sub) {
    const event = server().docs.get(`events/${id}`);
    return !!event && event.members.includes(user.email);
  }
  if (!before) return server().mayCreate.includes(user.email) && after.owner === user.uid && sameValue(after.members, [user.email]);
  const owner = before.owner === user.uid;
  if (!after) return owner;
  const changed = [...new Set([...Object.keys(before), ...Object.keys(after)])].filter((k) => !sameValue(before[k], after[k]));
  const only = (...fields) => changed.every((k) => fields.includes(k));
  if (before.members.includes(user.email) && only('rev', 'title', 'updatedAt')) return true;
  if (owner && only('members') && after.members.includes(before.ownerEmail)) return true;
  return !owner && only('members') && sameValue(after.members, before.members.filter((m) => m !== user.email));
}

function mayRead(user, path) {
  const event = server().docs.get(path.split('/').slice(0, 2).join('/'));
  return !!user && !!event && event.members.includes(user.email);
}

// ---------- reading and writing

let pending = []; // this device's writes the server hasn't answered yet
const listeners = new Set();

const merged = (before, patch) => Object.fromEntries(Object.entries({ ...before, ...patch }).map(([k, v]) => [k, v && v.change ? v.change((before && before[k]) || []) : v]));
const applyTo = (before, write) => (write.type === 'delete' ? undefined : write.type === 'set' ? asPlain(write.data) : before && merged(before, write.data));

function snapshot(ref, local) {
  const docs = new Map(server().docs);
  if (local) {
    for (const write of pending) {
      const after = applyTo(docs.get(write.path), write);
      if (after) docs.set(write.path, after); else docs.delete(write.path);
    }
  }
  const depth = ref.path.split('/').length + 1;
  const found = [...docs].filter(([path, data]) => path.startsWith(`${ref.path}/`) && path.split('/').length === depth
    && ref.filters.every((f) => (f.op === 'array-contains' ? (data[f.field] || []).includes(f.value) : data[f.field] > f.value)));
  return {
    docs: found.map(([path, data]) => { const at = doc({ path: '' }, path); return { id: at.id, ref: at, data: () => asPlain(data) }; }),
    metadata: { fromCache: false, hasPendingWrites: local && pending.some((w) => found.some(([path]) => path === w.path)) },
  };
}

const emit = () => listeners.forEach((l) => l.fn(snapshot(l.ref, true)));

export function onSnapshot(ref, options, fn) {
  const listener = { ref, fn };
  const tell = () => { if (listeners.has(listener)) fn(snapshot(ref, true)); };
  listeners.add(listener);
  server().clients.add(tell);
  setTimeout(tell, DELAY);
  return () => { listeners.delete(listener); server().clients.delete(tell); };
}

function commit(user, writes) {
  server().attempts.push(...writes.map((w) => `${w.type} ${w.path}`));
  const staged = writes.map((write) => {
    const before = server().docs.get(write.path);
    const after = applyTo(before, write);
    if (!mayWrite(user, write.path, before, after)) throw fail('permission-denied');
    return [write.path, after];
  });
  for (const [path, after] of staged) { if (after) server().docs.set(path, after); else server().docs.delete(path); }
  server().writes.push(...writes.map((w) => `${w.type} ${w.path}`));
}
const tellEveryone = () => server().clients.forEach((tell) => setTimeout(tell, DELAY));

async function send(write) {
  const { user } = current;
  pending.push(write);
  emit();
  await pause();
  try {
    commit(user, [write]);
  } catch (err) {
    pending = pending.filter((w) => w !== write);
    emit(); // taken back
    throw err;
  }
  pending = pending.filter((w) => w !== write);
  emit();
  tellEveryone();
}
export const setDoc = (ref, data) => send({ type: 'set', path: ref.path, data });
export const updateDoc = (ref, data) => send({ type: 'update', path: ref.path, data });
export const deleteDoc = (ref) => send({ type: 'delete', path: ref.path });

const asDoc = (path) => { const data = server().docs.get(path); return { exists: () => !!data, data: () => data && asPlain(data) }; };
export async function getDoc(ref) {
  await pause();
  if (!mayRead(current.user, ref.path)) throw fail('permission-denied');
  return asDoc(ref.path);
}
export async function getDocsFromServer(ref) {
  await pause();
  if (!mayRead(current.user, ref.path)) throw fail('permission-denied');
  return snapshot({ filters: [], ...ref }, false);
}

export async function runTransaction(db, work) {
  const { user } = current;
  for (let tries = 0; tries < 5; tries++) {
    const read = new Map();
    const writes = [];
    const result = await work({
      async get(ref) {
        await pause();
        if (!mayRead(user, ref.path)) throw fail('permission-denied');
        read.set(ref.path, server().docs.get(ref.path));
        return asDoc(ref.path);
      },
      set: (ref, data) => { writes.push({ type: 'set', path: ref.path, data }); },
      update: (ref, data) => { writes.push({ type: 'update', path: ref.path, data }); },
    });
    await pause();
    if ([...read].some(([path, data]) => server().docs.get(path) !== data)) continue;
    commit(user, writes);
    tellEveryone();
    return result;
  }
  throw fail('aborted');
}
