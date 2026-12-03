import { useEffect, useState } from 'react';
import { todayIso } from './domain';
import { ensureCategories } from './data/categories';
import { CalendarView } from './ui/CalendarView';
import { EditorSheet, type Editing } from './ui/forms';
import { useLedger, usePlanner } from './ui/hooks';
import { ListsView, type ListsTab } from './ui/ListsView';
import { MonthView } from './ui/MonthView';
import { ReportView } from './ui/ReportView';
import { RestaurantsView } from './ui/RestaurantsView';
import { SettingsView } from './ui/SettingsView';

/** The report opens from the Month screen (it has no tab of its own, so the tab bar fits a phone). */
type Tab = 'month' | 'report' | 'calendar' | 'lists' | 'restaurants' | 'settings';

export default function App() {
  const ledger = useLedger();
  const planner = usePlanner();
  const [tab, setTab] = useState<Tab>('month');
  const [listsTab, setListsTab] = useState<ListsTab>('todo');
  const [month, setMonth] = useState(todayIso().slice(0, 7));
  const [editing, setEditing] = useState<Editing>();

  useEffect(() => {
    ensureCategories().catch(() => undefined);
  }, []);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [tab]);

  if (!ledger || !planner) return <div className="loading">Loading…</div>;

  const today = todayIso();
  const dueNow = planner.todos.filter((t) => !t.done && t.due && t.due <= today).length;

  return (
    <div className="app">
      <main>
        {tab === 'month' && (
          <MonthView ledger={ledger} onEdit={setEditing} month={month} setMonth={setMonth} onReport={() => setTab('report')} />
        )}
        {tab === 'report' && (
          <>
            <button className="link-btn back-link" onClick={() => setTab('month')}>
              ‹ Month
            </button>
            <ReportView ledger={ledger} onEdit={setEditing} month={month} setMonth={setMonth} />
          </>
        )}
        {tab === 'calendar' && <CalendarView ledger={ledger} planner={planner} onEdit={setEditing} month={month} setMonth={setMonth} />}
        {tab === 'lists' && <ListsView planner={planner} onEdit={setEditing} tab={listsTab} setTab={setListsTab} />}
        {tab === 'restaurants' && <RestaurantsView ledger={ledger} onEdit={setEditing} />}
        {tab === 'settings' && <SettingsView ledger={ledger} onEdit={setEditing} />}
      </main>

      {(tab === 'month' || tab === 'restaurants') && (
        <button className="fab" aria-label="Add entry" onClick={() => setEditing({ kind: 'shift' })}>
          +
        </button>
      )}

      <nav className="tabbar">
        <button aria-current={tab === 'month' || tab === 'report'} onClick={() => setTab('month')}>
          <span aria-hidden>€</span>Month
        </button>
        <button aria-current={tab === 'calendar'} onClick={() => setTab('calendar')}>
          <span aria-hidden>▦</span>Calendar
        </button>
        <button aria-current={tab === 'lists'} onClick={() => setTab('lists')}>
          <span aria-hidden className="tab-icon">
            ☑{dueNow > 0 && <b className="tab-badge" aria-label={`${dueNow} due`}>{dueNow}</b>}
          </span>
          To-do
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
