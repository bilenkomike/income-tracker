import { useEffect, useState } from 'react';
import { todayIso } from './domain';
import { ensureCategories } from './data/categories';
import { EditorSheet, type Editing } from './ui/forms';
import { useLedger } from './ui/hooks';
import { MonthView } from './ui/MonthView';
import { ReportView } from './ui/ReportView';
import { RestaurantsView } from './ui/RestaurantsView';
import { SettingsView } from './ui/SettingsView';

type Tab = 'month' | 'report' | 'restaurants' | 'settings';

export default function App() {
  const ledger = useLedger();
  const [tab, setTab] = useState<Tab>('month');
  const [month, setMonth] = useState(todayIso().slice(0, 7));
  const [editing, setEditing] = useState<Editing>();

  useEffect(() => {
    ensureCategories().catch(() => undefined);
  }, []);

  if (!ledger) return <div className="loading">Loading…</div>;

  return (
    <div className="app">
      <main>
        {tab === 'month' && (
          <MonthView ledger={ledger} onEdit={setEditing} month={month} setMonth={setMonth} onReport={() => setTab('report')} />
        )}
        {tab === 'report' && <ReportView ledger={ledger} onEdit={setEditing} month={month} setMonth={setMonth} />}
        {tab === 'restaurants' && <RestaurantsView ledger={ledger} onEdit={setEditing} />}
        {tab === 'settings' && <SettingsView ledger={ledger} onEdit={setEditing} />}
      </main>

      {(tab === 'month' || tab === 'restaurants') && (
        <button className="fab" aria-label="Add entry" onClick={() => setEditing({ kind: 'shift' })}>
          +
        </button>
      )}

      <nav className="tabbar">
        <button aria-current={tab === 'month'} onClick={() => setTab('month')}>
          <span aria-hidden>▦</span>Month
        </button>
        <button aria-current={tab === 'report'} onClick={() => setTab('report')}>
          <span aria-hidden>≡</span>Report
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
