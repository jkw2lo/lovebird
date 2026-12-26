import { useEffect, useState } from 'react';
import { useAppState, update, getState } from '../lib/store.js';
import { eventWord } from '../lib/derive.js';
import { completeStep } from '../lib/actions.js';
import { TASK_BY_ID } from '../data/plan.js';
import { Modal, Field, Text, toast } from './ui.jsx';

// The date and the feel of the wedding, editable from wherever you're asked about them.

export const STYLES = ['Classic', 'Modern', 'Romantic', 'Rustic', 'Garden', 'Boho', 'Black tie', 'Beach', 'Intimate', 'Big party', 'Cultural traditions', 'Destination'];
export const PRIORITIES = ['Food & drink', 'Photos & video', 'Music & dancing', 'The venue', 'Outfits', 'Flowers & decor', 'Guest experience', 'Keeping costs down'];

const setWedding = (patch) => update((s) => { Object.assign(s.wedding, patch); });

export function StylePicker() {
  const { style } = useAppState().wedding;
  const styles = style ? style.split(', ').filter(Boolean) : [];
  const toggle = (st) => setWedding({ style: (styles.includes(st) ? styles.filter((x) => x !== st) : [...styles, st]).join(', ') });
  return <div className="choice-grid">{STYLES.map((st) => <button key={st} type="button" aria-pressed={styles.includes(st)} className={`chip ${styles.includes(st) ? 'on' : ''}`} onClick={() => toggle(st)}>{st}</button>)}</div>;
}

export function PriorityPicker() {
  const { priorities } = useAppState().wedding;
  const full = priorities.length >= 3;
  const toggle = (p) => setWedding({ priorities: priorities.includes(p) ? priorities.filter((x) => x !== p) : [...priorities, p] });
  return (
    <div className="stack tight">
      <div className="label">Top priorities ({priorities.length}/3){full && <span className="muted" style={{ fontWeight: 500 }}> · tap one to swap it out</span>}</div>
      <div className="choice-grid">
        {PRIORITIES.map((p) => { const on = priorities.includes(p); return <button key={p} type="button" aria-pressed={on} disabled={full && !on} className={`chip ${on ? 'on' : ''}`} onClick={() => toggle(p)}>{p}</button>; })}
      </div>
    </div>
  );
}

const OPEN = 'lovebird:details';
export function openDetails(part = 'date') {
  window.dispatchEvent(new CustomEvent(OPEN, { detail: part }));
}

export default function WeddingDetails() {
  const [part, setPart] = useState(null);
  useEffect(() => {
    const onOpen = (e) => setPart(e.detail);
    window.addEventListener(OPEN, onOpen);
    return () => window.removeEventListener(OPEN, onOpen);
  }, []);
  if (part === 'date') return <DateModal onClose={() => setPart(null)} />;
  if (part === 'feel') return <FeelModal onClose={() => setPart(null)} />;
  return null;
}

function DateModal({ onClose }) {
  const w = getState().wedding;
  const [date, setDate] = useState(w.date);
  const [dateIdeas, setIdeas] = useState(w.dateIdeas);
  const save = (e) => {
    e.preventDefault();
    setWedding({ date, dateIdeas });
    onClose();
    if (date && date !== w.date) toast('Date saved. Every step in your plan now has a deadline.');
    else toast('Saved');
  };
  return (
    <Modal title={`When is the ${eventWord(getState())}?`} subtitle="Your plan's deadlines are worked out from the date. If you change it, they move with it." onClose={onClose} guard
      footer={<><button className="btn ghost" onClick={onClose}>Cancel</button><button className="btn primary" form="date-form">Save</button></>}>
      <form id="date-form" className="stack" onSubmit={save}>
        <Field label="Date"><input type="date" className="input" autoFocus value={date} onChange={(e) => setDate(e.target.value)} /></Field>
        {!date && <Field label="Or roughly when" hint="A season, a month, or a few dates to ask venues about."><input className="input" value={dateIdeas} onChange={(e) => setIdeas(e.target.value)} placeholder="e.g. Fall 2027, a Saturday in September" /></Field>}
      </form>
    </Modal>
  );
}

function FeelModal({ onClose }) {
  const w = useAppState().wedding;
  const done = () => {
    onClose();
    if (!getState().tasks.vision?.done) completeStep(TASK_BY_ID.vision);
  };
  return (
    <Modal title="What you both want" subtitle="Pick these together. They shape the advice you get, and you can change them any time." onClose={onClose} wide
      footer={<button className="btn primary" onClick={done}>We've agreed on this</button>}>
      <div className="stack loose">
        <div className="stack tight"><div className="label">What should it feel like?</div><StylePicker /></div>
        <PriorityPicker />
        <Field label={`About how many guests? ${w.guestEstimate}`}>
          <input type="range" min="10" max="350" step="5" value={w.guestEstimate} onChange={(e) => setWedding({ guestEstimate: Number(e.target.value) })} />
        </Field>
        <Field label="Must-haves, and things you definitely don't want"><Text multiline className="textarea" rows={3} value={w.notes} onChange={(notes) => setWedding({ notes })} /></Field>
      </div>
    </Modal>
  );
}
