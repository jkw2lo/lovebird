import { KeyRound, Plus } from 'lucide-react';
import { useAppState, update } from '../lib/store.js';
import { MODELS } from '../lib/models.js';
import { PageHead, Field, Text, MoneyInput } from '../components/ui.jsx';
import Saving from '../components/Saving.jsx';
import { DeleteEvent, openEvents } from '../components/Events.jsx';
import { isParty } from '../lib/derive.js';
import MagpieImport from '../components/MagpieImport.jsx';
import { StylePicker, PriorityPicker } from '../components/WeddingDetails.jsx';
import { HOBBIES } from '../data/extras.js';
import { fmtDate } from '../lib/util.js';

export default function Settings() {
  const state = useAppState();
  const w = state.wedding;
  const set = (patch) => update((s) => { Object.assign(s.wedding, patch); });
  const party = isParty(state);

  return (
    <div className="stack loose" style={{ maxWidth: 820 }}>
      <PageHead eyebrow="Settings" title={party ? 'Your event' : 'Your wedding'} />

      <section className="card pad stack">
        <h2>The details</h2>
        <div className="grid two">
          <Field label="Event name" hint={party ? undefined : 'Optional. Without one, your names are used.'}><Text value={state.event.name} onChange={(name) => update((s) => { s.event.name = name.trim(); })} placeholder={party ? 'e.g. Engagement party' : ''} /></Field>
          <span className="hide-mobile" />
          <Field label="Your name"><Text value={w.partner1} onChange={(partner1) => set({ partner1 })} /></Field>
          <Field label="Partner's name"><Text value={w.partner2} onChange={(partner2) => set({ partner2 })} /></Field>
          <Field label={party ? 'Date' : 'Wedding date'} hint="Every step in your plan gets a deadline from this."><input type="date" className="input" value={w.date} onChange={(e) => set({ date: e.target.value })} /></Field>
          <Field label="Or roughly when"><Text value={w.dateIdeas} onChange={(dateIdeas) => set({ dateIdeas })} placeholder="e.g. Fall 2027" /></Field>
          <Field label="Where"><Text value={w.city} onChange={(city) => set({ city })} /></Field>
          <Field label="Estimated guests"><input type="number" className="input" min={1} value={w.guestEstimate} onChange={(e) => set({ guestEstimate: Number(e.target.value) || 0 })} /></Field>
          <Field label="Total budget"><MoneyInput value={w.budget} onChange={(v) => set({ budget: v || 0 })} /></Field>
        </div>
        <div className="stack tight">
          <span className="label">Style</span>
          <StylePicker />
        </div>
        <PriorityPicker />
        <div className="stack tight">
          <span className="label">Your hobbies (for extras ideas)</span>
          <div className="choice-grid">{HOBBIES.map((h) => { const on = (w.hobbies || []).includes(h.key); return <button key={h.key} type="button" className={`chip ${on ? 'on' : ''}`} onClick={() => set({ hobbies: on ? w.hobbies.filter((x) => x !== h.key) : [...(w.hobbies || []), h.key] })}>{h.emoji} {h.label}</button>; })}</div>
        </div>
        <Field label="Anything else your planner should know" hint="Traditions, family situations, must-haves, things you definitely don't want.">
          <Text multiline className="textarea" rows={3} value={w.notes} onChange={(notes) => set({ notes })} />
        </Field>
      </section>

      <section className="card pad stack">
        <h2><KeyRound size={18} style={{ verticalAlign: -2 }} /> Claude (optional)</h2>
        <p className="ink2 small">With an Anthropic API key, you can chat with your planner (it sees a summary of your plan, vendors, budget and guest numbers) and paste vendor emails or quotes to fill them in automatically. Get a key at <a href="https://console.anthropic.com" target="_blank" rel="noreferrer">console.anthropic.com</a>. Most questions cost a few cents.</p>
        <div className="grid two">
          <Field label="API key" hint="Stored only in this browser. Not included in backups.">
            <input type="password" className="input" value={state.settings.apiKey} onChange={(e) => update((s) => { s.settings.apiKey = e.target.value.trim(); })} placeholder="sk-ant-…" autoComplete="off" />
          </Field>
          <Field label="Model">
            <select className="select" value={state.settings.model} onChange={(e) => update((s) => { s.settings.model = e.target.value; })}>
              {MODELS.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
            </select>
          </Field>
        </div>
        <p className="tiny muted">When you use these features, the text you send and a summary of your plan go to api.anthropic.com. What else leaves this browser: anything you share with a PIN, and your events if you sign in with Google.</p>
      </section>

      <section className="card pad stack">
        <h2>Import from Magpie</h2>
        <MagpieImport />
        {state.imports.length > 0 && <p className="tiny muted">Last import: {fmtDate(new Date(state.imports[state.imports.length - 1].at))}. Importing the same backup again updates those saves instead of duplicating them.</p>}
      </section>

      <Saving />

      <section className="card pad stack">
        <h2>Your events</h2>
        <p className="ink2 small">Planning something else too? Give it its own plan, budget and guest list.</p>
        <div className="row wrap">
          <button className="btn" onClick={() => openEvents('new')}><Plus size={15} /> New event</button>
          <button className="btn" onClick={() => openEvents()}>Switch event</button>
          <span className="grow" />
          <DeleteEvent />
        </div>
      </section>
    </div>
  );
}
