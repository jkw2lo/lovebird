import { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Cloud, Copy, Download, FolderOpen, HardDrive, Loader2, LogOut, Upload, UserPlus, X } from 'lucide-react';
import { useAppState, useSaveStatus } from '../lib/store.js';
import { exportBackup, importBackup, lastBackup, parseFile } from '../lib/backup.js';
import { CAN_USE_FOLDER, chooseFolder, forgetFolder, resumeFolder, useFolder } from '../lib/folder.js';
import { HAS_CLOUD, invite, removeMember, retry, signIn, signOut, useCloud } from '../lib/cloudSync.js';
import { SITE_URL } from '../config.js';
import { eventTitle } from '../lib/derive.js';
import { HAS_SERVER, fmtDate, plural } from '../lib/util.js';
import { Field, toast } from './ui.jsx';

// Where your events are saved: the summary in the sidebar, and the section in Settings.

const Problem = ({ children }) => (children ? <p className="small" role="alert" style={{ color: 'var(--danger)' }}>{children}</p> : null);

export function SaveStatus() {
  const { id, onboarded } = useAppState();
  const disk = useSaveStatus();
  const folder = useFolder();
  const cloud = useCloud();
  const online = cloud.user ? cloud.error || cloud.status[id] : null;

  // Something you set up has stopped working: say that first.
  if (folder.state === 'paused') return <button className="save-status warn" onClick={() => resumeFolder().catch((err) => toast(err.message))}><AlertTriangle size={14} /> Resume saving to {folder.name}</button>;
  if (folder.state === 'error') return <a className="save-status warn" href="#/settings"><AlertTriangle size={14} /> Not saving to your folder</a>;
  if (online && !['saving', 'saved'].includes(online)) return <a className="save-status warn" href="#/settings" title={online === 'gone' ? '' : online}><AlertTriangle size={14} /> {online === 'gone' ? 'No longer online' : online.startsWith('Saved') ? 'Some photos not online' : 'Not saving online'}</a>;

  const places = [];
  if (online) places.push('Google');
  if (folder.state !== 'none') places.push(folder.name);
  if (HAS_SERVER && disk !== 'browser-only') places.push('this computer');
  if (!places.length) return <a className="save-status warn" href="#/settings"><AlertTriangle size={14} /> Saved in this browser only</a>;
  const busy = onboarded && (disk === 'saving' || folder.state === 'saving' || online === 'saving');
  return (
    <div className="save-status">
      {busy ? <Loader2 size={14} className="spin" /> : <CheckCircle2 size={14} style={{ color: 'var(--accent-2)' }} />}
      {busy ? 'Saving…' : `Saved to ${places.join(places.length > 2 ? ', ' : ' and ')}`}
    </div>
  );
}

export function SignInButton({ primary }) {
  const [error, setError] = useState('');
  return (
    <>
      <button type="button" className={`btn ${primary ? 'primary' : ''}`} style={{ alignSelf: 'flex-start' }} onClick={() => { setError(''); signIn().catch((err) => setError(err.message)); }}><Cloud size={15} /> Sign in with Google</button>
      <Problem>{error}</Problem>
    </>
  );
}

export default function Saving() {
  return (
    <section className="card pad stack" id="saving">
      <h2>Where your events are saved</h2>
      {HAS_CLOUD && <><Online /><div className="divider" style={{ margin: '4px 0' }} /></>}
      {HAS_SERVER && <><ThisComputer /><div className="divider" style={{ margin: '4px 0' }} /></>}
      <Folder />
      <div className="divider" style={{ margin: '4px 0' }} />
      <Backups />
    </section>
  );
}

function Online() {
  const cloud = useCloud();
  if (!cloud.ready) return <p className="small muted">Checking whether you're signed in…</p>;
  if (!cloud.user) {
    return (
      <div className="stack tight">
        <h3>Google</h3>
        <p className="ink2 small">Sign in to save every event online, open them on any device, and plan together. The events on this device are uploaded when you sign in.</p>
        <Problem>{cloud.error}</Problem>
        <SignInButton primary />
      </div>
    );
  }
  return (
    <div className="stack">
      <div className="row between wrap">
        <div><h3>Google</h3><p className="small muted">Signed in as {cloud.user.email}</p></div>
        <button className="btn sm" title="Your events stay on this device" onClick={() => signOut().catch((err) => toast(err.message))}><LogOut size={14} /> Sign out</button>
      </div>
      <OnlineStatus />
      <People />
    </div>
  );
}

function OnlineStatus() {
  const { id } = useAppState();
  const cloud = useCloud();
  const status = cloud.status[id];
  if (cloud.error) return <Problem>{cloud.error}</Problem>;
  if (status === 'gone') return <p className="small ink2">This event isn't online any more: it was deleted, or you were removed from it. This copy is only on this device now.</p>;
  if (!status || status === 'saving') return <p className="small muted">{status ? 'Saving…' : 'Not online yet'}</p>;
  if (status === 'saved') return <p className="small muted"><CheckCircle2 size={14} style={{ verticalAlign: -2, color: 'var(--accent-2)' }} /> Up to date</p>;
  if (status.startsWith('Saved')) return <Problem>{status}</Problem>;
  return <><Problem>{status}</Problem><div><button className="btn sm" onClick={() => retry(id)}>Try again</button></div></>;
}

function People() {
  const state = useAppState();
  const cloud = useCloud();
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const online = cloud.events[state.id];
  if (!online) return null;
  const owner = online.owner === cloud.user.uid;
  const attempt = async (work) => {
    setBusy(true);
    setError('');
    try { await work(); } catch (err) { setError(err.code === 'unavailable' ? "You're offline. Try again when you're back." : err.message); } finally { setBusy(false); }
  };
  const add = (e) => {
    e.preventDefault();
    const who = email.trim();
    attempt(async () => { await invite(state.id, who); setEmail(''); toast(`${who} can now open this event`); });
  };
  const copy = async () => {
    const text = `Let's plan ${eventTitle(state)} together: ${HAS_SERVER ? SITE_URL : window.location.origin + window.location.pathname}\nChoose “Sign in with Google” and use this email address.`;
    try { await navigator.clipboard.writeText(text); toast('Copied. Paste it into a message.'); } catch { toast("Couldn't copy the message"); }
  };
  return (
    <div className="stack tight">
      <span className="label">Who can edit {eventTitle(state)}</span>
      {online.members.map((m) => (
        <div key={m} className="row small">
          <span className="grow ellipsis">{m}{m === online.ownerEmail && <span className="muted"> · owner</span>}</span>
          {owner && m !== online.ownerEmail && <button className="btn ghost icon sm" disabled={busy} aria-label={`Remove ${m}`} onClick={() => { if (window.confirm(`Remove ${m}? They keep the copy already on their device, but it stops updating.`)) attempt(() => removeMember(state.id, m)); }}><X size={14} /></button>}
        </div>
      ))}
      {owner && (
        <form className="row wrap" onSubmit={add}>
          <input type="email" required className="input grow" style={{ minWidth: 200 }} value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Your partner's Google email" aria-label="Email to invite" />
          <button className="btn" disabled={busy || !email.trim()}><UserPlus size={15} /> Give access</button>
          {online.members.length > 1 && <button type="button" className="btn ghost" onClick={copy}><Copy size={14} /> Copy invitation</button>}
        </form>
      )}
      {owner && <span className="hint tiny muted">They see and change everything in this event, planner chat included. Lovebird doesn't email them, so send them the link yourself.</span>}
      <Problem>{error}</Problem>
    </div>
  );
}

function ThisComputer() {
  const status = useSaveStatus();
  return (
    <div className="stack tight">
      <h3><HardDrive size={16} style={{ verticalAlign: -2 }} /> The Lovebird project</h3>
      <p className="ink2 small">Every change is saved as JSON in the <code>data</code> folder: one file per event in <code>data/events</code>, photos in <code>data/photos</code>, and a copy from each of the last 30 days in <code>data/history</code>. It's never uploaded to GitHub.</p>
      <div><span className={`chip ${status === 'browser-only' ? 'warn' : 'green'}`}>{status === 'browser-only' ? 'Data folder not reachable' : 'Saving'}</span></div>
    </div>
  );
}

function Folder() {
  const folder = useFolder();
  const [error, setError] = useState('');
  const run = (work) => () => { setError(''); work().catch((err) => setError(err.message)); };
  return (
    <div className="stack tight">
      <h3><FolderOpen size={16} style={{ verticalAlign: -2 }} /> A folder you choose</h3>
      {!CAN_USE_FOLDER ? (
        <p className="ink2 small">Chrome and Edge on a computer can keep a JSON file up to date in a folder you pick. This browser can't, so {HAS_CLOUD ? 'sign in with Google or ' : ''}export a backup now and then.</p>
      ) : folder.state === 'none' ? (
        <>
          <p className="ink2 small">Lovebird keeps <code>lovebird.json</code> and your photos up to date there after every change. Pick one in iCloud Drive, Dropbox or Google Drive and it's backed up too.</p>
          <div><button className="btn" onClick={run(chooseFolder)}><FolderOpen size={15} /> Choose a folder…</button></div>
        </>
      ) : (
        <>
          <p className="ink2 small">
            {folder.state === 'paused' ? <>Your browser needs your OK to keep saving to <strong>{folder.name}</strong>.</>
              : folder.state === 'error' ? <strong>Not saving to a folder right now.</strong>
                : <>Every change is saved to <code>{folder.name}/lovebird.json</code>.</>}
          </p>
          <Problem>{folder.error}</Problem>
          <div className="row wrap">
            {folder.state === 'paused' && <button className="btn primary" onClick={run(resumeFolder)}>Resume saving</button>}
            <button className="btn sm" onClick={run(chooseFolder)}>Change folder…</button>
            <button className="btn sm ghost" title="The files stay where they are" onClick={run(forgetFolder)}>Stop saving there</button>
          </div>
        </>
      )}
      <Problem>{error}</Problem>
    </div>
  );
}

function Backups() {
  const [last, setLast] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => { lastBackup().then(setLast); }, []);
  const restore = async (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    setError('');
    try {
      const backup = parseFile(await file.text());
      const what = backup.state ? 'This backup holds one plan. It replaces the event you have open.'
        : `This backup holds ${plural(backup.events.length, 'event')}: ${backup.events.map((p) => eventTitle(p)).join(', ')}. ${backup.events.length === 1 ? 'It replaces' : 'They replace'} the same ${backup.events.length === 1 ? 'event' : 'events'} here. Other events stay as they are.`;
      if (!window.confirm(`${what} Continue?`)) return;
      await importBackup(backup);
      toast('Restored from backup');
    } catch (err) { setError(err instanceof SyntaxError ? "That file isn't a Lovebird backup." : err.message); }
  };
  return (
    <div className="stack tight">
      <h3>Backup file</h3>
      <p className="ink2 small">One JSON file with every event, photos included (not your API key or sharing key). {last ? `Last exported ${fmtDate(new Date(last))}.` : 'Not exported from this browser yet.'}</p>
      <div className="row wrap">
        <button className="btn" onClick={async () => { await exportBackup(); setLast(Date.now()); toast('Backup downloaded'); }}><Download size={15} /> Export backup</button>
        <label className="btn"><Upload size={15} /> Restore from backup…<input type="file" accept=".json,application/json" hidden onChange={restore} /></label>
      </div>
      <Problem>{error}</Problem>
    </div>
  );
}
