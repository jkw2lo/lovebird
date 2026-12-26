// Drafts the first email to a vendor, and the follow-up when they don't answer,
// from your wedding details. It never mentions your budget.

import { FIRST_EMAILS } from '../data/emails.js';
import { bookedVendor, eventTitle, eventWord, isParty } from './derive.js';
import { fmtDate } from './util.js';

const longDay = (s) => fmtDate(s, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });

function greeting(vendor) {
  const first = (vendor.contactName || '').trim().split(/\s+/)[0];
  if (first && !/^(mr|mrs|ms|mx|dr)\.?$/i.test(first)) return `Hi ${first},`;
  if (vendor.contactName) return `Hi ${vendor.contactName.trim()},`;
  // Something added from the Extras ideas is named after the idea, not a business.
  return vendor.name && !vendor.extraId ? `Hi ${vendor.name} team,` : 'Hi there,';
}

function signOff({ partner1, partner2 }) {
  return ['Thank you,', [partner1, partner2].filter(Boolean).join(' and ')].filter(Boolean).join('\n');
}

// The wording is written for weddings; for a party, say so and skip the ceremony questions.
function wordingFor(state, category) {
  const kind = FIRST_EMAILS[category] || FIRST_EMAILS.extras;
  if (!isParty(state)) return kind;
  const reword = (s) => s.replace('a wedding cake', 'a cake').replace(/\bwedding\b/g, 'party');
  return { ...kind, want: reword(kind.want), asks: kind.asks.filter((a) => !/ceremony/i.test(a)).map(reword) };
}

export function firstEmail(state, vendor) {
  const w = state.wedding;
  const kind = wordingFor(state, vendor.category);
  const names = [w.partner1, w.partner2].filter(Boolean).join(' and ');
  const venue = vendor.category === 'venue' ? null : bookedVendor(state, 'venue');

  let about = names ? (w.partner1 && w.partner2 ? `We're ${names}, and we're` : `My name is ${names}, and we're`) : "We're";
  const party = state.event.name ? `our ${eventTitle(state)}` : 'a party';
  about += isParty(state) ? ` planning ${party}${w.date ? ` on ${longDay(w.date)}` : ''}` : w.date ? ` getting married on ${longDay(w.date)}` : ' planning our wedding';
  if (venue && venue.name) about += ` at ${venue.name}`;
  if (w.city) about += ` in ${w.city}`;
  if (w.guestEstimate && !kind.noGuests) about += `, with about ${w.guestEstimate} guests`;
  about += '.';
  if (!w.date) about += w.dateIdeas ? ` We haven't settled on a date yet, but here's what we're thinking: ${w.dateIdeas}.` : " We haven't settled on a date yet.";
  about += ` We're looking for ${kind.want}${vendor.extraId && vendor.name ? ` (${vendor.name})` : ''} and would love to know more.`;

  const asks = [...kind.asks];
  if (!kind.noDate && !['available', 'hold'].includes(vendor.availability)) asks.unshift(w.date ? 'Are you available on our date?' : 'Which dates do you have open?');

  return {
    subject: `${isParty(state) ? 'Party' : 'Wedding'} inquiry${w.date ? `: ${fmtDate(w.date, { month: 'long', day: 'numeric', year: 'numeric' })}` : ''}`,
    body: `${greeting(vendor)}\n\n${about}\n\nCould you let us know:\n${asks.map((a) => `- ${a}`).join('\n')}\n\nIf it sounds like a fit, we'd love to ${kind.next}.\n\n${signOff(w)}`,
  };
}

export function followUpEmail(state, vendor) {
  const w = state.wedding;
  const kind = wordingFor(state, vendor.category);
  const sent = vendor.contactedOn ? ` on ${fmtDate(vendor.contactedOn, { month: 'long', day: 'numeric' })}` : '';
  const want = kind.noDate ? 'a rough idea of your prices and timing' : `${w.date ? "whether you're free on our date" : 'which dates you have open'}, and a rough idea of your prices`;
  return {
    subject: `Following up: ${eventWord(state)} inquiry${w.date ? `, ${fmtDate(w.date, { month: 'long', day: 'numeric', year: 'numeric' })}` : ''}`,
    body: `${greeting(vendor)}\n\nWe got in touch${sent} about our ${eventWord(state)}${w.date ? ` on ${longDay(w.date)}` : ''} and wanted to make sure our message reached you. We're still interested, and would love to know ${want}.\n\nIf you can't take us on, no problem at all. A quick note either way would really help us plan.\n\n${signOff(w)}`,
  };
}

export function mailtoLink(to, { subject, body }) {
  return `mailto:${encodeURIComponent(to.trim()).replace(/%40/g, '@')}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body.replace(/\n/g, '\r\n'))}`;
}
