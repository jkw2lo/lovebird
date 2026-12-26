// Making a new event alongside the ones you have.

import { getPlan, getState, initialState, openEvent, putPlan } from './store.js';
import { newId } from './util.js';

// The same people, as if they hadn't been asked yet. Contact details, dietary needs and
// who came with whom carry over; replies, tables, meals and gifts belong to the other event.
export function copyGuests(guests) {
  const ids = new Map(guests.map((g) => [g.id, newId('g_')]));
  return guests.map((g) => ({ ...g, id: ids.get(g.id), plusOneOf: ids.get(g.plusOneOf) || null, rsvp: 'not_sent', tableId: null, meal: '', gift: '', thanked: false }));
}

/** @param {{ kind: 'wedding'|'party', name: string, date: string, city: string, guestEstimate: number, budget: number, guestsFrom: string }} details */
export function createEvent({ kind, name, date, city, guestEstimate, budget, guestsFrom }) {
  const base = initialState();
  const { partner1, partner2, hobbies } = getState().wedding;
  const from = guestsFrom && getPlan(guestsFrom);
  putPlan({
    ...base,
    event: { kind, name: name.trim() },
    onboarded: true,
    startedAt: Date.now(),
    wedding: { ...base.wedding, partner1, partner2, hobbies, date, city, guestEstimate, budget },
    guests: from ? copyGuests(from.guests) : [],
  });
  openEvent(base.id);
}
