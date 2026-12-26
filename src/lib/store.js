// App state. Each event (your wedding, an engagement party…) is one plain object,
// updated with immer. One is open at a time; that's the `state` the pages see.
//
// Every change is saved to the browser (IndexedDB) right away, and to data/events/
// through the local server when there is one. On startup whichever copy is newer wins,
// so clearing the browser, switching browsers or a missed save never loses an event.
// folder.js and cloudSync.js listen for changes here and save to their own places.
// The API key and sharing key stay in the browser only.

import { useSyncExternalStore, useEffect, useState } from 'react';
import { produce } from 'immer';
import { loadPlans, savePlan, deletePlan, getValue, setValue, deleteValue } from './db.js';
import { getPhoto, syncPhotosToDisk } from './photos.js';
import { HAS_SERVER, newId } from './util.js';

export const DEFAULT_MODEL = 'claude-opus-5';
export const SCHEMA_VERSION = 5;

// Settings that never leave this browser: not saved to files, not synced.
export const NO_SECRETS = { apiKey: '', shareKey: '' };
export function secretsOf(settings) {
  return Object.fromEntries(Object.keys(NO_SECRETS).map((k) => [k, (settings && settings[k]) || '']));
}

export function initialState() {
  return {
    id: newId('e_'),
    version: SCHEMA_VERSION,
    event: { kind: 'wedding', name: '' }, // kind: 'wedding' | 'party'
    onboarded: false,
    startedAt: null, // when planning began; deadlines are fitted between this and the wedding
    wedding: {
      partner1: '', partner2: '', date: '', dateIdeas: '', city: '',
      guestEstimate: 120, budget: 35000, style: '', priorities: [], hobbies: [], notes: '',
    },
    tasks: {},
    customTasks: [],
    vendors: [],
    payments: [],
    budget: { allocations: {}, extras: [], contributors: [] },
    guests: [],
    tables: [],
    saves: [],
    boards: [{ id: 'b_inspo', name: 'Inspiration', emoji: '✨' }],
    dayof: [],
    chat: [],
    shares: [], // what's shared with a PIN: { id, pin, name, parts }
    settings: { ...NO_SECRETS, model: DEFAULT_MODEL },
    imports: [],
    celebrated: [],
  };
}

// Brings a saved plan from any older version up to date. Add a step here
// whenever the shape of the data changes, so old plans keep loading.
export function migrate(saved) {
  const base = initialState();
  const s = {
    ...base, ...saved,
    wedding: { ...base.wedding, ...saved.wedding },
    event: { ...base.event, ...saved.event },
    settings: { ...base.settings, ...saved.settings },
    budget: { ...base.budget, ...saved.budget },
  };
  // v1 → v2: budget contributors and celebrations were added (defaults above cover it).
  // v2 → v3: remember when planning started. For older plans, use the earliest thing we have a time for.
  if (s.onboarded && !s.startedAt) {
    const times = [...s.vendors.map((v) => v.createdAt), ...Object.values(s.tasks).map((t) => t.doneAt)].filter(Boolean);
    s.startedAt = Math.min(Date.now(), ...times);
  }
  // v3 → v4: vendors keep contact dates and visits. Ones already marked Contacted have no
  // date, so they get no reminder until you add one.
  s.vendors = s.vendors.map((v) => ({ contactedOn: '', followUpOn: '', repliedOn: '', visits: [], ...v }));
  // v4 → v5: events. The plan you had becomes one (defaults above cover it).
  s.version = SCHEMA_VERSION;
  return s;
}

const plans = new Map(); // every event on this device, by id
let state = null; // the one that's open
let list = []; // for useEvents: same array until something changes
const listeners = new Set();
const changeListeners = new Set();
const dirty = new Set();
let saveTimer = null;

function emit() {
  list = [...plans.values()];
  listeners.forEach((fn) => fn());
}

// ---------- save status, for the little indicator in the sidebar

let saveStatus = 'idle'; // 'idle' | 'saving' | 'saved' | 'browser-only'
const statusListeners = new Set();
function setStatus(next) {
  if (next === saveStatus) return;
  saveStatus = next;
  statusListeners.forEach((fn) => fn());
}
export function useSaveStatus() {
  return useSyncExternalStore((fn) => { statusListeners.add(fn); return () => statusListeners.delete(fn); }, () => saveStatus);
}

async function loadDisk() {
  const none = { plans: [], legacy: null };
  if (!HAS_SERVER) return none;
  try {
    const res = await fetch('/api/plans', { cache: 'no-store' });
    return res.ok ? { ...none, ...(await res.json()) } : none;
  } catch {
    return none;
  }
}

async function saveDisk(plan) {
  if (!HAS_SERVER) return false;
  const body = JSON.stringify({ ...plan, settings: { ...plan.settings, ...NO_SECRETS } });
  try {
    const res = await fetch(`/api/plans/${encodeURIComponent(plan.id)}`, { method: 'PUT', body, headers: { 'Content-Type': 'application/json' } });
    return res.ok;
  } catch {
    return false;
  }
}

// One round of saving at a time, so an older version can't land after a newer one.
let saving = Promise.resolve();
function persist() {
  clearTimeout(saveTimer);
  saveTimer = null;
  setStatus('saving');
  saving = saving.then(saveDirty, saveDirty);
  return saving;
}

async function saveDirty() {
  const ids = [...dirty];
  dirty.clear();
  let onDisk = HAS_SERVER;
  for (const id of ids) {
    const plan = plans.get(id);
    if (!plan) continue;
    const written = await savePlan(plan).then(() => true, () => false);
    const filed = await saveDisk(plan);
    onDisk = onDisk && filed;
    if (!written && !filed) dirty.add(id); // try again with the next change
  }
  if (!dirty.size) setStatus(onDisk ? 'saved' : 'browser-only');
}

function changed(id, origin) {
  dirty.add(id);
  emit();
  clearTimeout(saveTimer);
  setStatus('saving');
  saveTimer = setTimeout(persist, 400);
  changeListeners.forEach((fn) => fn(id, origin));
}

const newer = (a, b) => (!b || (a && (a.savedAt || 0) > (b.savedAt || 0)) ? a : b);

export async function boot() {
  const [local, oldLocal, savedSettings, activeId, disk] = await Promise.all([loadPlans(), getValue('state'), getValue('settings'), getValue('active'), loadDisk()]);
  const found = new Map();
  for (const p of [...local, ...disk.plans]) found.set(p.id, newer(p, found.get(p.id)));

  // The plan from before there were events becomes one. The browser and the disk each
  // had a copy; both turn into the same event.
  const legacy = newer(oldLocal, disk.legacy);
  if (legacy) {
    const already = [...found.values()].find((p) => p.legacy);
    if (!already) { const id = newId('e_'); found.set(id, { ...legacy, id, legacy: true }); }
    else if (newer(legacy, already) === legacy) found.set(already.id, { ...legacy, id: already.id, legacy: true, sync: already.sync });
  }

  const settings = savedSettings || (oldLocal && oldLocal.settings) || (legacy && { ...legacy.settings, ...NO_SECRETS });
  for (const p of found.values()) plans.set(p.id, migrate({ ...p, settings: settings || p.settings }));
  if (!plans.size) { const first = initialState(); plans.set(first.id, first); }
  state = plans.get(activeId) || [...plans.values()].sort((a, b) => (b.savedAt || 0) - (a.savedAt || 0))[0];
  list = [...plans.values()];

  window.addEventListener('beforeunload', flush);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && saveTimer) persist(); });
  // Ask the browser not to clear our storage when disk space runs low.
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  // Bring both copies in line: write the winner everywhere, and copy photos to disk.
  if (found.size) {
    for (const id of plans.keys()) dirty.add(id);
    persist().then(() => { if (oldLocal && !dirty.size) deleteValue('state'); });
    if (settings) setValue('settings', settings);
  }
  syncPhotosToDisk();
  return state;
}

function flush() {
  // Text boxes save when you leave them, so leave the current one before closing.
  if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  if (saveTimer) persist();
}

export function getState() {
  return state;
}

// Changes the open event, or another one by id (for work that finishes after you've switched).
export function update(recipe, id = state.id) {
  const before = plans.get(id);
  if (!before) return;
  const after = produce(before, recipe);
  if (after === before) return;
  if (after.settings !== before.settings) {
    // Settings belong to this browser, not to one event.
    for (const p of plans.values()) if (p.id !== id) plans.set(p.id, { ...p, settings: after.settings });
    setValue('settings', after.settings);
  }
  setPlan({ ...after, savedAt: Date.now() });
}

function setPlan(plan, origin) {
  plans.set(plan.id, plan);
  if (state.id === plan.id) state = plan;
  changed(plan.id, origin);
}

export async function replaceState(next) {
  putPlan({ ...next, id: state.id, legacy: state.legacy, sync: state.sync });
  await persist();
}

// ---------- events

export const allPlans = () => list;
export const getPlan = (id) => plans.get(id) || null;

/** Adds an event, or replaces one with the same id. `origin` says who's writing it. */
export function putPlan(plan, origin) {
  setPlan({ ...migrate(plan), settings: state.settings, savedAt: Date.now() }, origin);
}

// Bookkeeping for cloudSync.js, kept with the event so the two are always saved together.
export function setSync(id, sync) {
  const plan = plans.get(id);
  if (plan) setPlan({ ...plan, sync }, 'cloud');
}

export function openEvent(id) {
  if (!plans.has(id) || state.id === id) return;
  // Save the text box you're in to the event it belongs to.
  if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  state = plans.get(id);
  setValue('active', id);
  emit();
}

/** Takes an event off this device. There's always one open, so the last leaves a fresh start. */
export async function removeEvent(id) {
  if (!plans.has(id)) return;
  if (state.id === id) {
    let next = [...plans.values()].find((p) => p.id !== id);
    if (!next) { next = { ...initialState(), settings: state.settings }; plans.set(next.id, next); }
    state = next;
    setValue('active', next.id);
  }
  plans.delete(id);
  dirty.delete(id);
  emit();
  await saving;
  await deletePlan(id);
  if (HAS_SERVER) await fetch(`/api/plans/${encodeURIComponent(id)}`, { method: 'DELETE' }).catch(() => {});
  changeListeners.forEach((fn) => fn(id, 'removed'));
}

export function useEvents() {
  return useSyncExternalStore(subscribe, () => list);
}

/** Calls fn(id, origin) whenever an event changes. */
export function onPlanChange(fn) {
  changeListeners.add(fn);
  return () => changeListeners.delete(fn);
}

export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function useAppState() {
  return useSyncExternalStore(subscribe, () => state);
}

// ---------- photos

const urlCache = new Map();

export async function imageUrl(id) {
  if (!id) return null;
  if (urlCache.has(id)) return urlCache.get(id);
  const record = await getPhoto(id);
  const url = record ? URL.createObjectURL(record.blob) : null;
  // A photo that isn't here yet may still arrive from the other person's device.
  if (url) urlCache.set(id, url);
  return url;
}

export function forgetImageUrl(id) {
  const url = urlCache.get(id);
  if (url) URL.revokeObjectURL(url);
  urlCache.delete(id);
}

// A stored photo by id, or a remote photo URL as a fallback.
export function useImage(imageId, fallbackUrl) {
  const [url, setUrl] = useState(() => (imageId && urlCache.get(imageId)) || null);
  useEffect(() => {
    let live = true;
    if (imageId) imageUrl(imageId).then((u) => live && setUrl(u));
    else setUrl(null);
    return () => { live = false; };
  }, [imageId]);
  return url || fallbackUrl || null;
}
