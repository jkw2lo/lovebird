// Keeps events in step with the online copy while you're signed in, so you and your
// partner can both edit. This device's copy always works on its own; changes go up a
// moment after you make them, and other people's come in as they happen.
//
// Each event remembers, under `sync`, the parts as they last were online. Comparing with
// that shows what changed here and what changed there (see merge.js).

import { useSyncExternalStore } from 'react';
import { FIREBASE } from '../config.js';
import { allPlans, getPlan, getState, onPlanChange, openEvent, putPlan, removeEvent, setSync, SCHEMA_VERSION } from './store.js';
import { merge3 } from './merge.js';
import { getPhoto, setOnlinePhotos, shrink } from './photos.js';
import { eventTitle } from './derive.js';

export const HAS_CLOUD = !!FIREBASE;
let wait = 1500; // after your last change
const RETRY = 30000;
const MAX_PHOTO = 900_000; // Firestore holds up to 1 MB per document

// ---------- what the pages see

// ready: we know whether someone is signed in. events: id → { owner, ownerEmail, members }.
// status: id → 'saving' | 'saved' | 'gone' | an error message.
let info = { ready: !HAS_CLOUD, user: null, events: {}, status: {}, error: '' };
const listeners = new Set();
function set(patch) {
  info = { ...info, ...patch };
  listeners.forEach((fn) => fn());
}
const setStatus = (id, value) => { if (info.status[id] !== value) set({ status: { ...info.status, [id]: value } }); };
export const getCloud = () => info;
export function useCloud() {
  return useSyncExternalStore((fn) => { listeners.add(fn); return () => listeners.delete(fn); }, getCloud);
}

// ---------- an event as parts

// This device's own bookkeeping, never sent.
const LOCAL = ['id', 'savedAt', 'settings', 'sync', 'legacy'];
const META = ['version', 'event', 'onboarded', 'startedAt'];

function toParts(plan) {
  const parts = { meta: JSON.stringify(Object.fromEntries(META.map((k) => [k, plan[k]]))) };
  for (const k of Object.keys(plan)) if (!LOCAL.includes(k) && !META.includes(k) && plan[k] !== undefined) parts[k] = JSON.stringify(plan[k]);
  return parts;
}

function fromParts(id, parts) {
  const { meta, ...rest } = Object.fromEntries(Object.entries(parts).map(([k, json]) => [k, JSON.parse(json)]));
  return tidy({ id, ...rest, ...meta });
}

// Two people's changes can leave a guest at a table, or a save on a board, that's gone.
function tidy(plan) {
  const tables = new Set((plan.tables || []).map((t) => t.id));
  const boards = plan.boards || [];
  return {
    ...plan,
    guests: (plan.guests || []).map((g) => (g.tableId && !tables.has(g.tableId) ? { ...g, tableId: null } : g)),
    saves: (plan.saves || []).map((s) => (boards.length && !boards.some((b) => b.id === s.boardId) ? { ...s, boardId: boards[0].id } : s)),
  };
}

const combine = (base, mine, theirs) => {
  if (mine === undefined || mine === base) return theirs;
  return JSON.stringify(merge3(base === undefined ? undefined : JSON.parse(base), JSON.parse(mine), JSON.parse(theirs)));
};

// Brings parts from online into this device's copy. `base` is what they're compared with.
function take(id, incoming, sync, base) {
  const now = getPlan(id);
  const mine = now ? toParts(now) : {};
  const parts = { ...mine };
  for (const [name, json] of Object.entries(incoming)) parts[name] = combine(base[name], mine[name], json);
  if (parts.meta && JSON.parse(parts.meta).version > SCHEMA_VERSION) throw new Error('This event was saved by a newer Lovebird. Reload the page to get it.');
  const nextSync = { ...sync, parts: { ...sync.parts, ...incoming } };
  if (now && Object.keys(parts).every((k) => parts[k] === mine[k])) setSync(id, nextSync);
  else putPlan({ ...fromParts(id, parts), legacy: now ? now.legacy : undefined, sync: nextSync }, 'cloud');
}

// ---------- syncing

let backend = null;
let stopWatching = null;
let known = false; // the first list from the server has arrived
let revs = {}; // event id → latest rev online
let timer = null;
let running = null;

// Events the server refused to create. Asking again gets the same answer, so wait until
// you change something or choose Try again.
const refused = new Set();

const queue = new Set();
function later(ms, id) {
  if (id) queue.add(id);
  clearTimeout(timer);
  timer = setTimeout(run, ms);
}

function run() {
  clearTimeout(timer);
  timer = null;
  running = (running || Promise.resolve()).then(round, round);
  return running;
}

async function round() {
  if (!backend || !info.user || !known) return;
  const ids = [...queue];
  queue.clear();
  for (const id of ids) {
    try {
      await syncEvent(id);
    } catch (err) {
      setStatus(id, explain(err));
      if (err.creating && !retryable(err)) refused.add(id);
      if (retryable(err)) later(RETRY, id);
    }
  }
}

const retryable = (err) => !['permission-denied', 'invalid-argument'].includes(err.code) && !/newer Lovebird/.test(err.message);

function explain(err) {
  if (err.code === 'unavailable' || err.code === 'deadline-exceeded' || !navigator.onLine) return "You're offline. Changes will be saved online when you're back.";
  if (err.code === 'permission-denied') return err.creating ? "This Google account isn't allowed to save new events. In your Firestore rules, mayCreate() needs this exact address, in lowercase." : "This Google account can't save this event.";
  if (err.code === 'resource-exhausted') return "Today's free Firestore limit is used up. Saving online starts again tomorrow.";
  if (err.code === 'invalid-argument') return 'Part of this event is too big to save online. Clearing the planner chat may help.';
  return err.message || String(err);
}

async function syncEvent(id) {
  const { user } = info;
  let plan = getPlan(id);
  const online = id in revs;

  if (!online) {
    if (!plan || !plan.onboarded) return;
    if (plan.sync) {
      // It was online and isn't now: deleted, or you were removed. Keep this copy, but
      // don't put it back. (Someone else's account on this browser: leave it be.)
      if (plan.sync.uid === user.uid) setStatus(id, 'gone');
      return;
    }
    setStatus(id, 'saving');
    try {
      await backend.create(id, user, eventTitle(plan));
    } catch (err) {
      throw Object.assign(err, { creating: true });
    }
    revs = { ...revs, [id]: 0 };
  }

  let sync = (plan && plan.sync) || { uid: user.uid, rev: 0, parts: {}, photos: [] };
  if (sync.uid !== user.uid) sync = { ...sync, uid: user.uid };
  if (!plan || revs[id] > sync.rev) {
    const upTo = revs[id];
    const incoming = await backend.pull(id, sync.rev);
    if (plan && !getPlan(id)) return; // deleted here in the meantime
    // Created a moment ago on the other device and still being filled in.
    if (!plan && !incoming.meta) return;
    take(id, incoming, { ...sync, rev: upTo }, sync.parts);
    plan = getPlan(id);
    sync = plan.sync;
  }

  // Photos first, so nobody gets an event that points at photos that aren't there yet.
  const skipped = await sendPhotos(id, plan, sync);

  plan = getPlan(id);
  if (!plan) return;
  sync = { ...(plan.sync || sync) };
  const mine = toParts(plan);
  const changes = Object.fromEntries(Object.entries(mine).filter(([k, json]) => json !== sync.parts[k]));
  if (Object.keys(changes).length) {
    setStatus(id, 'saving');
    const sent = await backend.push(id, sync.rev, changes, (name, theirs) => combine(sync.parts[name], mine[name], theirs), eventTitle(plan));
    if (!getPlan(id)) return;
    // If someone else saved in between, keep the old rev so their other parts come in next.
    const rev = sent.before === sync.rev ? sent.rev : sync.rev;
    take(id, sent.parts, { ...getPlan(id).sync, ...sync, photos: (getPlan(id).sync || sync).photos, rev }, { ...sync.parts, ...changes });
    revs = { ...revs, [id]: Math.max(revs[id] || 0, sent.rev) };
    if (rev !== sent.rev) later(0, id);
  } else if (!plan.sync || plan.sync.uid !== user.uid) setSync(id, sync);
  setStatus(id, skipped ? `Saved, except ${skipped === 1 ? 'one photo that is' : `${skipped} photos that are`} too big to keep online.` : 'saved');
}

const imagesIn = (plan) => [...new Set([...plan.saves, ...plan.vendors].map((x) => x.imageId).filter(Boolean))];

async function sendPhotos(id, plan, sync) {
  const done = new Set(sync.photos || []);
  let skipped = 0;
  const before = done.size;
  for (const photo of imagesIn(plan).filter((x) => !done.has(x))) {
    const record = await getPhoto(photo);
    if (!record) continue; // added on another device and not here yet
    let { blob } = record;
    for (const edge of [1600, 1100, 700]) if (blob.size > MAX_PHOTO) blob = await shrink(blob, edge, MAX_PHOTO);
    if (blob.size > MAX_PHOTO) { skipped++; continue; }
    setStatus(id, 'saving');
    await backend.savePhoto(id, photo, blob);
    done.add(photo);
  }
  const now = getPlan(id);
  if (done.size !== before && now) setSync(id, { ...sync, ...now.sync, photos: [...done] });
  return skipped;
}

async function onlinePhoto(photo) {
  const plan = allPlans().find((p) => p.id in revs && imagesIn(p).includes(photo));
  if (!plan) return null;
  const blob = await backend.loadPhoto(plan.id, photo);
  const now = getPlan(plan.id);
  if (blob && now && now.sync) setSync(plan.id, { ...now.sync, photos: [...new Set([...(now.sync.photos || []), photo])] });
  return blob;
}

async function onList(list) {
  revs = Object.fromEntries(list.map((e) => [e.id, Math.max(e.rev, 0)]));
  known = true;
  set({ events: Object.fromEntries(list.map((e) => [e.id, e])), error: '' });
  // Events here that aren't online yet, and everything that's online.
  for (const id of new Set([...list.map((e) => e.id), ...allPlans().map((p) => p.id)])) if (id in revs || !refused.has(id)) queue.add(id);
  await run();
  // A new browser starts on an empty plan. Swap it for one you already have.
  const open = getState();
  if (!open.onboarded && !open.wedding.partner1 && !open.wedding.partner2) {
    const mine = allPlans().filter((p) => p.onboarded && p.id in revs).sort((a, b) => (b.savedAt || 0) - (a.savedAt || 0))[0];
    if (mine) { openEvent(mine.id); await removeEvent(open.id); }
  }
}

function onUser(user) {
  if (stopWatching) stopWatching();
  stopWatching = null;
  known = false;
  revs = {};
  queue.clear();
  refused.clear();
  clearTimeout(timer);
  set({ ready: true, user, events: {}, status: {}, error: '' });
  setOnlinePhotos(user ? onlinePhoto : null);
  if (user) stopWatching = backend.watch(user, onList, (err) => set({ error: explain(err) }));
}

/** Starts syncing. Tests pass a shorter wait. */
export function startCloud(waitFor = wait) {
  if (!HAS_CLOUD) return undefined;
  wait = waitFor;
  let stopUser = null;
  let stopped = false;
  (async () => {
    const loaded = await import('./cloudFirebase.js');
    if (stopped) return;
    backend = loaded;
    stopUser = backend.onUser(onUser);
  })().catch((err) => set({ ready: true, error: `Couldn't load Google sign-in. ${err.message}` }));
  const stopChanges = onPlanChange((id, origin) => { if (info.user && origin !== 'cloud' && origin !== 'removed') later(wait, id); });
  const all = () => { if (info.user) { for (const p of allPlans()) queue.add(p.id); run(); } };
  const onHide = () => { if (document.visibilityState === 'hidden' && timer) run(); };
  window.addEventListener('online', all);
  document.addEventListener('visibilitychange', onHide);
  return () => {
    stopped = true;
    clearTimeout(timer);
    stopChanges();
    if (stopUser) stopUser();
    if (stopWatching) stopWatching();
    window.removeEventListener('online', all);
    document.removeEventListener('visibilitychange', onHide);
  };
}

// ---------- things you do

/** Must be called from a click, or the browser blocks Google's window. */
export async function signIn() {
  if (!backend) return;
  try {
    await backend.signIn();
  } catch (err) {
    if (['auth/popup-closed-by-user', 'auth/cancelled-popup-request'].includes(err.code)) return;
    if (err.code === 'auth/popup-blocked') throw new Error("Your browser blocked Google's sign-in window. Allow pop-ups for this site and try again.");
    if (err.code === 'auth/unauthorized-domain') throw new Error(`Add ${window.location.hostname} to the authorized domains in Firebase (Authentication → Settings).`);
    if (err.code === 'auth/operation-not-allowed' || err.code === 'auth/configuration-not-found') throw new Error('Turn on Google as a sign-in provider in Firebase (Authentication → Sign-in method).');
    throw err;
  }
}

const settle = (work) => Promise.race([work, new Promise((done) => { setTimeout(done, 5000); })]);

export async function signOut() {
  await settle(run()); // send what's waiting
  await backend.signOutUser();
}

/** Tries again to save an event online. */
export function retry(id) {
  setStatus(id, 'saving');
  later(0, id);
}

export const invite = (id, email) => backend.invite(id, email.trim().toLowerCase());
export const removeMember = (id, email) => backend.removeMember(id, email);

/** Takes an event off this device, and offline too: for everyone if you own it, or just for you. */
export async function deleteEvent(id) {
  const online = info.events[id];
  if (online) {
    await settle(running);
    if (online.owner === info.user.uid) await backend.removeEvent(id);
    else await backend.removeMember(id, info.user.email);
    const { [id]: _, ...rest } = revs;
    revs = rest;
  }
  queue.delete(id);
  await removeEvent(id);
}
