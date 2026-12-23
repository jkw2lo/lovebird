import { useEffect, useRef, useState } from 'react';
import { ChevronDown, Plus, Trash2, Undo2, CheckCircle2 } from 'lucide-react';
import { useAppState, update } from '../lib/store.js';
import { phaseProgress, phaseWhen, taskStatus, currentPhase, shortNotice } from '../lib/derive.js';
import { setTask, completeStep, removeItems } from '../lib/actions.js';
import { fmtDate, newId, plural } from '../lib/util.js';
import { PageHead, Segmented, Text } from '../components/ui.jsx';
import TaskLink from '../components/TaskLink.jsx';
import AskButton from '../components/AskButton.jsx';
import { openDetails } from '../components/WeddingDetails.jsx';
import { PHASE_BEFORE } from '../data/plan.js';

// Phases you've opened or closed by hand. Kept while the app is open, so the page
// looks the same when you come back from a step.
const byHand = new Map();

export default function Plan({ focus }) {
  const state = useAppState();
  const [filter, setFilter] = useState('all');
  const [open, setOpen] = useState(() => new Set(focus ? [focus] : []));
  const [, redraw] = useState(0);
  const phases = phaseProgress(state);
  const now = currentPhase(state);
  const focusRef = useRef(null);

  useEffect(() => {
    if (!focus) return;
    const phase = phases.find((p) => p.items.some((t) => t.id === focus));
    if (phase) byHand.set(phase.key, true);
    setFilter('all');
    setOpen((o) => new Set([...o, focus]));
    const timer = setTimeout(() => focusRef.current && focusRef.current.scrollIntoView({ block: 'center' }), 50);
    return () => clearTimeout(timer);
  }, [focus]);

  const toggle = (id) => setOpen((o) => { const n = new Set(o); n.has(id) ? n.delete(id) : n.add(id); return n; });

  return (
    <div>
      <PageHead eyebrow="Your plan" title="Everything to do, in order"
        lede={!state.wedding.date ? 'Work from top to bottom. Once you have a date, every step gets a deadline.'
          : shortNotice(state) ? 'You have less than the usual year, so the deadlines are fitted to the time you do have. Work from the top. Booking a vendor checks off its step.'
            : 'Each step has a suggested deadline counted back from your date. Booking a vendor checks off its step.'}>
        {!state.wedding.date && <button className="btn" onClick={() => openDetails('date')}>Set your date</button>}
        <Segmented value={filter} onChange={setFilter} options={[{ value: 'all', label: 'All' }, { value: 'open', label: 'To do' }, { value: 'done', label: 'Done' }]} />
      </PageHead>

      {phases.map((phase) => {
        const items = phase.items.filter((t) => {
          const s = taskStatus(state, t);
          return filter === 'all' || (filter === 'done' ? s.done : !s.done && !s.skipped);
        });
        if (!items.length && filter !== 'all') return null;
        const isNow = phase.key === now.key;
        const dueSoon = phase.items.filter((t) => { const s = taskStatus(state, t); return !s.done && !s.skipped && !t.optional && s.daysLeft !== null && s.daysLeft < 21; }).length;
        const isOpen = filter !== 'all' || (byHand.get(phase.key) ?? (isNow || dueSoon > 0));
        const left = phase.total - phase.done;
        return (
          <section key={phase.key} className={`phase ${isOpen ? '' : 'closed'}`}>
            <div className={`phase-side ${isNow ? 'now' : ''}`}>
              <div className="when">{phaseWhen(state, phase)}{isNow ? ' · you are here' : ''}</div>
              <h2>
                <button className="phase-toggle" aria-expanded={isOpen} disabled={filter !== 'all'} onClick={() => { byHand.set(phase.key, !isOpen); redraw((n) => n + 1); }}>
                  {phase.label} {filter === 'all' && <ChevronDown size={17} style={{ transform: isOpen ? 'rotate(180deg)' : '' }} />}
                </button>
              </h2>
              {isOpen && <p className="small ink2">{phase.intro}</p>}
              <div className="tiny muted" style={{ marginTop: isOpen ? 8 : 0 }}>{left === 0 ? <><CheckCircle2 size={13} style={{ verticalAlign: -2, color: 'var(--accent-2)' }} /> All done</> : phase.done ? `${phase.done} of ${phase.total} done` : plural(phase.total, 'step')}</div>
            </div>
            {isOpen && (
              <div>
                {items.map((t) => (
                  <div key={t.id} ref={t.id === focus ? focusRef : null}>
                    <TaskRow task={t} state={state} open={open.has(t.id)} onToggle={() => toggle(t.id)} />
                  </div>
                ))}
                {filter !== 'done' && <AddTask phase={phase.key} />}
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}

function TaskRow({ task, state, open, onToggle }) {
  const s = taskStatus(state, task);
  const dueClass = s.daysLeft === null || s.done ? '' : s.daysLeft < 0 ? 'overdue' : s.daysLeft < 21 ? 'soon' : '';
  return (
    <div className={`task ${s.done ? 'done' : ''} ${s.skipped ? 'skipped' : ''}`}>
      <div className="task-row" onClick={onToggle}>
        <input type="checkbox" className="check" checked={s.done} disabled={!!s.autoVendor || s.autoDone}
          title={s.autoVendor ? `Done: you booked ${s.autoVendor.name}` : s.autoDone ? 'Done, based on what you have entered' : ''}
          onClick={(e) => e.stopPropagation()}
          onChange={() => (s.done ? setTask(task, { done: false }) : completeStep(task))} aria-label={`Mark "${task.title}" done`} />
        <div className="grow">
          <button className="task-title" aria-expanded={open}>{task.title}</button>
          {task.optional && <span className="chip" style={{ marginLeft: 8, padding: '1px 8px', fontSize: 11.5 }}>optional</span>}
          {s.autoVendor && <span className="chip green" style={{ marginLeft: 8, padding: '1px 8px', fontSize: 11.5 }}>Booked: {s.autoVendor.name}</span>}
        </div>
        {s.skipped ? <span className="due">Skipped</span> : s.due && !s.done ? (
          <span className={`due ${dueClass}`} title={fmtDate(s.due)}>{s.daysLeft < 0 ? 'Catch up' : `By ${fmtDate(s.due, { month: 'short', day: 'numeric', year: s.due.getFullYear() !== new Date().getFullYear() ? 'numeric' : undefined })}`}</span>
        ) : null}
        <ChevronDown size={16} className="muted" style={{ transform: open ? 'rotate(180deg)' : '', transition: 'transform 0.15s', flex: 'none' }} />
      </div>
      {open && (
        <div className="task-body">
          {task.why && <p className="ink2">{task.why}</p>}
          {task.tips && task.tips.length > 0 && <ul className="small">{task.tips.map((tip, i) => <li key={i}>{tip}</li>)}</ul>}
          <Text multiline className="textarea" value={s.notes} onChange={(v) => setTask(task, { notes: v })} placeholder="Notes for this step…" aria-label={`Notes for ${task.title}`} rows={2} />
          <div className="row wrap">
            <TaskLink task={task} small primary={!s.done && !s.skipped} />
            {!task.custom && <AskButton small prompt={`Help me with this step: "${task.title}". What do we need to know and decide?`} />}
            <span className="grow" />
            {s.done && s.autoVendor && <span className="tiny muted row" style={{ gap: 4 }}><CheckCircle2 size={14} /> Checked off because you booked {s.autoVendor.name}</span>}
            {s.done && !s.autoVendor && s.autoDone && <span className="tiny muted row" style={{ gap: 4 }}><CheckCircle2 size={14} /> Checked off automatically from what you've entered</span>}
            {!s.done && (s.skipped
              ? <button className="btn sm ghost" onClick={() => setTask(task, { skipped: false })}><Undo2 size={14} /> Bring back</button>
              : <button className="btn sm ghost" onClick={() => setTask(task, { skipped: true })}>{task.optional ? 'Not for us' : 'Skip'}</button>)}
            {task.custom && <button className="btn sm ghost danger" onClick={() => removeItems((st) => st.customTasks, task.id, `Deleted “${task.title}”`)}><Trash2 size={14} /> Delete</button>}
          </div>
        </div>
      )}
    </div>
  );
}

function AddTask({ phase }) {
  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState('');
  if (!adding) return <button className="btn sm ghost" style={{ marginTop: 2 }} onClick={() => setAdding(true)}><Plus size={14} /> Add a step</button>;
  const save = () => {
    if (title.trim()) update((s) => { s.customTasks.push({ id: newId('t_'), phase, title: title.trim(), before: PHASE_BEFORE[phase], notes: '', done: false }); });
    setTitle('');
    setAdding(false);
  };
  return (
    <form className="row" onSubmit={(e) => { e.preventDefault(); save(); }} style={{ marginTop: 4 }}>
      <input className="input" autoFocus value={title} onChange={(e) => setTitle(e.target.value)} placeholder="What do you need to do?" onKeyDown={(e) => e.key === 'Escape' && setAdding(false)} />
      <button className="btn primary sm" type="submit">Add</button>
      <button className="btn ghost sm" type="button" onClick={() => setAdding(false)}>Cancel</button>
    </form>
  );
}
