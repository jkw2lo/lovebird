// What a shared copy contains, and talking to the PIN service.
//
// A share only ever holds what's listed here, field by field. Add a field on purpose;
// never pass a whole guest, vendor or save through.

import { SHARE_API } from '../config.js';
import { CATEGORY_BY_KEY } from '../data/categories.js';
import { allTasks, budgetSummary, eventTitle, phasesFor, seatableGuests, taskStatus } from './derive.js';
import { getPhoto } from './photos.js';
import { fullName } from './util.js';

export const PARTS = [
  { key: 'timeline', label: 'Day-of timeline', hint: 'Times, what happens, who, and your notes on each' },
  { key: 'contacts', label: 'Booked vendors', hint: 'Names, contact person, phone and email. No prices.' },
  { key: 'seating', label: 'Seating', hint: 'Who sits at each table' },
  { key: 'guests', label: 'Guest list', hint: 'Names, households and replies. No addresses, emails or phone numbers.' },
  { key: 'meals', label: 'Meals', hint: 'Meal choices, dietary needs and tables for guests who are coming' },
  { key: 'plan', label: 'Plan', hint: 'Your steps and which are done. No notes.' },
  { key: 'budget', label: 'Budget', hint: 'Totals, and what is committed and paid in each category' },
];
export const boardPart = (id) => `board:${id}`;

const BUILD = {
  timeline: (s) => [...s.dayof].sort((a, b) => (a.time || '99').localeCompare(b.time || '99')).map((r) => ({ time: r.time, title: r.title, who: r.who || '', notes: r.notes || '' })),
  contacts: (s) => s.vendors.filter((v) => v.status === 'booked').map((v) => ({ kind: CATEGORY_BY_KEY[v.category].label, name: v.name, person: v.contactName, phone: v.phone, email: v.email })),
  seating: (s) => { const guests = seatableGuests(s); return s.tables.map((t) => ({ name: t.name, guests: guests.filter((g) => g.tableId === t.id).map(fullName) })); },
  guests: (s) => s.guests.map((g) => ({ name: fullName(g), party: g.party, rsvp: g.rsvp })),
  meals: (s) => { const table = Object.fromEntries(s.tables.map((t) => [t.id, t.name])); return s.guests.filter((g) => g.rsvp === 'yes').map((g) => ({ name: fullName(g), meal: g.meal, dietary: g.dietary, child: !!g.child, table: table[g.tableId] || '' })); },
  plan: (s) => {
    const steps = allTasks(s).map((t) => ({ t, st: taskStatus(s, t) })).filter((x) => !x.st.skipped);
    return phasesFor(s).map((p) => ({ name: p.label, steps: steps.filter((x) => x.t.phase === p.key).map((x) => ({ title: x.t.title, done: !!x.st.done })) })).filter((p) => p.steps.length);
  },
  budget: (s) => { const b = budgetSummary(s); return { total: b.total, committed: b.committed, paid: b.paid, lines: b.lines.filter((l) => l.allocated || l.committed).map((l) => ({ label: l.label, target: l.allocated, committed: l.committed, paid: l.paid })) }; },
};

// Small copies of your saved photos, made once each.
const thumbs = new Map();
function thumb(imageId) {
  if (!thumbs.has(imageId)) thumbs.set(imageId, makeThumb(imageId).catch(() => ''));
  return thumbs.get(imageId);
}
async function makeThumb(imageId) {
  const photo = await getPhoto(imageId);
  if (!photo) return '';
  const bitmap = await createImageBitmap(photo.blob);
  const scale = Math.min(1, 360 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const webp = canvas.toDataURL('image/webp', 0.7);
  return webp.startsWith('data:image/webp') ? webp : canvas.toDataURL('image/jpeg', 0.7);
}

const PHOTO_ROOM = 1_300_000; // leaves space for everything else under the service's limit

export async function buildShare(state, share) {
  const w = state.wedding;
  const parts = PARTS.filter((p) => share.parts.includes(p.key)).map((p) => ({ kind: p.key, title: p.label, data: BUILD[p.key](state) }));
  let room = PHOTO_ROOM;
  for (const b of state.boards.filter((x) => share.parts.includes(boardPart(x.id)))) {
    const data = [];
    for (const s of state.saves.filter((x) => x.boardId === b.id)) {
      let image = s.imageId ? await thumb(s.imageId) : '';
      if (image.length > room) image = '';
      room -= image.length;
      data.push({ title: s.title, url: s.url, site: s.siteName, price: s.price, notes: s.notes, image: image || (/^https:/i.test(s.imageUrl || '') ? s.imageUrl : '') });
    }
    parts.push({ kind: 'board', title: `${b.emoji} ${b.name}`, data });
  }
  return { v: 1, couple: eventTitle(state), date: w.date, city: w.city, parts };
}

// ---------- the PIN service

export async function callShare(method, path, { key, body } = {}) {
  let res;
  try {
    res = await fetch(SHARE_API + path, { method, cache: 'no-store', headers: { ...(key ? { Authorization: `Bearer ${key}` } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
  } catch {
    throw new Error("Couldn't reach the sharing service. Check your connection.");
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error || 'The sharing service had a problem.'), { status: res.status });
  return data;
}

export const showPin = (pin) => `${pin.slice(0, 4)} ${pin.slice(4)}`;
