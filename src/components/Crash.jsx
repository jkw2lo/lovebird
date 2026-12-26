import { Component, useState } from 'react';
import { exportBackup } from '../lib/backup.js';

// What you see when something breaks, instead of a blank page. App.jsx puts one around
// each page, so the menu still works, and main.jsx puts one around everything.

export class CrashGuard extends Component {
  state = { error: null };

  static getDerivedStateFromError(error) { return { error }; }

  // Going to another page gives it a fresh try.
  componentDidUpdate(before) {
    if (this.state.error && before.page !== this.props.page) this.setState({ error: null });
  }

  render() {
    return this.state.error ? <Crash error={this.state.error} /> : this.props.children;
  }
}

/** `started` is false when Lovebird couldn't open your events, so there's nothing to export. */
export function Crash({ error, started = true }) {
  const [note, setNote] = useState('');
  const backup = () => exportBackup().then(() => setNote('Backup downloaded.'), (err) => setNote(`Couldn't make a backup. ${err.message}`));
  return (
    <section className="card pad stack" role="alert" style={{ maxWidth: 560, margin: '40px auto' }}>
      <h2>{started ? 'Something went wrong on this page' : "Lovebird couldn't open your events"}</h2>
      <p className="ink2">{started ? 'Your saved events are still there. Reloading usually fixes it. If it keeps happening, export a backup to be safe.' : 'Nothing was changed. Close any other Lovebird tabs, then reload.'}</p>
      <div className="row wrap">
        <button className="btn primary" onClick={() => window.location.reload()}>Reload</button>
        {started && <button className="btn" onClick={backup}>Export backup</button>}
      </div>
      {note && <p className="small">{note}</p>}
      <p className="tiny muted">Details: {error.message || String(error)}</p>
    </section>
  );
}
