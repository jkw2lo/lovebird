import { useState } from 'react';
import { Copy, Eye, KeyRound, Pencil, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { useAppState, update, getState } from '../lib/store.js';
import { SITE_URL } from '../config.js';
import { HAS_SERVER, plural } from '../lib/util.js';
import { PARTS, boardPart, buildShare, callShare, showPin } from '../lib/share.js';
import { useShareStatus, createShare, editShare, changePin, stopShare } from '../lib/shareSync.js';
import { PageHead, Empty, Field, Modal, toast } from '../components/ui.jsx';
import SharedView from '../components/SharedView.jsx';

const siteUrl = () => (HAS_SERVER ? SITE_URL : `${window.location.origin}${window.location.pathname}`);

export default function Sharing() {
  const state = useAppState();
  const [editing, setEditing] = useState(null); // a share, or 'new'
  const [preview, setPreview] = useState(null);
  const ready = !!state.settings.shareKey;

  const show = async (share) => setPreview(await buildShare(getState(), share));

  return (
    <div className="stack loose" style={{ maxWidth: 820 }}>
      <PageHead eyebrow="Sharing" title="Share with a PIN" lede="Choose what each person sees. They type the PIN and get a view-only copy that keeps up with your changes.">
        {ready && <button className="btn primary" onClick={() => setEditing('new')}><Plus size={16} /> New share</button>}
      </PageHead>

      {!ready ? <Connect /> : state.shares.length === 0 ? (
        <div className="card"><Empty emoji="🔑" title="Nothing shared yet" action={<button className="btn primary" onClick={() => setEditing('new')}>Share something</button>}>
          For example, the timeline for your photographer, meals for your caterer, or an inspiration board for a friend.
        </Empty></div>
      ) : state.shares.map((s) => <ShareCard key={s.id} share={s} state={state} onEdit={() => setEditing(s)} onPreview={() => show(s)} />)}

      <p className="small muted">Were you sent a PIN? <a href="#/shared">See a shared plan</a></p>

      {editing && <ShareForm share={editing === 'new' ? null : editing} state={state} onClose={() => setEditing(null)} />}
      {preview && <Modal wide title="What they see" onClose={() => setPreview(null)}><SharedView content={preview} /></Modal>}
    </div>
  );
}

function Connect() {
  const [key, setKey] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const connect = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await callShare('GET', '/check', { key: key.trim() });
      update((s) => { s.settings.shareKey = key.trim(); });
      toast('Sharing is ready');
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };
  return (
    <form className="card pad stack" onSubmit={connect}>
      <h2><KeyRound size={18} style={{ verticalAlign: -2 }} /> Your sharing key</h2>
      <Field label="Sharing key" hint="The key you made when you set up the PIN service. Stored only in this browser, never in backups.">
        <input type="password" className="input" autoComplete="off" value={key} onChange={(e) => setKey(e.target.value)} />
      </Field>
      {error && <p className="small" role="alert" style={{ color: 'var(--danger)' }}>{error}</p>}
      <button className="btn primary" style={{ alignSelf: 'flex-start' }} disabled={busy || !key.trim()}>{busy ? 'Checking…' : 'Connect'}</button>
    </form>
  );
}

function partLabels(share, state) {
  return [...PARTS.filter((p) => share.parts.includes(p.key)).map((p) => p.label), ...state.boards.filter((b) => share.parts.includes(boardPart(b.id))).map((b) => `${b.emoji} ${b.name}`)];
}

function ShareCard({ share: s, state, onEdit, onPreview }) {
  const status = useShareStatus()[s.id];
  const failed = status && !['ok', 'updating'].includes(status);
  const [busy, setBusy] = useState(false);
  const attempt = async (fn) => {
    setBusy(true);
    try { await fn(); } catch (err) { toast(err.message); } finally { setBusy(false); }
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(`You can see our plans here: ${siteUrl()}#/shared\nPIN: ${showPin(s.pin)}`);
      toast('Copied. Paste it into a message.');
    } catch { toast(`Couldn't copy. The PIN is ${showPin(s.pin)}.`); }
  };
  return (
    <section className="card pad stack">
      <div className="row between wrap">
        <h2>{s.name}</h2>
        <span className="tiny muted" role="status">{status === 'updating' ? 'Updating…' : status === 'ok' ? 'Up to date' : ''}</span>
      </div>
      <div className="row between wrap">
        <span className="share-pin num">{showPin(s.pin)}</span>
        <button className="btn primary" onClick={copy}><Copy size={15} /> Copy invitation</button>
      </div>
      <div className="row wrap" style={{ gap: 6 }}>{partLabels(s, state).map((l) => <span key={l} className="chip">{l}</span>)}</div>
      {failed && <p className="small" role="alert" style={{ color: 'var(--danger)' }}>What's online may be out of date. {status}</p>}
      <div className="row wrap">
        <button className="btn sm" onClick={onPreview}><Eye size={14} /> Preview</button>
        <button className="btn sm" onClick={onEdit}><Pencil size={14} /> Change what's shared</button>
        <button className="btn sm ghost" disabled={busy} onClick={() => { if (window.confirm('Get a new PIN? The old one stops working right away.')) attempt(async () => { await changePin(s.id); toast('New PIN ready'); }); }}><RefreshCw size={14} /> New PIN</button>
        <button className="btn sm ghost danger" disabled={busy} onClick={() => { if (window.confirm(`Stop sharing with ${s.name}? The copy online is deleted.`)) attempt(async () => { await stopShare(s.id); toast('Stopped sharing'); }); }}><Trash2 size={14} /> Stop sharing</button>
      </div>
    </section>
  );
}

function ShareForm({ share, state, onClose }) {
  const [name, setName] = useState(share ? share.name : '');
  const [parts, setParts] = useState(share ? share.parts : []);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const toggle = (key) => setParts(parts.includes(key) ? parts.filter((p) => p !== key) : [...parts, key]);
  const save = async () => {
    setBusy(true);
    setError('');
    try {
      const label = name.trim() || 'Shared plan';
      if (share) editShare(share.id, { name: label, parts });
      else await createShare(label, parts);
      onClose();
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };
  const boards = state.boards.map((b) => ({ key: boardPart(b.id), label: `${b.emoji} ${b.name}`, hint: `${plural(state.saves.filter((s) => s.boardId === b.id).length, 'save')}, with your notes and prices` }));
  return (
    <Modal guard title={share ? "Change what's shared" : 'New share'} subtitle="The event's name, date and city are always shown. Anyone with the PIN can see the rest of what you pick." onClose={onClose}
      footer={<><button className="btn ghost" onClick={onClose}>Cancel</button><button className="btn primary" disabled={busy || !parts.length} onClick={save}>{busy ? 'Sharing…' : share ? 'Save' : 'Get a PIN'}</button></>}>
      <div className="stack">
        <Field label="Who is it for?" hint="Only you see this."><input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Our photographer" /></Field>
        {[['Parts of your plan', PARTS], ['Boards from Saves', boards]].map(([title, items]) => (
          <div key={title} className="stack tight" role="group" aria-label={title}>
            <span className="label">{title}</span>
            {items.map((p) => (
              <label key={p.key} className="share-part">
                <input type="checkbox" className="check" checked={parts.includes(p.key)} onChange={() => toggle(p.key)} />
                <span><span style={{ fontWeight: 600 }}>{p.label}</span><span className="tiny muted" style={{ display: 'block' }}>{p.hint}</span></span>
              </label>
            ))}
          </div>
        ))}
        {error && <p className="small" role="alert" style={{ color: 'var(--danger)' }}>{error}</p>}
      </div>
    </Modal>
  );
}
