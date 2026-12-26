import { ExternalLink, Check, Circle } from 'lucide-react';
import { fmtDate, fmtTime, hostOf, money, plural } from '../lib/util.js';
import { Bar } from './ui.jsx';

// A shared copy, view only. It arrives from the internet and this page also holds the
// viewer's own plan, so only ordinary links and pictures are allowed through.
const safeLink = (url) => (/^https?:\/\//i.test(url || '') ? url : undefined);
const safeImage = (src) => (/^(https:\/\/|data:image\/(webp|jpeg|png);base64,)/i.test(src || '') ? src : null);

const RSVP = { not_sent: 'Not invited yet', pending: 'Awaiting reply', yes: 'Coming', no: "Can't come" };

export default function SharedView({ content }) {
  return (
    <div className="stack loose">
      <header>
        <h1>{content.couple}</h1>
        <p className="ink2">{[content.date && fmtDate(content.date, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }), content.city].filter(Boolean).join(' · ')}</p>
      </header>
      {content.parts.map((p, i) => {
        const View = VIEWS[p.kind];
        if (!View) return null;
        const empty = Array.isArray(p.data) && !p.data.length;
        return <section key={i} className="stack"><h2>{p.title}</h2>{empty ? <p className="muted">Nothing here yet.</p> : <View data={p.data} />}</section>;
      })}
      {!content.parts.length && <p className="muted">Nothing is shared right now.</p>}
    </div>
  );
}

function Table({ head, rows }) {
  return (
    <div className="card shared-table">
      <table className="data">
        <thead><tr>{head.map((h) => <th key={h}>{h}</th>)}</tr></thead>
        <tbody>{rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j}>{c}</td>)}</tr>)}</tbody>
      </table>
    </div>
  );
}

const VIEWS = {
  timeline: ({ data }) => (
    <div className="card pad">
      {data.map((r, i) => (
        <div key={i} className="shared-time">
          <span className="num" style={{ fontWeight: 600 }}>{fmtTime(r.time)}</span>
          <div><div style={{ fontWeight: 600 }}>{r.title}</div>{r.who && <div className="small ink2">{r.who}</div>}{r.notes && <div className="small muted">{r.notes}</div>}</div>
        </div>
      ))}
    </div>
  ),
  contacts: ({ data }) => (
    <div className="grid auto">
      {data.map((v, i) => (
        <div key={i} className="card pad stack tight">
          <span className="tiny muted">{v.kind}</span>
          <h3>{v.name}</h3>
          {v.person && <div className="small">{v.person}</div>}
          {v.phone && <a className="small" href={`tel:${v.phone}`}>{v.phone}</a>}
          {v.email && <a className="small" href={`mailto:${v.email}`} style={{ overflowWrap: 'anywhere' }}>{v.email}</a>}
        </div>
      ))}
    </div>
  ),
  seating: ({ data }) => (
    <div className="grid auto">
      {data.map((t, i) => (
        <div key={i} className="card pad stack tight">
          <h3>{t.name}</h3>
          {t.guests.length ? t.guests.map((g, j) => <div key={j} className="small">{g}</div>) : <div className="small muted">No one yet</div>}
        </div>
      ))}
    </div>
  ),
  guests: ({ data }) => (
    <>
      <p className="small muted">{plural(data.length, 'guest')}, {data.filter((g) => g.rsvp === 'yes').length} coming</p>
      <Table head={['Name', 'Household', 'Reply']} rows={data.map((g) => [g.name, g.party, RSVP[g.rsvp] || ''])} />
    </>
  ),
  meals: ({ data }) => {
    const counts = {};
    for (const g of data) counts[g.meal || 'Not chosen yet'] = (counts[g.meal || 'Not chosen yet'] || 0) + 1;
    return (
      <>
        <div className="row wrap" style={{ gap: 6 }}>{Object.entries(counts).map(([m, n]) => <span key={m} className="chip">{m}: {n}</span>)}</div>
        <Table head={['Name', 'Meal', 'Dietary needs', 'Table']} rows={data.map((g) => [`${g.name}${g.child ? ' (child)' : ''}`, g.meal, g.dietary, g.table])} />
      </>
    );
  },
  plan: ({ data }) => data.map((p, i) => (
    <div key={i} className="card pad stack tight">
      <div className="row between"><h3>{p.name}</h3><span className="tiny muted">{p.steps.filter((s) => s.done).length} of {p.steps.length}</span></div>
      {p.steps.map((s, j) => <div key={j} className="row small" style={{ gap: 8 }}>{s.done ? <Check size={14} aria-label="Done" /> : <Circle size={14} className="muted" aria-label="To do" />}<span className={s.done ? 'muted' : ''}>{s.title}</span></div>)}
    </div>
  )),
  budget: ({ data }) => (
    <>
      <div className="card pad stack tight"><div><strong className="num">{money(data.committed)}</strong> of {money(data.total)}, {money(data.paid)} paid</div><Bar committed={data.committed} paid={data.paid} total={data.total} /></div>
      <Table head={['Category', 'Target', 'Committed', 'Paid']} rows={data.lines.map((l) => [l.label, money(l.target), money(l.committed), money(l.paid)])} />
    </>
  ),
  board: ({ data }) => (
    <div className="masonry">
      {data.map((s, i) => {
        const link = safeLink(s.url);
        const image = safeImage(s.image);
        return (
          <div key={i} className="card save-card">
            {image && <img src={image} alt="" loading="lazy" referrerPolicy="no-referrer" />}
            <div className="bd">
              {link ? <a className="title" href={link} target="_blank" rel="noreferrer">{s.title} <ExternalLink size={12} /></a> : <span className="title">{s.title}</span>}
              <div className="tiny muted">{[s.site || (link && hostOf(link)), s.price].filter(Boolean).join(' · ')}</div>
              {s.notes && <p className="small ink2" style={{ whiteSpace: 'pre-line' }}>{s.notes}</p>}
            </div>
          </div>
        );
      })}
    </div>
  ),
};
