import { useEffect, useState } from 'react';
import { ArrowLeft, Check, ChevronsUpDown, Plus, Trash2 } from 'lucide-react';
import { useAppState, useEvents, openEvent } from '../lib/store.js';
import { createEvent } from '../lib/events.js';
import { useCloud, deleteEvent } from '../lib/cloudSync.js';
import { stopShare } from '../lib/shareSync.js';
import { daysToGo, eventTitle, isParty } from '../lib/derive.js';
import { fmtDate, plural } from '../lib/util.js';
import { Field, Modal, MoneyInput, Segmented, go, toast } from './ui.jsx';

// Switching between events, and making new ones. Opened from the card in the sidebar,
// More on a phone, and Settings.
const OPEN = 'lovebird:events';
export function openEvents(page = 'list') {
  window.dispatchEvent(new CustomEvent(OPEN, { detail: page }));
}

export function whenLabel(state) {
  const days = daysToGo(state);
  if (days === null) return 'Date not set yet';
  return `${fmtDate(state.wedding.date)} · ${days > 0 ? `${plural(days, 'day')} to go` : days === 0 ? 'Today!' : isParty(state) ? 'Done' : 'Married!'}`;
}

export function EventCard({ onClick }) {
  const state = useAppState();
  return (
    <button className="couple-card" onClick={() => { if (onClick) onClick(); openEvents(); }} title="Switch event, or add one">
      <span className="grow">
        <span className="names">{eventTitle(state)}</span>
        <span className="count">{whenLabel(state)}</span>
      </span>
      <ChevronsUpDown size={15} className="muted" />
    </button>
  );
}

export default function Events() {
  const [page, setPage] = useState(null);
  useEffect(() => {
    const onOpen = (e) => setPage(e.detail);
    window.addEventListener(OPEN, onOpen);
    return () => window.removeEventListener(OPEN, onOpen);
  }, []);
  const close = () => setPage(null);
  if (page === 'list') return <EventList onClose={close} onNew={() => setPage('new')} />;
  if (page === 'new') return <NewEvent onClose={close} onBack={() => setPage('list')} />;
  return null;
}

function EventList({ onClose, onNew }) {
  const state = useAppState();
  const events = useEvents().filter((p) => p.onboarded);
  const cloud = useCloud();
  const pick = (id) => {
    onClose();
    if (id === state.id) return;
    openEvent(id);
    go('');
  };
  const sharedBy = (id) => {
    const online = cloud.events[id];
    return online && cloud.user && online.owner !== cloud.user.uid ? online.ownerEmail : null;
  };
  return (
    <Modal title="Your events" subtitle="Each has its own plan, budget, guests, vendors, seating and timeline." onClose={onClose}
      footer={<button className="btn primary" onClick={onNew}><Plus size={16} /> New event</button>}>
      <div className="stack tight">
        {events.map((p) => (
          <button key={p.id} className="pick-row" aria-current={p.id === state.id} onClick={() => pick(p.id)}>
            <span aria-hidden style={{ fontSize: 20 }}>{isParty(p) ? '🎈' : '💍'}</span>
            <span className="grow">
              <span style={{ display: 'block', fontWeight: 600 }}>{eventTitle(p)}</span>
              <span className="tiny muted">{whenLabel(p)}{sharedBy(p.id) ? ` · shared by ${sharedBy(p.id)}` : ''}</span>
            </span>
            {p.id === state.id && <Check size={17} style={{ color: 'var(--accent)' }} />}
          </button>
        ))}
      </div>
    </Modal>
  );
}

const IDEAS = ['Engagement party', 'Shower', 'Rehearsal dinner', 'Welcome drinks', 'Next-day brunch', 'Second reception'];

function NewEvent({ onClose, onBack }) {
  const { wedding } = useAppState();
  const events = useEvents().filter((p) => p.guests.length > 0);
  const [kind, setKind] = useState('party');
  const [name, setName] = useState('');
  const [date, setDate] = useState('');
  const [city, setCity] = useState(wedding.city);
  const [guests, setGuests] = useState('');
  const [budget, setBudget] = useState(null);
  const [from, setFrom] = useState('');
  const party = kind === 'party';
  const copied = events.find((p) => p.id === from);
  const save = (e) => {
    e.preventDefault();
    createEvent({ kind, name, date, city, guestEstimate: Number(guests) || (copied ? copied.guests.length : party ? 30 : 120), budget: budget || 0, guestsFrom: from });
    onClose();
    go('');
    toast(`${name.trim()} is ready to plan`);
  };
  return (
    <Modal title="New event" subtitle="It gets its own plan. Your other events stay as they are." onClose={onClose} guard
      footer={<><button className="btn ghost" onClick={onBack}><ArrowLeft size={15} /> Back</button><button className="btn primary" form="new-event" disabled={!name.trim()}>Create event</button></>}>
      <form id="new-event" className="stack" onSubmit={save}>
        <Segmented value={kind} onChange={setKind} options={[{ value: 'party', label: 'Party or gathering' }, { value: 'wedding', label: 'Wedding' }]} />
        <p className="small muted">{party ? 'A short plan of 18 steps over about three months.' : 'The full wedding plan, from venue to thank-you notes.'}</p>
        <Field label="What is it called?"><input className="input" autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder={party ? 'e.g. Engagement party' : 'e.g. Toronto wedding'} /></Field>
        {party && <div className="row wrap" style={{ gap: 6, marginTop: -4 }}>{IDEAS.map((x) => <button key={x} type="button" className={`chip ${name === x ? 'on' : ''}`} onClick={() => setName(x)}>{x}</button>)}</div>}
        <div className="grid two">
          <Field label="Date" hint="You can add it later."><input type="date" className="input" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
          <Field label="Where"><input className="input" value={city} onChange={(e) => setCity(e.target.value)} placeholder="City or region" /></Field>
          <Field label="About how many guests?"><input type="number" min="1" className="input" value={guests} onChange={(e) => setGuests(e.target.value)} placeholder={String(copied ? copied.guests.length : party ? 30 : 120)} /></Field>
          <Field label="Budget"><MoneyInput value={budget} onChange={setBudget} /></Field>
        </div>
        {events.length > 0 && (
          <Field label="Guest list" hint={from ? 'Names, households, contact details and dietary needs are copied. Replies, tables, meals and gifts start fresh, and the two lists stay separate.' : undefined}>
            <select className="select" value={from} onChange={(e) => setFrom(e.target.value)}>
              <option value="">Start empty</option>
              {events.map((p) => <option key={p.id} value={p.id}>Copy {plural(p.guests.length, 'guest')} from {eventTitle(p)}</option>)}
            </select>
          </Field>
        )}
      </form>
    </Modal>
  );
}

export function DeleteEvent() {
  const state = useAppState();
  const cloud = useCloud();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const online = cloud.events[state.id];
  const mine = online && online.owner === cloud.user.uid;
  const others = online ? online.members.length - 1 : 0;
  const leaving = online && !mine;
  const run = async () => {
    const where = leaving ? 'It leaves your devices. The owner keeps it.'
      : online ? `This deletes it online${others ? ` for ${others === 1 ? 'the other person' : `${others} other people`} too` : ''}. Copies on other devices stay there until deleted.`
        : state.sync ? "This deletes this device's copy only. To delete the one online too, sign in with Google first." : 'This deletes it from this device and any folder you save to.';
    if (!window.confirm(`${leaving ? 'Leave' : 'Delete'} “${eventTitle(state)}”? ${where} Export a backup first if you might want it back.`)) return;
    setBusy(true);
    setError('');
    try {
      // Anything shared with a PIN would stay online with no way to stop it, so take it down first.
      if (!leaving && state.shares.length) {
        if (!state.settings.shareKey) throw new Error('Parts of it are shared with a PIN from another device. Stop sharing there first.');
        for (const s of state.shares) await stopShare(s.id);
      }
      await deleteEvent(state.id);
      go('');
      toast(leaving ? 'You left the event' : 'Event deleted');
    } catch (err) {
      setError(`Nothing was deleted from this device. ${err.message}`);
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <button className="btn ghost danger" disabled={busy} onClick={run}><Trash2 size={15} /> {busy ? 'Working…' : leaving ? 'Leave this event' : 'Delete this event'}</button>
      {error && <p className="small" role="alert" style={{ color: 'var(--danger)', flexBasis: '100%' }}>{error}</p>}
    </>
  );
}
