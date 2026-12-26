// Saving to a folder you choose (Chrome and Edge on a computer). Lovebird keeps
// lovebird.json and a photos/ folder there up to date as you make changes. If the
// folder is in iCloud Drive, Dropbox or Google Drive, that backs it up too.

import { useSyncExternalStore } from 'react';
import { getAllImages, getValue, setValue, deleteValue, putImage } from './db.js';
import { getPlan, onPlanChange, putPlan } from './store.js';
import { fileContents, parseFile } from './backup.js';

export const CAN_USE_FOLDER = typeof window !== 'undefined' && 'showDirectoryPicker' in window;
const FILE = 'lovebird.json';
const EXT = { 'image/webp': '.webp', 'image/jpeg': '.jpg', 'image/png': '.png', 'image/gif': '.gif', 'image/svg+xml': '.svg', 'image/avif': '.avif' };

// state: 'none' | 'paused' (the browser wants you to allow it again) | 'saving' | 'saved' | 'error'
let info = { state: 'none', name: '', error: '' };
const listeners = new Set();
function set(patch) {
  info = { ...info, ...patch };
  listeners.forEach((fn) => fn());
}
export function useFolder() {
  return useSyncExternalStore((fn) => { listeners.add(fn); return () => listeners.delete(fn); }, () => info);
}

let handle = null;
let written = new Set(); // photo file names already in the folder
let timer = null;
let running = Promise.resolve();

async function writeFile(dir, name, data) {
  const out = await (await dir.getFileHandle(name, { create: true })).createWritable();
  try {
    await out.write(data);
    await out.close(); // the old file is only replaced here, so a crash can't leave half a file
  } catch (err) {
    await out.abort().catch(() => {});
    throw err;
  }
}

const photoName = (img) => encodeURIComponent(img.id) + (EXT[img.blob.type] || '');

async function writeAll() {
  if (!handle) return;
  set({ state: 'saving' });
  try {
    const photos = await handle.getDirectoryHandle('photos', { create: true });
    for (const img of await getAllImages()) {
      const name = photoName(img);
      if (written.has(name)) continue;
      await writeFile(photos, name, img.blob);
      written.add(name);
    }
    await writeFile(handle, FILE, JSON.stringify(fileContents(), null, 2));
    set({ state: 'saved', error: '' });
  } catch (err) {
    if (err.name === 'NotAllowedError') set({ state: 'paused' });
    else set({ state: 'error', error: err.name === 'NotFoundError' ? "The folder isn't there any more. Choose it again." : err.message });
  }
}

function queueWrite() {
  clearTimeout(timer);
  timer = null;
  running = running.then(writeAll, writeAll);
  return running;
}

// Takes anything newer from the folder first, so opening Lovebird on another computer
// picks up where you left off rather than overwriting it.
async function readAll() {
  let file = null;
  try {
    file = await (await handle.getFileHandle(FILE)).getFile();
  } catch (err) {
    if (err.name !== 'NotFoundError') throw err;
  }
  const text = file ? await file.text() : '';
  const saved = text.trim() ? parseFile(text) : null;

  written = new Set();
  const have = new Set((await getAllImages()).map((img) => img.id));
  const photos = await handle.getDirectoryHandle('photos', { create: true });
  for await (const [name, entry] of photos.entries()) {
    if (entry.kind !== 'file' || name.startsWith('.')) continue;
    written.add(name);
    let id;
    try { id = decodeURIComponent(name.replace(/\.(webp|jpg|png|gif|svg|avif)$/, '')); } catch { continue; } // not one of ours
    if (!have.has(id)) { const blob = await entry.getFile(); await putImage({ id, blob: new Blob([await blob.arrayBuffer()], { type: blob.type }), type: blob.type }); }
  }

  for (const plan of (saved && saved.events) || []) {
    const now = getPlan(plan.id);
    if (!now || (plan.savedAt || 0) > (now.savedAt || 0)) putPlan({ ...plan, sync: now ? now.sync : undefined, legacy: now ? now.legacy : undefined }, 'folder');
  }
}

async function connect(next) {
  handle = next;
  set({ state: 'saving', name: handle.name, error: '' });
  try {
    await readAll();
  } catch (err) {
    // Never write over a file we couldn't read.
    handle = null;
    set({ state: 'error', error: `Couldn't read ${FILE} in “${next.name}”, so nothing was changed there. ${err.message}` });
    return;
  }
  await queueWrite();
}

/** Must be called from a click. */
export async function chooseFolder() {
  let next;
  try {
    next = await window.showDirectoryPicker({ id: 'lovebird', mode: 'readwrite', startIn: 'documents' });
  } catch (err) {
    if (err.name === 'AbortError') return; // closed the picker
    throw err;
  }
  await setValue('folder', next);
  await connect(next);
}

/** Must be called from a click: browsers ask again after a restart. */
export async function resumeFolder() {
  const saved = await getValue('folder');
  if (!saved) return;
  if ((await saved.requestPermission({ mode: 'readwrite' })) === 'granted') await connect(saved);
}

export async function forgetFolder() {
  clearTimeout(timer);
  timer = null;
  handle = null;
  await deleteValue('folder');
  set({ state: 'none', name: '', error: '' });
}

export function startFolder() {
  if (!CAN_USE_FOLDER) return undefined;
  (async () => {
    const saved = await getValue('folder');
    if (!saved || handle) return;
    if ((await saved.queryPermission({ mode: 'readwrite' })) === 'granted') await connect(saved);
    else set({ state: 'paused', name: saved.name });
  })().catch((err) => set({ state: 'error', error: err.message }));
  const stop = onPlanChange(() => {
    if (!handle) return;
    clearTimeout(timer);
    timer = setTimeout(queueWrite, 1000);
  });
  const onHide = () => { if (document.visibilityState === 'hidden' && timer) queueWrite(); };
  document.addEventListener('visibilitychange', onHide);
  return () => { stop(); document.removeEventListener('visibilitychange', onHide); };
}
