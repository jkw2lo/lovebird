import { useState } from 'react';
import { ArrowRight, ArrowLeft, Bird } from 'lucide-react';
import { update, useAppState, useEvents, openEvent } from '../lib/store.js';
import { HAS_CLOUD, useCloud } from '../lib/cloudSync.js';
import { SignInButton } from '../components/Saving.jsx';
import { eventTitle } from '../lib/derive.js';
import { Field, MoneyInput, go } from '../components/ui.jsx';
import MagpieImport from '../components/MagpieImport.jsx';
import { StylePicker, PriorityPicker } from '../components/WeddingDetails.jsx';
import { VENUE_CITIES } from '../data/venues.js';
import { SHARE_API } from '../config.js';
import { money } from '../lib/util.js';


export default function Onboarding() {
  const state = useAppState();
  const w = state.wedding;
  const others = useEvents().filter((p) => p.onboarded);
  const cloud = useCloud();
  const [step, setStep] = useState(0);
  const set = (patch) => update((s) => { Object.assign(s.wedding, patch); });
  const [budgetSet, setBudgetSet] = useState(false);

  const finish = () => {
    update((s) => {
      s.onboarded = true;
      s.startedAt = Date.now();
      s.tasks.vision = { ...(s.tasks.vision || {}), done: !!(w.style || w.priorities.length) };
      if (budgetSet && s.wedding.budget) s.tasks.budget = { ...(s.tasks.budget || {}), done: true };
    });
    go('');
  };

  const steps = [
    {
      title: 'Congratulations! Let’s plan your wedding.',
      lede: 'Lovebird is your planner in an app. It walks you through what to book and when, keeps every vendor, quote, link and guest in one place, and tells you what to focus on next. A few quick questions to set it up:',
      body: (
        <div className="grid two">
          <Field label="Your name"><input className="input" autoFocus value={w.partner1} onChange={(e) => set({ partner1: e.target.value })} placeholder="First name" /></Field>
          <Field label="Your partner's name"><input className="input" value={w.partner2} onChange={(e) => set({ partner2: e.target.value })} placeholder="First name" /></Field>
          {HAS_CLOUD && cloud.ready && !cloud.user && (
            <div className="stack tight" style={{ gridColumn: '1 / -1' }}>
              <span className="small muted">Already planning on another device, or invited by your partner?</span>
              <SignInButton />
            </div>
          )}
          {cloud.user && <p className="small muted" style={{ gridColumn: '1 / -1' }}>Signed in as {cloud.user.email}.{others.length ? '' : ' No saved events yet, so let’s start one.'}</p>}
          {others.length > 0 && (
            <div className="row wrap" style={{ gridColumn: '1 / -1' }}>
              {others.map((p) => <button key={p.id} type="button" className="btn" onClick={() => openEvent(p.id)}>Open {eventTitle(p)}</button>)}
            </div>
          )}
          {SHARE_API && <p className="small muted" style={{ gridColumn: '1 / -1' }}>Were you sent a PIN? <a href="#/shared">See a shared plan</a></p>}
        </div>
      ),
    },
    {
      title: 'Do you have a date?',
      lede: 'If not, that’s completely normal; most couples pick it when they book the venue. Every step in your plan gets a due date once it’s set.',
      body: (
        <div className="stack">
          <Field label="Wedding date"><input type="date" className="input" value={w.date} onChange={(e) => set({ date: e.target.value })} /></Field>
          {!w.date && (
            <Field label="Or, roughly when?" hint="A season, a month, or a few dates you're considering.">
              <input className="input" value={w.dateIdeas} onChange={(e) => set({ dateIdeas: e.target.value })} placeholder="e.g. Fall 2027, a Saturday in September" />
            </Field>
          )}
          <Field label="Where?" hint="City, region, or 'not sure yet'."><input className="input" value={w.city} onChange={(e) => set({ city: e.target.value })} placeholder="e.g. Hudson Valley, NY" /></Field>
          <div className="row wrap" style={{ gap: 6, marginTop: -4 }}>
            <span className="tiny muted">We have researched venues in:</span>
            {VENUE_CITIES.map((c) => <button key={c.label} type="button" className={`chip ${w.city === c.label ? 'on' : ''}`} onClick={() => set({ city: c.label })}>{c.label}</button>)}
          </div>
        </div>
      ),
    },
    {
      title: 'How big, and how much?',
      lede: 'Rough guesses are fine. You can change these any time, and the budget gets split into suggested amounts per category for you.',
      body: (
        <div className="stack">
          <Field label={`About how many guests? ${w.guestEstimate}`}>
            <input type="range" min="10" max="350" step="5" value={w.guestEstimate} onChange={(e) => set({ guestEstimate: Number(e.target.value) })} />
          </Field>
          <Field label="Total budget" hint={`${w.budget && w.guestEstimate ? `That's about ${money(w.budget / w.guestEstimate)} per guest. ` : ''}Not sure yet? Leave this as it is; an early step in your plan works it out with you.`}>
            <MoneyInput value={w.budget} onChange={(v) => { set({ budget: v || 0 }); setBudgetSet(!!v); }} />
          </Field>
        </div>
      ),
    },
    {
      title: 'What should it feel like?',
      lede: 'Pick any words that fit, and up to three things that matter most to you both. Your planner uses these to weigh advice.',
      body: (
        <div className="stack loose">
          <StylePicker />
          <PriorityPicker />
        </div>
      ),
    },
    {
      title: 'Bring in what you’ve already saved',
      lede: 'If you’ve been collecting venues, dresses or ideas in Magpie, import them now. You can also do this later from Saves.',
      body: <MagpieImport />,
    },
  ];
  const s = steps[step];
  const last = step === steps.length - 1;

  return (
    <div className="onboard">
      <form className="card" onSubmit={(e) => { e.preventDefault(); if (document.activeElement) document.activeElement.blur(); if (last) finish(); else setStep(step + 1); }}>
        <div className="row" style={{ marginBottom: 18, gap: 8 }}>
          <span className="brand-mark"><Bird size={17} /></span>
          <span className="brand-name">Lovebird</span>
        </div>
        <div className="steps" role="img" aria-label={`Step ${step + 1} of ${steps.length}`}>{steps.map((_, i) => <span key={i} className={i <= step ? 'on' : ''} />)}</div>
        <h1>{s.title}</h1>
        <p className="ink2" style={{ marginBottom: 22 }}>{s.lede}</p>
        {s.body}
        <div className="row between" style={{ marginTop: 28 }}>
          {step > 0 ? <button type="button" className="btn ghost" onClick={() => setStep(step - 1)}><ArrowLeft size={16} /> Back</button> : <span />}
          <div className="row">
            {step > 0 && !last && <button type="button" className="btn ghost" onClick={finish}>Finish later</button>}
            <button className="btn primary">
              {last ? 'Open my planner' : 'Continue'} <ArrowRight size={16} />
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
