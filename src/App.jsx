import { House, ListChecks, Handshake, Wallet, Users, LayoutGrid, Bookmark, Clock, Settings as Gear, Bird, Plus, PartyPopper, Ellipsis, Share2 } from 'lucide-react';
import { Fragment, useEffect, useState } from 'react';
import { useAppState } from './lib/store.js';
import { useRoute, useScrollMemory, Toaster, Drawer } from './components/ui.jsx';
import { allTasks, taskStatus } from './lib/derive.js';
import { startFolder } from './lib/folder.js';
import { startCloud } from './lib/cloudSync.js';
import Events, { EventCard } from './components/Events.jsx';
import { SaveStatus } from './components/Saving.jsx';
import { CrashGuard } from './components/Crash.jsx';
import Assistant from './components/Assistant.jsx';
import QuickAdd, { openQuickAdd } from './components/QuickAdd.jsx';
import StepBar from './components/StepBar.jsx';
import WeddingDetails from './components/WeddingDetails.jsx';
import { Celebrations, Milestones } from './components/Celebrate.jsx';
import Onboarding from './views/Onboarding.jsx';
import Home from './views/Home.jsx';
import Plan from './views/Plan.jsx';
import Vendors from './views/Vendors.jsx';
import VendorCategory from './views/VendorCategory.jsx';
import VendorDetail from './views/VendorDetail.jsx';
import Budget from './views/Budget.jsx';
import Guests from './views/Guests.jsx';
import Seating from './views/Seating.jsx';
import Saves from './views/Saves.jsx';
import DayOf from './views/DayOf.jsx';
import Settings from './views/Settings.jsx';
import Extras from './views/Extras.jsx';
import Sharing from './views/Sharing.jsx';
import Shared from './views/Shared.jsx';
import { SHARE_API } from './config.js';
import { startShareSync } from './lib/shareSync.js';

// Grouped by what you're doing: following the plan, choosing, keeping track, the day itself.
const NAV = [
  { items: [
    { path: '', label: 'Today', icon: House },
    { path: 'plan', label: 'Plan', icon: ListChecks },
  ] },
  { label: 'Choose', items: [
    { path: 'vendors', label: 'Vendors', icon: Handshake },
    { path: 'saves', label: 'Saves', icon: Bookmark },
    { path: 'extras', label: 'Extras', icon: PartyPopper },
  ] },
  { label: 'Keep track', items: [
    { path: 'budget', label: 'Budget', icon: Wallet },
    { path: 'guests', label: 'Guests', icon: Users },
  ] },
  { label: 'The day', items: [
    { path: 'seating', label: 'Seating', icon: LayoutGrid },
    { path: 'dayof', label: 'Day-of timeline', icon: Clock },
    ...(SHARE_API ? [{ path: 'sharing', label: 'Sharing', icon: Share2 }] : []),
  ] },
];
const PAGES = [...NAV.flatMap((g) => g.items), { path: 'settings', label: 'Settings', icon: Gear }];
// On a phone these get a tab; the rest are under More.
const TABS = ['', 'plan', 'vendors', 'budget', 'guests'];

function routeView(parts, query) {
  const [a, b] = parts;
  switch (a) {
    case undefined: case '': return <Home />;
    case 'plan': return <Plan focus={b} />;
    case 'vendors': return b ? <VendorCategory category={b} /> : <Vendors />;
    case 'vendor': return <VendorDetail id={b} query={query} />;
    case 'budget': return <Budget query={query} />;
    case 'guests': return <Guests query={query} />;
    case 'seating': return <Seating />;
    case 'saves': return <Saves board={b} />;
    case 'dayof': return <DayOf />;
    case 'extras': return <Extras />;
    case 'sharing': return SHARE_API ? <Sharing /> : <Home />;
    case 'settings': return <Settings />;
    default: return <Home />;
  }
}

export default function App() {
  const state = useAppState();
  const { parts, query } = useRoute();
  const [more, setMore] = useState(false);
  useScrollMemory();
  const section = parts[0] === 'vendor' ? 'vendors' : parts[0] || '';
  const page = PAGES.find((p) => p.path === section);
  useEffect(() => { if (parts[0] === 'shared') return; document.title = page && page.path && state.onboarded ? `${page.label} · Lovebird` : 'Lovebird'; }, [page, state.onboarded, parts[0]]);

  useEffect(startShareSync, []);
  useEffect(startFolder, []);
  useEffect(() => startCloud(), []);

  if (parts[0] === 'shared') return <><Shared /><Toaster /></>;
  if (!state.onboarded) return <><Onboarding /><Celebrations /><Toaster /></>;

  const overdue = allTasks(state).filter((t) => { const s = taskStatus(state, t); return !t.optional && !s.done && !s.skipped && s.daysLeft !== null && s.daysLeft < 0; }).length;

  return (
    <div className="shell">
      <aside className="sidebar">
        <a className="brand" href="#/">
          <span className="brand-mark"><Bird size={17} /></span>
          <span className="brand-name">Lovebird</span>
        </a>
        <EventCard />
        <button className="btn primary" style={{ justifyContent: 'flex-start', paddingLeft: 12 }} onClick={() => openQuickAdd()} title="Add something (N)">
          <Plus size={17} /> Add something <kbd className="kbd">N</kbd>
        </button>
        <nav className="nav">
          {NAV.map((group, i) => (
            <div key={i} className="nav-group">
              {group.label && <div className="nav-label">{group.label}</div>}
              {group.items.map((item) => (
                <a key={item.path} href={`#/${item.path}`} className={section === item.path ? 'active' : ''} aria-current={section === item.path ? 'page' : undefined}>
                  <item.icon size={17} /> {item.label}
                  {item.path === 'plan' && overdue > 0 && <span className="badge" title={`${overdue} to catch up on`}>{overdue}</span>}
                </a>
              ))}
            </div>
          ))}
          <div className="nav-sep" />
          <a href="#/settings" className={section === 'settings' ? 'active' : ''}><Gear size={17} /> Settings</a>
        </nav>
        <div className="sidebar-foot"><SaveStatus /></div>
      </aside>

      <main className="main">
        <header className="mobile-top">
          <a className="brand" href="#/"><span className="brand-mark"><Bird size={15} /></span><span className="brand-name">Lovebird</span></a>
          <span className="grow" />
          <button className="btn primary icon" aria-label="Add something" onClick={() => openQuickAdd()}><Plus size={19} /></button>
        </header>
        <Fragment key={state.id}>
          <StepBar section={section} />
          <CrashGuard page={parts.join('/')}>{routeView(parts, query)}</CrashGuard>
        </Fragment>
      </main>

      <nav className="mobile-nav" aria-label="Main">
        {TABS.map((path) => PAGES.find((p) => p.path === path)).map((item) => (
          <a key={item.path} href={`#/${item.path}`} className={section === item.path ? 'active' : ''} aria-current={section === item.path ? 'page' : undefined}>
            <item.icon size={20} /> {item.label}
          </a>
        ))}
        <button className={TABS.includes(section) ? '' : 'active'} onClick={() => setMore(true)} aria-haspopup="dialog"><Ellipsis size={20} /> More</button>
      </nav>
      {more && (
        <Drawer label="More pages" sheet onClose={() => setMore(false)}>
          <EventCard onClick={() => setMore(false)} />
          <nav className="nav more-nav">
            {PAGES.filter((p) => !TABS.includes(p.path)).map((item) => (
              <a key={item.path} href={`#/${item.path}`} className={section === item.path ? 'active' : ''} onClick={() => setMore(false)}><item.icon size={20} /> {item.label}</a>
            ))}
          </nav>
          <SaveStatus />
        </Drawer>
      )}

      <Assistant />
      <QuickAdd />
      <WeddingDetails />
      <Events />
      <Milestones key={state.id} />
      <Celebrations />
      <Toaster />
    </div>
  );
}
