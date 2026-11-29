import { useState } from 'react';
import { EditorSheet, type Editing } from './ui/forms';
import { useLedger } from './ui/hooks';
import { MonthView } from './ui/MonthView';
import { RestaurantsView } from './ui/RestaurantsView';
import { SettingsView } from './ui/SettingsView';

type Tab = 'month' | 'restaurants' | 'settings';

export default function App() {
  const ledger = useLedger();
  const [tab, setTab] = useState<Tab>('month');
  const [editing, setEditing] = useState<Editing>();

  if (!ledger) return <div className="loading">Loading…</div>;

  return (
    <div className="app">
      <main>
        {tab === 'month' && <MonthView ledger={ledger} onEdit={setEditing} />}
        {tab === 'restaurants' && <RestaurantsView ledger={ledger} onEdit={setEditing} />}
        {tab === 'settings' && <SettingsView ledger={ledger} />}
      </main>

      {tab !== 'settings' && (
        <button className="fab" aria-label="Add entry" onClick={() => setEditing({ kind: 'shift' })}>
          +
        </button>
      )}

      <nav className="tabbar">
        <button aria-current={tab === 'month'} onClick={() => setTab('month')}>
          <span aria-hidden>▦</span>Month
        </button>
        <button aria-current={tab === 'restaurants'} onClick={() => setTab('restaurants')}>
          <span aria-hidden>⌂</span>Restaurants
        </button>
        <button aria-current={tab === 'settings'} onClick={() => setTab('settings')}>
          <span aria-hidden>⚙</span>Settings
        </button>
      </nav>

      {editing && <EditorSheet editing={editing} ledger={ledger} onClose={() => setEditing(undefined)} onEdit={setEditing} />}
    </div>
  );
}
