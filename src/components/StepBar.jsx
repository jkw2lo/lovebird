import { useSyncExternalStore } from 'react';
import { ArrowRight, CheckCircle2, ListChecks, X } from 'lucide-react';
import { useAppState } from '../lib/store.js';
import { allTasks, nextStep, taskStatus } from '../lib/derive.js';
import { completeStep } from '../lib/actions.js';
import TaskLink, { hasLink } from './TaskLink.jsx';

// Keeps the thread between the plan and the rest of the app: the step you came
// here to do, and once it's done, the next one.

const KEY = 'lovebird:step';
let active = sessionStorage.getItem(KEY);
const listeners = new Set();
function setActive(id) {
  active = id;
  if (id) sessionStorage.setItem(KEY, id); else sessionStorage.removeItem(KEY);
  listeners.forEach((fn) => fn());
}
export const startStep = (id) => setActive(id);

export default function StepBar({ section }) {
  const state = useAppState();
  const id = useSyncExternalStore((fn) => { listeners.add(fn); return () => listeners.delete(fn); }, () => active);
  const task = id && allTasks(state).find((t) => t.id === id);
  if (!task) return null;
  // Only on the page where the step happens; anywhere else it would be noise.
  const home = task.category ? ['vendors'] : [task.tool];
  if (!home.includes(section)) return null;

  const close = <button className="btn ghost icon sm" aria-label="Hide this step" onClick={() => setActive(null)}><X size={15} /></button>;

  if (taskStatus(state, task).done) {
    const next = nextStep(state);
    return (
      <div className="step-bar done no-print" role="status">
        <CheckCircle2 size={18} />
        <div className="grow"><strong>{task.title}: done.</strong> {next ? <>Next up: {next.title}.</> : 'That was the last one on your plan.'}</div>
        <div className="row">
          {next && (hasLink(next) ? <TaskLink task={next} small primary /> : <a className="btn sm primary" href={`#/plan/${next.id}`}>See the step <ArrowRight size={14} /></a>)}
          {close}
        </div>
      </div>
    );
  }
  return (
    <div className="step-bar no-print">
      <ListChecks size={18} />
      <div className="grow">
        <span className="muted">Working on</span> <a href={`#/plan/${task.id}`}><strong>{task.title}</strong></a>
        {task.books && <span className="muted"> · checked off when you book someone</span>}
      </div>
      <div className="row">
        {!task.books && <button className="btn sm" onClick={() => completeStep(task)}>Mark done</button>}
        {close}
      </div>
    </div>
  );
}
