import { useEffect, useState } from 'react';
import { Bird, RefreshCw, Printer, ArrowRight } from 'lucide-react';
import { SHARE_API } from '../config.js';
import { callShare, showPin } from '../lib/share.js';
import SharedView from '../components/SharedView.jsx';
import { Field } from '../components/ui.jsx';

// Typing a PIN to see what someone shared. Kept apart from the viewer's own plan.
// The PIN is remembered until the tab closes, so refreshing doesn't ask again.
const KEEP = 'lovebird:pin';
const kept = () => { try { return sessionStorage.getItem(KEEP) || ''; } catch { return ''; } };
const keep = (pin) => { try { if (pin) sessionStorage.setItem(KEEP, pin); else sessionStorage.removeItem(KEEP); } catch { /* private window */ } };

export default function Shared() {
  const [pin, setPin] = useState(kept);
  const [share, setShare] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = async (value) => {
    setBusy(true);
    setError('');
    try {
      setShare(await callShare('POST', '/open', { body: { pin: value } }));
      keep(value);
    } catch (err) {
      setError(err.message);
      if (err.status === 404) { keep(''); setShare(null); }
    } finally {
      setBusy(false);
    }
  };
  useEffect(() => { document.title = 'Shared plan · Lovebird'; if (SHARE_API && kept()) load(kept()); }, []);

  if (share) {
    return (
      <main className="shared">
        <div className="row wrap no-print" style={{ marginBottom: 24 }}>
          <span className="brand grow"><span className="brand-mark"><Bird size={15} /></span><span className="brand-name">Lovebird</span></span>
          <button className="btn sm" disabled={busy} onClick={() => load(pin)}><RefreshCw size={14} className={busy ? 'spin' : ''} /> Refresh</button>
          <button className="btn sm" onClick={() => window.print()}><Printer size={14} /> Print</button>
          <button className="btn sm ghost" onClick={() => { keep(''); setPin(''); setShare(null); }}>Close</button>
        </div>
        {error && <p className="small" role="alert" style={{ color: 'var(--danger)', marginBottom: 12 }}>{error}</p>}
        <SharedView content={share.content} />
        <p className="tiny muted" style={{ marginTop: 24 }}>View only. Last updated {new Date(share.updatedAt).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' })}.</p>
      </main>
    );
  }

  return (
    <div className="onboard">
      <form className="card stack" onSubmit={(e) => { e.preventDefault(); load(pin); }}>
        <h1>See a shared plan</h1>
        {SHARE_API ? (
          <>
            <Field label="PIN" hint="The 8 digits you were sent.">
              <input className="input pin-input num" autoFocus inputMode="numeric" autoComplete="off" value={pin.length > 4 ? showPin(pin) : pin} onChange={(e) => { setPin(e.target.value.replace(/\D/g, '').slice(0, 8)); setError(''); }} placeholder="0000 0000" />
            </Field>
            {error && <p className="small" role="alert" style={{ color: 'var(--danger)' }}>{error}</p>}
            <div className="row between wrap">
              <a className="btn ghost" href="#/">Go to my own plan</a>
              <button className="btn primary" disabled={busy || pin.length !== 8}>{busy ? 'Opening…' : <>Open <ArrowRight size={15} /></>}</button>
            </div>
          </>
        ) : <p className="ink2">Sharing isn't set up on this copy of Lovebird. <a href="#/">Go to my own plan</a></p>}
      </form>
    </div>
  );
}
