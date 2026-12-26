// Everything computed from the plan: due dates, what's next, budget totals, headcounts.

import { TASKS, PHASES, PHASE_BEFORE } from '../data/plan.js';
import { PARTY_TASKS, PARTY_PHASES, PARTY_ESSENTIALS, PARTY_SPLIT } from '../data/party.js';
import { CATEGORIES, BUDGET_LINES } from '../data/categories.js';
import { parseDay, addDays, today, daysBetween, dayString } from './util.js';

// ---------- what kind of event it is

export const isParty = (state) => state.event.kind === 'party';
export const tasksFor = (state) => (isParty(state) ? PARTY_TASKS : TASKS);
export const phasesFor = (state) => (isParty(state) ? PARTY_PHASES : PHASES);
// When a step you add yourself is due, by phase.
export const phaseBefore = (state, key) => (isParty(state) ? PARTY_PHASES.find((p) => p.key === key).before : PHASE_BEFORE[key]);
export const essentialsFor = (state) => CATEGORIES.filter((c) => (isParty(state) ? PARTY_ESSENTIALS.includes(c.key) : c.essential));
export const budgetLinesFor = (state) => (isParty(state) ? BUDGET_LINES.map((l) => ({ ...l, budgetPct: PARTY_SPLIT[l.key] || 0 })) : BUDGET_LINES);
// "wedding" or "party", for use in a sentence.
export const eventWord = (state) => (isParty(state) ? 'party' : 'wedding');

// ---------- tasks

export function allTasks(state) {
  const custom = state.customTasks.map((t) => ({ ...t, custom: true, tips: [], why: '' }));
  const order = Object.fromEntries(phasesFor(state).map((p, i) => [p.key, i]));
  return [...tasksFor(state), ...custom].sort((a, b) => order[a.phase] - order[b.phase] || b.before - a.before);
}

export function bookedVendor(state, category) {
  return state.vendors.find((v) => v.category === category && v.status === 'booked') || null;
}

// The plan is written for couples with 13 months or more. With less time than that,
// squeeze it into the time there is, so nothing is late on the day you start. The last
// 60 days (invitations, headcounts, license) keep their real timing where they can;
// everything earlier shares out the rest.
// A party needs about three months, and its last two weeks are the ones that stay put.
const timing = (state) => (isParty(state) ? { full: 95, fixed: 14 } : { full: 400, fixed: 60 });

function daysBefore(state, wedding, before) {
  const { full, fixed } = timing(state);
  const lead = daysBetween(startDay(state), wedding);
  if (before <= 0 || lead <= 0 || lead >= full) return before;
  const end = Math.min(fixed, Math.floor(lead / 2));
  if (before <= fixed) return Math.round((before * end) / fixed);
  const start = Math.max(end, lead - 7); // a week's grace before the first step is due
  return Math.round(end + ((Math.min(before, full) - fixed) * (start - end)) / (full - fixed));
}

function startDay(state) {
  if (!state.startedAt) return today();
  const d = new Date(state.startedAt);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

export function shortNotice(state) {
  const wedding = parseDay(state.wedding.date);
  if (!wedding || isParty(state)) return false;
  const lead = daysBetween(startDay(state), wedding);
  return lead > 0 && lead < timing(state).full - 60;
}

export function taskDue(state, task) {
  const wedding = parseDay(state.wedding.date);
  if (!wedding) return null;
  return addDays(wedding, -daysBefore(state, wedding, task.before));
}

// When a phase happens: real months once there's a date, a rule of thumb until then.
export function phaseWhen(state, phase) {
  if (!state.wedding.date || ['week', 'after'].includes(phase.key)) return phase.when;
  const dues = tasksFor(state).filter((t) => t.phase === phase.key).map((t) => taskDue(state, t));
  const from = new Date(Math.min(...dues));
  const to = new Date(Math.max(...dues));
  const month = (d, year) => d.toLocaleDateString('en-US', { month: 'short', ...(year ? { year: 'numeric' } : {}) });
  if (month(from, true) === month(to, true)) return month(to, true);
  return `${month(from, from.getFullYear() !== to.getFullYear())} – ${month(to, true)}`;
}

// Steps the app can see are finished from your data, so you don't have to tick them.
const AUTO_DONE = {
  setDate: (s) => !!s.wedding.date,
  dateRange: (s) => !!(s.wedding.date || s.wedding.dateIdeas.trim()),
  guestDraft: (s) => s.guests.length >= Math.max(10, s.wedding.guestEstimate * 0.6),
  addresses: (s) => s.guests.length > 0 && s.guests.filter((g) => g.address).length >= s.guests.length * 0.9,
  mailInvites: (s) => s.guests.length > 0 && s.guests.filter((g) => g.rsvp !== 'not_sent').length >= s.guests.length * 0.9,
  chaseRsvps: (s) => s.guests.length > 0 && s.guests.every((g) => g.rsvp === 'yes' || g.rsvp === 'no'),
  seating: (s) => s.tables.length > 0 && s.guests.some((g) => g.rsvp === 'yes') && s.guests.filter((g) => g.rsvp === 'yes').every((g) => g.tableId),
  timelineDraft: (s) => s.dayof.length >= 5,
};

export function taskStatus(state, task) {
  const record = (task.custom ? task : state.tasks[task.id]) || {};
  const autoVendor = task.books ? bookedVendor(state, task.books) : null;
  const autoDone = !!(AUTO_DONE[task.id] && AUTO_DONE[task.id](state));
  let done = !!record.done || !!autoVendor || autoDone;
  const skipped = !done && !!record.skipped;
  const due = taskDue(state, task);
  const daysLeft = due ? daysBetween(today(), due) : null;
  return { done, skipped, autoVendor, autoDone: autoDone && !record.done, due, daysLeft, notes: record.notes || '' };
}

// When there's no date yet, pretend the wedding is 13 months out so the order still makes sense.
function effectiveDaysLeft(state, task) {
  const s = taskStatus(state, task);
  if (s.daysLeft !== null) return s.daysLeft;
  return timing(state).full - 5 - task.before;
}

// The handful of steps to focus on now: overdue or coming due, in plan order.
export function focusTasks(state, limit = 4) {
  const open = allTasks(state).filter((t) => {
    const s = taskStatus(state, t);
    return !s.done && !s.skipped;
  });
  // Anything due in the next ~10 weeks (or overdue), and always at least the next few in order.
  const soon = open.filter((t) => effectiveDaysLeft(state, t) <= 70);
  const list = soon.length >= limit ? soon : [...soon, ...open.filter((t) => !soon.includes(t))];
  return list.slice(0, limit);
}

// The one step to do now: the first that isn't optional, if there is one.
export function nextStep(state) {
  const list = focusTasks(state, 12);
  return list.find((t) => !t.optional) || list[0] || null;
}

export function phaseProgress(state) {
  const tasks = allTasks(state);
  return phasesFor(state).map((phase) => {
    const items = tasks.filter((t) => t.phase === phase.key);
    const statuses = items.map((t) => taskStatus(state, t));
    const relevant = statuses.filter((s) => !s.skipped);
    return { ...phase, total: relevant.length, done: relevant.filter((s) => s.done).length, items };
  });
}

export function overallProgress(state) {
  const statuses = allTasks(state).map((t) => taskStatus(state, t)).filter((s) => !s.skipped);
  return { done: statuses.filter((s) => s.done).length, total: statuses.length };
}

// The phase you're currently in: the first with a step left that isn't optional.
export function currentPhase(state) {
  const progress = phaseProgress(state);
  const open = (p) => p.items.some((t) => { const s = taskStatus(state, t); return !t.optional && !s.done && !s.skipped; });
  return progress.find(open) || progress.find((p) => p.done < p.total) || progress[progress.length - 1];
}

// ---------- vendors & quotes

export function chosenQuote(vendor) {
  if (!vendor.quotes || !vendor.quotes.length) return null;
  return vendor.quotes.find((q) => q.id === vendor.chosenQuoteId) || vendor.quotes[0];
}

export function vendorCost(vendor) {
  const q = chosenQuote(vendor);
  return q && q.total ? Number(q.total) : null;
}

export function vendorsIn(state, category) {
  return state.vendors.filter((v) => v.category === category);
}

// Vendors you've written to who haven't answered, soonest reminder first.
export function vendorFollowUps(state) {
  const now = today();
  return state.vendors
    .filter((v) => v.status === 'contacted' && v.followUpOn && !v.repliedOn)
    .map((v) => ({ vendor: v, daysLeft: daysBetween(now, parseDay(v.followUpOn)) }))
    .sort((a, b) => a.daysLeft - b.daysLeft);
}

// Calls, tours and tastings that have a day and aren't done, in order.
export function vendorVisits(state) {
  const now = today();
  return state.vendors
    .filter((v) => v.status !== 'passed')
    .flatMap((v) => (v.visits || []).filter((x) => x.on && !x.done).map((x) => ({ ...x, vendor: v, daysLeft: daysBetween(now, parseDay(x.on)) })))
    .sort((a, b) => `${a.on} ${a.time || '99'}`.localeCompare(`${b.on} ${b.time || '99'}`));
}

// ---------- budget

export function budgetSummary(state) {
  const total = Number(state.wedding.budget) || 0;
  const lines = budgetLinesFor(state).map((line) => {
    const allocated = state.budget.allocations[line.key] ?? Math.round((total * line.budgetPct) / 100);
    const booked = state.vendors.filter((v) => v.category === line.key && v.status === 'booked');
    const vendorCommitted = booked.reduce((sum, v) => sum + (vendorCost(v) || 0), 0);
    const extras = state.budget.extras.filter((e) => (e.category || 'other') === line.key);
    const extrasCommitted = extras.reduce((sum, e) => sum + (Number(e.amount) || 0), 0);
    const vendorIds = new Set(booked.map((v) => v.id));
    const paid = state.payments.filter((p) => p.paid && ((p.vendorId && vendorIds.has(p.vendorId)) || (!p.vendorId && (p.category || 'other') === line.key))).reduce((s, p) => s + (Number(p.amount) || 0), 0)
      + extras.filter((e) => e.paid).reduce((s, e) => s + (Number(e.amount) || 0), 0);
    return { ...line, allocated, committed: vendorCommitted + extrasCommitted, paid, booked, extras };
  })
    // A party has no rings or officiant unless you add them.
    .filter((l) => !isParty(state) || l.budgetPct || l.allocated || l.committed || l.paid);
  const allocated = lines.reduce((s, l) => s + l.allocated, 0);
  const committed = lines.reduce((s, l) => s + l.committed, 0);
  const paid = lines.reduce((s, l) => s + l.paid, 0);
  return { total, lines, allocated, committed, paid, remaining: total - committed };
}

export function upcomingPayments(state, days = 60) {
  const now = today();
  return state.payments
    .filter((p) => !p.paid && p.due)
    .map((p) => ({ ...p, daysLeft: daysBetween(now, parseDay(p.due)), vendor: state.vendors.find((v) => v.id === p.vendorId) }))
    .filter((p) => p.daysLeft <= days)
    .sort((a, b) => a.daysLeft - b.daysLeft);
}

// ---------- guests

export function guestStats(state) {
  const g = state.guests;
  const invited = g.filter((x) => x.rsvp !== 'not_sent');
  const yes = g.filter((x) => x.rsvp === 'yes');
  const meals = {};
  for (const x of yes) if (x.meal) meals[x.meal] = (meals[x.meal] || 0) + 1;
  return {
    total: g.length,
    invited: invited.length,
    planning: g.length - invited.length,
    yes: yes.length,
    no: g.filter((x) => x.rsvp === 'no').length,
    pending: g.filter((x) => x.rsvp === 'pending').length,
    kids: g.filter((x) => x.child).length,
    aList: g.filter((x) => x.list !== 'B').length,
    bList: g.filter((x) => x.list === 'B').length,
    p1: g.filter((x) => x.side === 'p1').length,
    p2: g.filter((x) => x.side === 'p2').length,
    both: g.filter((x) => x.side === 'both').length,
    meals,
    dietary: yes.filter((x) => x.dietary).length,
    // Rough expected turnout: confirmed + 85% of pending + 85% of not-yet-sent.
    expected: Math.round(yes.length + 0.85 * g.filter((x) => x.rsvp === 'pending' || x.rsvp === 'not_sent').length),
  };
}

// People who should get a seat: everyone except declines.
export function seatableGuests(state) {
  return state.guests.filter((g) => g.rsvp !== 'no');
}

export function sideLabel(state, side) {
  const { partner1, partner2 } = state.wedding;
  if (side === 'p1') return partner1 || 'Partner 1';
  if (side === 'p2') return partner2 || 'Partner 2';
  return 'Both';
}

// What to call an event in a list or a heading: its name if it has one, or the couple.
export function eventTitle(state) {
  return state.event.name || (isParty(state) ? 'Party' : coupleName(state));
}

export function coupleName(state) {
  const { partner1, partner2 } = state.wedding;
  if (partner1 && partner2) return `${partner1} & ${partner2}`;
  return partner1 || partner2 || 'Your wedding';
}

export function daysToGo(state) {
  const d = parseDay(state.wedding.date);
  return d ? daysBetween(today(), d) : null;
}

export { CATEGORIES, dayString };
