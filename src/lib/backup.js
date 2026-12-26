// Lovebird files: one JSON file with every event. Used for backups (photos included)
// and for the copy kept in a folder you choose (photos next to it, see folder.js).
// The API key and sharing key are left out.

import { getAllImages, getValue, setValue } from './db.js';
import { storePhoto } from './photos.js';
import { getState, getPlan, allPlans, putPlan, replaceState, initialState, NO_SECRETS } from './store.js';
import { download, dayString, today } from './util.js';

function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

// Everything worth keeping: events you've started, without this device's own bookkeeping.
export function fileContents(extra = {}) {
  const events = allPlans().filter((p) => p.onboarded).map(({ sync, legacy, ...p }) => ({ ...p, settings: { ...p.settings, ...NO_SECRETS } }));
  return { app: 'lovebird', version: 2, savedAt: new Date().toISOString(), events, ...extra };
}

const LAST = 'lastBackup';
export const lastBackup = () => getValue(LAST);

export async function exportBackup() {
  const images = [];
  for (const img of await getAllImages()) images.push({ ...img, blob: undefined, dataUrl: await blobToDataUrl(img.blob) });
  download(`lovebird-backup-${dayString(today())}.json`, JSON.stringify(fileContents({ images })));
  await setValue(LAST, Date.now());
}

/** Reads and checks a Lovebird file without changing anything. */
export function parseFile(text) {
  const file = JSON.parse(text);
  if (file.app === 'magpie') throw new Error('That is a Magpie backup. Use “Import from Magpie” instead.');
  if (file.app !== 'lovebird' || !(file.state || Array.isArray(file.events))) throw new Error('That file is not a Lovebird backup.');
  return file;
}

// Shares made since the backup are still online, so keep them where you can stop them.
function withShares(plan, now) {
  const old = plan.shares || [];
  const current = now ? now.shares : [];
  return { ...plan, shares: [...current, ...old.filter((s) => !current.some((x) => x.id === s.id))] };
}

/** Puts a backup back. Events that aren't in it are left alone. */
export async function importBackup(backup) {
  for (const img of backup.images || []) {
    const blob = await (await fetch(img.dataUrl)).blob();
    const { dataUrl, blob: _, ...rest } = img;
    await storePhoto(blob, { ...rest, resize: false });
  }
  // Backups from before there were events hold one plan, which replaces the open one.
  if (backup.state) return replaceState({ ...initialState(), ...withShares(backup.state, getState()) });
  for (const plan of backup.events) {
    const now = getPlan(plan.id);
    putPlan({ ...withShares(plan, now), sync: now ? now.sync : undefined, legacy: now ? now.legacy : undefined });
  }
}
