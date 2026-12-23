import { useState } from 'react';
import { Copy, Mail, Check } from 'lucide-react';
import { getState } from '../lib/store.js';
import { firstEmail, followUpEmail, mailtoLink } from '../lib/emails.js';
import { reachedOut, setVendor } from '../lib/actions.js';
import { hostOf, normalizeUrl } from '../lib/util.js';
import { Modal, Field, toast } from './ui.jsx';

// A draft to edit and send from your own email. Lovebird never sends anything itself.
export default function EmailModal({ vendor, onClose }) {
  const again = vendor.status === 'contacted';
  const [draft, setDraft] = useState(() => (again ? followUpEmail : firstEmail)(getState(), vendor));
  const [to, setTo] = useState(vendor.email || '');
  const [taken, setTaken] = useState(false);
  const site = vendor.website ? normalizeUrl(vendor.website) : '';

  const keepAddress = () => { if (to.trim() && to.trim() !== vendor.email) setVendor(vendor.id, { email: to.trim() }); };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(draft.body);
      keepAddress();
      setTaken(true);
      toast('Message copied');
    } catch {
      toast("Couldn't copy. Select the text and copy it yourself.");
    }
  };

  return (
    <Modal wide guard={!taken} onClose={onClose}
      title={again ? `Follow up with ${vendor.name || 'them'}` : `Write to ${vendor.name || 'them'}`}
      subtitle="Change anything you like, then send it from your own email. It leaves out your budget, so you see their prices first."
      footer={taken ? (
        <>
          <span className="small muted" style={{ marginRight: 'auto' }}>Did you send it?</span>
          <button className="btn ghost" onClick={onClose}>Not yet</button>
          <button className="btn primary" onClick={() => { reachedOut(vendor); onClose(); }}><Check size={15} /> Yes, it's sent</button>
        </>
      ) : (
        <>
          <button className="btn" onClick={copy}><Copy size={15} /> Copy message</button>
          <a className="btn primary" href={mailtoLink(to, draft)} onClick={() => { keepAddress(); setTaken(true); }}><Mail size={15} /> Open in email app</a>
        </>
      )}>
      <div className="stack">
        <Field label="To">
          <input className="input" type="email" value={to} onChange={(e) => setTo(e.target.value)} placeholder="Their email address" />
        </Field>
        {!to.trim() && <p className="tiny muted">No address? Copy the message into {site ? <a href={site} target="_blank" rel="noreferrer">the contact form on {hostOf(site) || 'their website'}</a> : 'the contact form on their website'}, or a direct message.</p>}
        <Field label="Subject"><input className="input" value={draft.subject} onChange={(e) => setDraft({ ...draft, subject: e.target.value })} /></Field>
        <Field label="Message"><textarea className="textarea" rows={15} value={draft.body} onChange={(e) => setDraft({ ...draft, body: e.target.value })} /></Field>
      </div>
    </Modal>
  );
}
