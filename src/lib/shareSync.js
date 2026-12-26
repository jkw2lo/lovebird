// Keeps shared copies up to date: a few seconds after you change something that's
// shared, the new version goes online.

import { useSyncExternalStore } from 'react';
import { allPlans, getPlan, getState, subscribe, update } from './store.js';
import { SHARE_API } from '../config.js';
import { buildShare, callShare } from './share.js';

const WAIT = 5000;
const RETRY = 60000;

// What this browser last put online for each share, as a fingerprint.
const memory = (id) => `lovebird:shared:${id}`;
const remember = (id, print) => { try { localStorage.setItem(memory(id), print); } catch { /* private window */ } };
const recall = (id) => { try { return localStorage.getItem(memory(id)); } catch { return null; } };
const forget = (id) => { try { localStorage.removeItem(memory(id)); } catch { /* private window */ } };
async function fingerprint(content) {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(content)));
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

let status = {}; // share id → 'updating' | 'ok' | an error message
const listeners = new Set();
function setStatus(id, value) {
  if (status[id] === value) return;
  status = { ...status, [id]: value };
  listeners.forEach((fn) => fn());
}
export function useShareStatus() {
  return useSyncExternalStore((fn) => { listeners.add(fn); return () => listeners.delete(fn); }, () => status);
}

let timer = null;
let running = null;
function later(ms) {
  clearTimeout(timer);
  timer = setTimeout(syncShares, ms);
}

export function syncShares() {
  clearTimeout(timer);
  // One round at a time, so an older version can't land after a newer one.
  running = (running || Promise.resolve()).then(round, round);
  return running;
}

async function round() {
  const key = getState().settings.shareKey;
  if (!key) return;
  for (const { id, event } of allPlans().flatMap((p) => p.shares.map((s) => ({ id: s.id, event: p.id })))) {
    const plan = getPlan(event);
    const share = plan && plan.shares.find((s) => s.id === id);
    if (!share) continue;
    try {
      const content = await buildShare(plan, share);
      const print = await fingerprint(content);
      const last = recall(id);
      // A plan just moved here from another device: wait for a real change before
      // replacing what's online, in case this copy is the older one.
      if (last === null) { remember(id, print); continue; }
      if (last === print) { setStatus(id, 'ok'); continue; }
      setStatus(id, 'updating');
      await callShare('PUT', `/shares/${id}`, { key, body: { content } });
      remember(id, print);
      setStatus(id, 'ok');
    } catch (err) {
      setStatus(id, err.message);
      if (err.status !== 404 && err.status !== 401 && err.status !== 413) later(RETRY);
    }
  }
}

export function startShareSync() {
  if (!SHARE_API) return undefined;
  const soon = () => { if (allPlans().some((p) => p.shares.length)) later(WAIT); };
  const stop = subscribe(soon);
  window.addEventListener('online', soon);
  syncShares();
  return () => { stop(); window.removeEventListener('online', soon); clearTimeout(timer); };
}

// ---------- making and stopping shares

const keyNow = () => getState().settings.shareKey;

export async function createShare(name, parts) {
  const content = await buildShare(getState(), { parts });
  const { id, pin } = await callShare('POST', '/shares', { key: keyNow(), body: { content } });
  remember(id, await fingerprint(content));
  update((s) => { s.shares.push({ id, pin, name, parts, createdAt: Date.now() }); });
  setStatus(id, 'ok');
}

export function editShare(id, patch) {
  update((s) => { Object.assign(s.shares.find((x) => x.id === id), patch); });
  if (recall(id) === null) remember(id, '');
  return syncShares();
}

export async function changePin(id) {
  const { pin } = await callShare('POST', `/shares/${id}/pin`, { key: keyNow() });
  update((s) => { s.shares.find((x) => x.id === id).pin = pin; });
}

export async function stopShare(id) {
  await callShare('DELETE', `/shares/${id}`, { key: keyNow() });
  forget(id);
  update((s) => { s.shares = s.shares.filter((x) => x.id !== id); });
}
