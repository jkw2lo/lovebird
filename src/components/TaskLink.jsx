import { ArrowRight } from 'lucide-react';
import { getState } from '../lib/store.js';
import { CATEGORY_BY_KEY } from '../data/categories.js';
import { VENUE_CITIES, cityFor } from '../data/venues.js';
import { openDetails } from './WeddingDetails.jsx';
import { startStep } from './StepBar.jsx';

// The button that takes you from a step in the plan to the place where you do it.
// It also remembers the step, so that page can say what you came to do and what's next.

const TOOL_LINKS = {
  budget: ['#/budget', 'Open budget'],
  guests: ['#/guests', 'Open guest list'],
  seating: ['#/seating', 'Open seating chart'],
  saves: ['#/saves', 'Open saves'],
  extras: ['#/extras', 'Browse extras & experiences'],
  dayof: ['#/dayof', 'Open day-of timeline'],
  vendors: ['#/vendors', 'Open vendors'],
};

const DETAILS = {
  vision: ['feel', 'Decide together'],
  dateRange: ['date', 'Add your date ideas'],
  setDate: ['date', 'Set your date'],
};

function linkFor(task) {
  if (task.id === 'budget') return ['#/budget?build=1', 'Plan your budget step by step'];
  if (task.id === 'guestDraft') return ['#/guests?build=1', 'Build your guest list step by step'];
  // Once there are options saved, the job is choosing between them.
  const saved = task.books ? getState().vendors.filter((v) => v.category === task.books && v.status !== 'passed').length : 0;
  if (saved) return [`#/vendors/${task.books}`, saved === 1 ? 'Open the option you saved' : `Compare your ${saved} options`];
  if (task.id === 'venue') {
    const city = cityFor(getState().wedding.city);
    return ['#/vendors/venue', city ? `Browse ${city.venues.length} ${city.label} venues` : `Browse venues in ${VENUE_CITIES.map((c) => c.label).join(', ').replace(/, ([^,]*)$/, ' and $1')}`];
  }
  const c = task.category && CATEGORY_BY_KEY[task.category];
  if (c) return [`#/vendors/${c.key}`, task.books ? `Start your ${c.label.toLowerCase()} options` : `Go to ${c.label.toLowerCase()}`];
  return TOOL_LINKS[task.tool] || null;
}

export const hasLink = (task) => !!(DETAILS[task.id] || linkFor(task));

export default function TaskLink({ task, small, primary }) {
  const cls = `btn ${small ? 'sm' : ''} ${primary ? 'primary' : ''}`;
  if (DETAILS[task.id]) {
    const [part, label] = DETAILS[task.id];
    return <button className={cls} onClick={() => openDetails(part)}>{label} <ArrowRight size={14} /></button>;
  }
  const link = linkFor(task);
  if (!link) return null;
  return <a className={cls} href={link[0]} onClick={() => startStep(task.id)}>{link[1]} <ArrowRight size={14} /></a>;
}
