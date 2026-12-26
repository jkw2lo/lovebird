import { ArrowRight, CalendarHeart, Handshake, Wallet, Users, AlertCircle, Hourglass, Check } from 'lucide-react';
import { useAppState, update } from '../lib/store.js';
import { focusTasks, nextStep, phaseWhen, taskStatus, overallProgress, currentPhase, budgetSummary, guestStats, upcomingPayments, coupleName, eventTitle, essentialsFor, isParty, daysToGo, bookedVendor, chosenQuote } from '../lib/derive.js';
import { fmtDate, money, relDays, parseDay, today, daysBetween, dayString, plural } from '../lib/util.js';
import { Photo, Bar, toast } from '../components/ui.jsx';
import { completeStep } from '../lib/actions.js';
import { VendorAgenda } from '../components/VendorContact.jsx';
import TaskLink, { hasLink } from '../components/TaskLink.jsx';
import { openDetails } from '../components/WeddingDetails.jsx';

export default function Home() {
  const state = useAppState();
  const w = state.wedding;
  const dtg = daysToGo(state);
  const phase = currentPhase(state);
  const next = nextStep(state);
  const focus = focusTasks(state, 5).filter((t) => !next || t.id !== next.id).slice(0, 4);
  const progress = overallProgress(state);
  const budget = budgetSummary(state);
  const guests = guestStats(state);
  const payments = upcomingPayments(state, 45);
  const essentials = essentialsFor(state);
  const bookedEssentials = essentials.filter((c) => bookedVendor(state, c.key));

  // Things a planner would nudge you about.
  const nudges = [];
  for (const v of state.vendors) {
    if (v.availability === 'hold' && v.holdUntil && v.status !== 'booked' && v.status !== 'passed') {
      const d = daysBetween(today(), parseDay(v.holdUntil));
      if (d <= 14) nudges.push({ key: `hold-${v.id}`, tone: d < 0 ? 'danger' : 'warn', text: <><strong>{v.name}</strong> {d < 0 ? 'stopped holding' : 'is holding'} your date {d < 0 ? relDays(d) : `until ${fmtDate(v.holdUntil, { month: 'short', day: 'numeric' })} (${relDays(d)})`}.</>, href: `#/vendor/${v.id}` });
    }
  }
  for (const p of payments.filter((x) => x.daysLeft <= 14)) {
    nudges.push({ key: `pay-${p.id}`, tone: p.daysLeft < 0 ? 'danger' : 'warn', text: <>{money(p.amount)} {p.label.toLowerCase()}{p.vendor ? ` to ${p.vendor.name}` : ''} {p.daysLeft < 0 ? 'was due' : 'is due'} {relDays(p.daysLeft)}.</>, href: '#/budget' });
  }
  const over = budget.lines.filter((l) => l.committed > l.allocated && l.allocated > 0);
  for (const l of over) nudges.push({ key: `over-${l.key}`, tone: 'warn', text: <>{l.label} is {money(l.committed - l.allocated)} over its target. Worth rebalancing.</>, href: '#/budget' });
  if (guests.total > 0 && guests.expected > w.guestEstimate * 1.1) nudges.push({ key: 'guests', tone: 'warn', text: <>Your list points to about {guests.expected} guests, more than the {w.guestEstimate} you planned for.</>, href: '#/guests' });

  const recentSaves = state.saves.slice(0, 6);

  return (
    <div className="stack loose">
      <section className="hero">
        <div className="card hero-main">
          <svg className="hero-flourish" viewBox="0 0 200 200" aria-hidden><circle cx="100" cy="100" r="90" fill="none" stroke="currentColor" strokeWidth="18" /><circle cx="150" cy="70" r="40" fill="none" stroke="currentColor" strokeWidth="10" /></svg>
          <div className="eyebrow tiny muted" style={{ fontWeight: 600, letterSpacing: '0.08em', textTransform: 'uppercase' }}>{isParty(state) ? 'Your event' : state.event.name ? coupleName(state) : 'Your wedding'}</div>
          <h1>{eventTitle(state)}</h1>
          <div className="date">{w.date ? fmtDate(w.date, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }) : w.dateIdeas ? `Thinking ${w.dateIdeas}` : 'No date yet'}{w.city ? ` · ${w.city}` : ''}</div>
          {dtg !== null && dtg < 0 ? (
            <div className="countdown"><span className="n" style={{ fontSize: 40 }}>{isParty(state) ? 'All done!' : 'Married!'}</span></div>
          ) : dtg !== null ? (
            <div className="countdown"><span className="n num">{dtg}</span><span className="ink2">{dtg === 1 ? 'day to go' : 'days to go'}</span></div>
          ) : (
            <div style={{ marginTop: 18 }}><button className="btn sm" onClick={() => openDetails('date')}><CalendarHeart size={15} /> Set your date</button></div>
          )}
        </div>
        <NextStep task={next} state={state} phase={phase} progress={progress} />
      </section>

      {nudges.length > 0 && (
        <section className="stack tight">
          {nudges.slice(0, 5).map((n) => (
            <a key={n.key} href={n.href} className={`callout ${n.tone === 'danger' ? 'rose' : ''}`} style={{ textDecoration: 'none', padding: '10px 14px' }}>
              <AlertCircle size={17} /><span className="grow">{n.text}</span><ArrowRight size={16} className="muted" />
            </a>
          ))}
        </section>
      )}

      <VendorAgenda />

      <section className="grid split">
        <div className="card">
          <div className="card-head">
            <h2>After that</h2>
            <a className="btn sm ghost" href="#/plan">Full plan <ArrowRight size={15} /></a>
          </div>
          <div className="card-body">
            {focus.length === 0 ? <p className="muted">Nothing else is waiting.</p> : focus.map((t) => <FocusItem key={t.id} task={t} state={state} />)}
          </div>
        </div>

        <div className="stack">
          <a className="card stat" href="#/vendors">
            <div className="k"><Handshake size={15} /> Vendors booked</div>
            <div className="v num">{bookedEssentials.length}<small> / {essentials.length} essentials</small></div>
            <div className="s">{plural(state.vendors.filter((v) => v.status !== 'passed' && v.status !== 'booked').length, 'option')} you're considering</div>
          </a>
          <a className="card stat" href="#/budget">
            <div className="k"><Wallet size={15} /> Budget</div>
            <div className="v num">{money(budget.committed)}<small> of {money(budget.total)}</small></div>
            <div style={{ margin: '8px 0 2px' }}><Bar committed={budget.committed} paid={budget.paid} total={budget.total} /></div>
            <div className="s">{money(budget.paid)} paid so far · {money(budget.remaining)} left</div>
          </a>
          <a className="card stat" href="#/guests">
            <div className="k"><Users size={15} /> Guests</div>
            {guests.total ? (
              <>
                <div className="v num">{guests.yes}<small> yes · {guests.total} on the list</small></div>
                <div className="s">{guests.invited ? `${guests.pending} still to reply` : `Planning for about ${w.guestEstimate}`}</div>
              </>
            ) : (
              <>
                <div className="v num">{w.guestEstimate}<small> planned</small></div>
                <div className="s">Start your list to get real numbers</div>
              </>
            )}
          </a>
        </div>
      </section>

      <section className="grid two">
        <div className="card">
          <div className="card-head"><h2>Your vendor team</h2><a className="btn sm ghost" href="#/vendors">All vendors <ArrowRight size={15} /></a></div>
          <div className="card-body stack tight">
            {essentials.map((c) => {
              const v = bookedVendor(state, c.key);
              const options = state.vendors.filter((x) => x.category === c.key && x.status !== 'passed').length;
              return (
                <a key={c.key} href={v ? `#/vendor/${v.id}` : `#/vendors/${c.key}`} className="row" style={{ textDecoration: 'none', padding: '5px 0' }}>
                  <span style={{ width: 24, textAlign: 'center' }}>{c.emoji}</span>
                  <span className="grow">{c.label}</span>
                  {v ? <span className="chip green">{v.name}</span> : options ? <span className="chip">{plural(options, 'option')}</span> : <span className="tiny muted">Not started</span>}
                </a>
              );
            })}
          </div>
        </div>

        <div className="card">
          <div className="card-head"><h2>Payments coming up</h2><a className="btn sm ghost" href="#/budget">Budget <ArrowRight size={15} /></a></div>
          <div className="card-body">
            {payments.length === 0 ? (
              <p className="muted small">Nothing due in the next few weeks. When you book a vendor, add their deposit and balance dates and they'll show up here.</p>
            ) : (
              <div className="stack tight">
                {payments.slice(0, 6).map((p) => (
                  <div key={p.id} className="row">
                    <Hourglass size={15} className="muted" />
                    <div className="grow">
                      <div style={{ fontWeight: 550 }}>{p.label}{p.vendor ? ` · ${p.vendor.name}` : ''}</div>
                      <div className={`tiny ${p.daysLeft < 0 ? '' : 'muted'}`} style={p.daysLeft < 0 ? { color: 'var(--danger)' } : null}>{fmtDate(p.due)} · {relDays(p.daysLeft)}</div>
                    </div>
                    <span className="num" style={{ fontWeight: 600 }}>{money(p.amount)}</span>
                    <button className="btn sm" onClick={() => markPaid(p)}>Mark paid</button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>

      {recentSaves.length > 0 && (
        <section>
          <div className="row between" style={{ marginBottom: 10 }}><h2>Recently saved</h2><a className="btn sm ghost" href="#/saves">All saves <ArrowRight size={15} /></a></div>
          <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))' }}>
            {recentSaves.map((s) => (
              <a key={s.id} href={s.url} target="_blank" rel="noreferrer" className="card vendor-card">
                <div className="ph" style={{ aspectRatio: '1 / 1' }}><Photo imageId={s.imageId} url={s.imageUrl} fallback="🔖" /></div>
                <div className="bd"><div className="small ellipsis" style={{ fontWeight: 600 }}>{s.title}</div></div>
              </a>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

function markPaid(p) {
  const set = (patch) => update((s) => { const x = s.payments.find((y) => y.id === p.id); if (x) Object.assign(x, patch); });
  set({ paid: true, paidOn: dayString(today()) });
  toast(`${money(p.amount)} marked as paid`, { label: 'Undo', run: () => set({ paid: false, paidOn: '' }) });
}

function dueLabel(s) {
  if (!s.due) return null;
  return <span title={`Suggested by ${fmtDate(s.due)}`} className={`due ${s.daysLeft < 0 ? 'overdue' : s.daysLeft < 21 ? 'soon' : ''}`}>{s.daysLeft < 0 ? 'Catch up' : `By ${fmtDate(s.due, { month: 'short', day: 'numeric' })}`}</span>;
}

// How far along a vendor step is, so you can see it moving before it's done.
function vendorProgress(state, task) {
  if (!task.books) return null;
  const options = state.vendors.filter((v) => v.category === task.books && v.status !== 'passed');
  const quoted = options.filter((v) => chosenQuote(v));
  return options.length ? `${plural(options.length, 'option')} saved${quoted.length ? `, ${quoted.length} with quotes` : ''}` : null;
}

// The one thing to do now, big enough that you don't have to choose from a list.
function NextStep({ task, state, phase, progress }) {
  const s = task && taskStatus(state, task);
  const sofar = task && vendorProgress(state, task);
  return (
    <div className="card pad stack next-step">
      <div className="row between">
        <span className="tiny" style={{ color: 'var(--accent)', fontWeight: 650, letterSpacing: '0.08em', textTransform: 'uppercase' }}>Your next step</span>
        {task && dueLabel(s)}
      </div>
      {task ? (
        <>
          <h2><a href={`#/plan/${task.id}`}>{task.title}</a></h2>
          <p className="ink2">{task.why}</p>
          {sofar && <p className="small muted">{sofar}</p>}
          <div className="row wrap">
            {hasLink(task) ? <TaskLink task={task} primary /> : <a className="btn primary" href={`#/plan/${task.id}`}>See how <ArrowRight size={14} /></a>}
            <button className="btn ghost" onClick={() => completeStep(task)}><Check size={15} /> Already done</button>
          </div>
        </>
      ) : <><h2>That's everything</h2><p className="ink2">Every step in your plan is done. Enjoy it!</p></>}
      <div style={{ marginTop: 'auto', paddingTop: 6 }}>
        <div className="row between small" style={{ marginBottom: 5 }}><span className="muted">{phase.label} · {phaseWhen(state, phase)}</span><span className="num">{progress.done} of {progress.total} steps</span></div>
        <Bar committed={progress.done} paid={progress.done} total={progress.total} />
      </div>
    </div>
  );
}

function FocusItem({ task, state }) {
  const s = taskStatus(state, task);
  const sofar = vendorProgress(state, task);
  return (
    <div className="focus-item">
      <input type="checkbox" className="check" checked={s.done} onChange={() => completeStep(task)} aria-label={`Mark "${task.title}" done`} />
      <div className="grow stack tight" style={{ gap: 3 }}>
        <div className="row between top">
          <a className="title" href={`#/plan/${task.id}`}>{task.title}{task.optional && <span className="muted" style={{ fontWeight: 500 }}> (optional)</span>}</a>
          {dueLabel(s)}
        </div>
        {sofar && <p className="tiny muted">{sofar}</p>}
        <div style={{ marginTop: 4 }}><TaskLink task={task} small /></div>
      </div>
    </div>
  );
}
