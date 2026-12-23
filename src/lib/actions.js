// Changes that several pages make, each with a way to take it back.

import { update, getState } from './store.js';
import { daysToGo } from './derive.js';
import { addDays, dayString, parseDay, today, fmtDate } from './util.js';
import { toast } from '../components/ui.jsx';

export function setTask(task, patch) {
  update((s) => {
    if (task.custom) {
      const t = s.customTasks.find((c) => c.id === task.id);
      if (t) Object.assign(t, patch);
    } else s.tasks[task.id] = { ...(s.tasks[task.id] || {}), ...patch };
  });
}

export function completeStep(task) {
  setTask(task, { done: true, doneAt: Date.now(), skipped: false });
  toast(`Done: ${task.title}`, { label: 'Undo', run: () => setTask(task, { done: false }) });
}

// Deletes items from a list and offers Undo, which puts them back where they were
// without touching anything else you changed in the meantime.
// `getList` finds the list in the state; it may return undefined if its owner is gone.
export function removeItems(getList, ids, message) {
  const gone = new Set([].concat(ids));
  const removed = [];
  update((s) => {
    const list = getList(s);
    if (!list) return;
    list.forEach((item, index) => { if (gone.has(item.id)) removed.push({ index, item: JSON.parse(JSON.stringify(item)) }); });
    for (const { index } of [...removed].reverse()) list.splice(index, 1);
  });
  toast(message, { label: 'Undo', run: () => update((s) => {
    const list = getList(s);
    if (list) for (const { index, item } of removed) list.splice(Math.min(index, list.length), 0, item);
  }) });
}

export function deletePayment(p) {
  removeItems((s) => s.payments, p.id, `Deleted ${p.label ? `“${p.label}”` : 'the payment'}`);
}

export function setVendor(id, patch) {
  update((s) => { const v = s.vendors.find((x) => x.id === id); if (v) Object.assign(v, typeof patch === 'function' ? patch(v) : patch); });
}

// When to chase a vendor who hasn't answered: a week, or three days if the wedding is close.
export function replyWait(from) {
  const left = daysToGo(getState());
  return dayString(addDays(parseDay(from), left !== null && left < 60 ? 3 : 7));
}

function contactFields({ status, contactedOn, followUpOn, repliedOn }) {
  return { status, contactedOn: contactedOn || '', followUpOn: followUpOn || '', repliedOn: repliedOn || '' };
}

// You wrote or called, for the first time or again: start waiting from today.
export function reachedOut(vendor) {
  const before = contactFields(vendor);
  const contactedOn = dayString(today());
  const followUpOn = replyWait(contactedOn);
  setVendor(vendor.id, { status: 'contacted', contactedOn, followUpOn, repliedOn: '' });
  toast(`If there's no reply, we'll remind you ${fmtDate(followUpOn, { month: 'short', day: 'numeric' })}`, { label: 'Undo', run: () => setVendor(vendor.id, before) });
}

export function gotReply(vendor) {
  const before = contactFields(vendor);
  setVendor(vendor.id, { repliedOn: dayString(today()), followUpOn: '' });
  toast(`${vendor.name || 'They'} replied`, { label: 'Undo', run: () => setVendor(vendor.id, before) });
}

export function finishVisit(vendor, visit) {
  const mark = (done) => setVendor(vendor.id, (v) => ({ visits: v.visits.map((x) => (x.id === visit.id ? { ...x, done } : x)) }));
  mark(true);
  toast('Marked done', { label: 'Undo', run: () => mark(false) });
}

// Un-booking also clears payments you haven't made, so they stop showing as due.
export function unbook(vendor, status = 'quoted') {
  let dropped = [];
  update((s) => {
    s.vendors.find((v) => v.id === vendor.id).status = status;
    dropped = JSON.parse(JSON.stringify(s.payments.filter((p) => p.vendorId === vendor.id && !p.paid)));
    s.payments = s.payments.filter((p) => p.vendorId !== vendor.id || p.paid);
  });
  toast(dropped.length ? `${vendor.name} is no longer booked, and unpaid payments were removed` : `${vendor.name} is no longer booked`, {
    label: 'Undo',
    run: () => update((s) => {
      const v = s.vendors.find((x) => x.id === vendor.id);
      if (!v) return;
      v.status = 'booked';
      s.payments.push(...dropped);
    }),
  });
}
