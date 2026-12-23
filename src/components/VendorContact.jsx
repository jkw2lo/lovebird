import { Plus, Trash2, Check, Send, Mail, MailCheck, CalendarDays, Hourglass, ArrowRight } from 'lucide-react';
import { useAppState } from '../lib/store.js';
import { VISIT_KINDS, VISIT_LABEL, CATEGORY_BY_KEY } from '../data/categories.js';
import { vendorFollowUps, vendorVisits } from '../lib/derive.js';
import { fmtDate, fmtTime, relDays, today, dayString, newId, plural } from '../lib/util.js';
import { Field } from './ui.jsx';
import { setVendor, reachedOut, gotReply, finishVisit, removeItems, replyWait } from '../lib/actions.js';

// Keeping track of who you're waiting on and when you're seeing them: a card on
// each vendor's page, and a list on Today.

const shortDay = (s) => fmtDate(s, { weekday: 'short', month: 'short', day: 'numeric' });

// The visit you'd most likely plan first with this kind of vendor.
const firstVisit = (category) => ({ venue: 'tour', catering: 'tasting', cake: 'tasting', attire: 'fitting', beauty: 'fitting' }[category] || 'call');

export function ContactCard({ vendor: v, onTalk, onWrite }) {
  const visits = v.visits || [];
  const now = dayString(today());
  const waiting = v.status === 'contacted' && !v.repliedOn;

  const setVisit = (id, patch) => setVendor(v.id, (x) => ({
    visits: x.visits.map((y) => (y.id === id ? { ...y, ...patch } : y)),
    // Once there's a day for it, you're past waiting to hear back.
    ...(patch.on && ['idea', 'contacted', 'quoted'].includes(x.status) ? { status: 'meeting' } : {}),
  }));

  return (
    <section className="card pad stack">
      <h3>Replies and visits</h3>

      {v.status === 'idea' && (
        <>
          <p className="small muted">Start from a ready-made email with your details and the questions to ask first. Once it's sent, Lovebird will remind you if they don't answer.</p>
          <div className="row wrap">
            <button className="btn sm primary" onClick={onWrite}><Mail size={14} /> Write to them</button>
            <button className="btn sm ghost" onClick={() => reachedOut(v)}><Send size={14} /> We've contacted them</button>
          </div>
        </>
      )}

      {waiting && (
        <>
          <div className="grid two">
            <Field label="Last contacted">
              <input type="date" className="input" max={now} value={v.contactedOn || ''} onChange={(e) => setVendor(v.id, { contactedOn: e.target.value, followUpOn: e.target.value ? replyWait(e.target.value) : '' })} />
            </Field>
            <Field label="Remind us to follow up">
              <input type="date" className="input" value={v.followUpOn || ''} onChange={(e) => setVendor(v.id, { followUpOn: e.target.value })} />
            </Field>
          </div>
          <div className="row wrap">
            <button className="btn sm" onClick={onWrite}><Mail size={14} /> Write a follow-up</button>
            <button className="btn sm" onClick={() => gotReply(v)}><MailCheck size={14} /> They replied</button>
            <button className="btn sm ghost" onClick={() => reachedOut(v)}><Send size={14} /> We followed up today</button>
          </div>
        </>
      )}

      {v.status === 'contacted' && v.repliedOn && (
        <p className="small muted">They replied {shortDay(v.repliedOn)}. Add their quote below, or plan a time to talk or visit.</p>
      )}

      {visits.map((x) => (
        <div key={x.id} className="visit">
          <div className="visit-fields">
            <select className="select sm" aria-label="Kind of visit" value={x.kind} onChange={(e) => setVisit(x.id, { kind: e.target.value })}>
              {VISIT_KINDS.map((k) => <option key={k.key} value={k.key}>{k.label}</option>)}
            </select>
            <input type="date" className="input sm" aria-label="Day" value={x.on} onChange={(e) => setVisit(x.id, { on: e.target.value, done: false })} />
            <input type="time" className="input sm" aria-label="Time" value={x.time} onChange={(e) => setVisit(x.id, { time: e.target.value })} />
            <button className="btn sm ghost icon" aria-label={`Delete ${VISIT_LABEL[x.kind].toLowerCase()}`} onClick={() => removeItems((s) => s.vendors.find((y) => y.id === v.id)?.visits, x.id, `${VISIT_LABEL[x.kind]} deleted`)}><Trash2 size={14} /></button>
          </div>
          {x.done ? <p className="tiny muted"><Check size={12} /> Done</p>
            : !x.on ? <p className="tiny muted">Pick a day and it will show on Today.</p>
            : x.on <= now && (
              <div className="row wrap">
                <button className="btn sm" onClick={onTalk}>Take notes</button>
                <button className="btn sm ghost" onClick={() => finishVisit(v, x)}><Check size={14} /> Mark done</button>
              </div>
            )}
        </div>
      ))}

      {v.status !== 'passed' && (
        <button className="btn sm" style={{ alignSelf: 'flex-start' }} onClick={() => setVendor(v.id, (y) => ({ visits: [...(y.visits || []), { id: newId('m_'), kind: firstVisit(v.category), on: '', time: '', done: false }] }))}>
          <Plus size={14} /> Plan a call or visit
        </button>
      )}
    </section>
  );
}

// One line for a vendor's card in the options list.
export function ContactLine({ vendor }) {
  const one = { vendors: [vendor] };
  const [visit] = vendorVisits(one).filter((x) => x.daysLeft >= 0);
  if (visit) return <div className="tiny muted">{VISIT_LABEL[visit.kind]} {shortDay(visit.on)}{visit.time ? `, ${fmtTime(visit.time)}` : ''}</div>;
  const [wait] = vendorFollowUps(one);
  if (wait) return <div className="tiny" style={{ color: wait.daysLeft <= 0 ? 'var(--warn)' : 'var(--muted)' }}>{wait.daysLeft <= 0 ? 'No reply yet, time to follow up' : `Waiting to hear back since ${shortDay(vendor.contactedOn)}`}</div>;
  return null;
}

// On Today: who to chase, who you're seeing, and visits you haven't written up.
export function VendorAgenda() {
  const state = useAppState();
  const follow = vendorFollowUps(state);
  const due = follow.filter((x) => x.daysLeft <= 0);
  const waiting = follow.length - due.length;
  const visits = vendorVisits(state).filter((x) => x.daysLeft >= -14 && x.daysLeft <= 30);
  if (!follow.length && !visits.length) return null;

  return (
    <section className="card">
      <div className="card-head"><h2>Replies and visits</h2><a className="btn sm ghost" href="#/vendors">All vendors <ArrowRight size={15} /></a></div>
      <div className="card-body">
        {visits.map((x) => (
          <div key={x.id} className="focus-item agenda-item">
            <CalendarDays size={17} className="muted" />
            <div className="grow">
              <a className="title" href={`#/vendor/${x.vendor.id}`}>{x.daysLeft < 0 ? `How did it go with ${name(x.vendor)}?` : `${VISIT_LABEL[x.kind]} with ${name(x.vendor)}`}</a>
              <div className="tiny muted">{x.daysLeft < 0 ? `${VISIT_LABEL[x.kind]} ` : ''}{shortDay(x.on)}{x.time ? `, ${fmtTime(x.time)}` : ''} · {relDays(x.daysLeft)}</div>
            </div>
            {x.daysLeft <= 0 && (
              <div className="row wrap agenda-actions">
                <a className="btn sm" href={`#/vendor/${x.vendor.id}?talk=1`}>Take notes</a>
                <button className="btn sm ghost" onClick={() => finishVisit(x.vendor, x)}><Check size={14} /> Done</button>
              </div>
            )}
          </div>
        ))}
        {due.map(({ vendor: v }) => (
          <div key={v.id} className="focus-item agenda-item">
            <Hourglass size={17} style={{ color: 'var(--warn)' }} />
            <div className="grow">
              <a className="title" href={`#/vendor/${v.id}`}>Follow up with {name(v)}</a>
              <div className="tiny muted">{CATEGORY_BY_KEY[v.category].label}{v.contactedOn ? ` · no reply since ${shortDay(v.contactedOn)}` : ' · no reply yet'}</div>
            </div>
            <div className="row wrap agenda-actions">
              <a className="btn sm" href={`#/vendor/${v.id}?email=1`}><Mail size={14} /> Write</a>
              <button className="btn sm" onClick={() => gotReply(v)}><MailCheck size={14} /> They replied</button>
              <button className="btn sm ghost" onClick={() => reachedOut(v)}><Send size={14} /> We followed up</button>
            </div>
          </div>
        ))}
        {waiting > 0 && <p className="small muted" style={{ paddingTop: visits.length || due.length ? 10 : 0 }}>Waiting to hear back from {waiting === 1 ? name(follow.find((x) => x.daysLeft > 0).vendor) : plural(waiting, 'vendor')}. You'll get a reminder here if it's time to follow up.</p>}
      </div>
    </section>
  );
}

const name = (v) => v.name || `your ${CATEGORY_BY_KEY[v.category].label.toLowerCase()} option`;
