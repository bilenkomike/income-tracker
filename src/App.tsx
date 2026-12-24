import { useEffect, useState } from 'react';
import { todayIso } from './domain';
import { ensureCategories } from './data/categories';
import { Icon } from './ui/bits';
import { CalendarView } from './ui/CalendarView';
import { EditorSheet, type Editing } from './ui/forms';
import { useLedger, usePlanner } from './ui/hooks';
import type { IconName } from './ui/icons';
import { ListsView, type ListsTab } from './ui/ListsView';
import { MonthView } from './ui/MonthView';
import { ReportView } from './ui/ReportView';
import { RestaurantsView } from './ui/RestaurantsView';
import { SettingsView } from './ui/SettingsView';
import { ShiftsView } from './ui/ShiftsView';
import { defaultShiftsFilter, type ShiftsFilter } from './ui/shiftsFilter';

/** The report and settings open from Home; they have no tab of their own, so the tab bar fits a phone. */
type Tab = 'month' | 'report' | 'calendar' | 'shifts' | 'lists' | 'restaurants' | 'settings';

export default function App() {
  const ledger = useLedger();
  const planner = usePlanner();
  const [tab, setTab] = useState<Tab>('month');
  const [listsTab, setListsTab] = useState<ListsTab>('todo');
  const [month, setMonth] = useState(todayIso().slice(0, 7));
  const [editing, setEditing] = useState<Editing>();
  const [shiftsFilter, setShiftsFilter] = useState<ShiftsFilter>(defaultShiftsFilter);

  /** Open the Shifts screen for one restaurant and the month the work was done. */
  const showShifts = (workplaceId: string, m: string) => {
    setShiftsFilter({ ...shiftsFilter, workplaceId, period: 'month', month: m, tipsPending: undefined });
    setTab('shifts');
  };

  useEffect(() => {
    ensureCategories().catch(() => undefined);
  }, []);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [tab]);

  // The strip behind the iPhone status bar matches the top of the screen, also when the phone switches to dark.
  useEffect(() => {
    const root = document.documentElement;
    const dark = window.matchMedia('(prefers-color-scheme: dark)');
    root.dataset.top = tab === 'month' ? 'blue' : 'plain';
    const paint = () => {
      const color = getComputedStyle(root).getPropertyValue(tab === 'month' ? '--hero' : '--bg').trim();
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', color);
    };
    paint();
    dark.addEventListener('change', paint);
    return () => dark.removeEventListener('change', paint);
  }, [tab]);

  if (!ledger || !planner) return <div className="loading">Loading…</div>;

  const today = todayIso();
  const dueNow = planner.todos.filter((t) => !t.done && t.due && t.due <= today).length;

  const openTipsToAdd = () => {
    setShiftsFilter({ ...shiftsFilter, workplaceId: undefined, period: 'all', tipsPending: true });
    setTab('shifts');
  };

  const onHome = tab === 'month' || tab === 'report' || tab === 'settings';
  const tabs: { id: Tab; label: string; icon: IconName; current: boolean }[] = [
    { id: 'month', label: 'Home', icon: 'home', current: onHome },
    { id: 'shifts', label: 'Shifts', icon: 'clock', current: tab === 'shifts' },
    { id: 'calendar', label: 'Calendar', icon: 'cal', current: tab === 'calendar' },
    { id: 'lists', label: 'To-do', icon: 'todo', current: tab === 'lists' },
    { id: 'restaurants', label: 'Places', icon: 'pin', current: tab === 'restaurants' },
  ];

  return (
    <div className="app">
      <main>
        {tab === 'month' && (
          <MonthView
            ledger={ledger}
            onEdit={setEditing}
            month={month}
            setMonth={setMonth}
            onReport={() => setTab('report')}
            onSettings={() => setTab('settings')}
            onTipsToAdd={openTipsToAdd}
          />
        )}
        {tab === 'report' && <ReportView ledger={ledger} onEdit={setEditing} month={month} setMonth={setMonth} onBack={() => setTab('month')} />}
        {tab === 'calendar' && <CalendarView ledger={ledger} planner={planner} onEdit={setEditing} month={month} setMonth={setMonth} />}
        {tab === 'shifts' && <ShiftsView ledger={ledger} filter={shiftsFilter} setFilter={setShiftsFilter} onEdit={setEditing} />}
        {tab === 'lists' && <ListsView planner={planner} onEdit={setEditing} tab={listsTab} setTab={setListsTab} />}
        {tab === 'restaurants' && <RestaurantsView ledger={ledger} onEdit={setEditing} onShowShifts={showShifts} />}
        {tab === 'settings' && (
          <>
            <button className="round-btn back-btn" aria-label="Back to Home" onClick={() => setTab('month')}>
              <Icon name="left" size={26} />
            </button>
            <SettingsView ledger={ledger} onEdit={setEditing} />
          </>
        )}
      </main>

      <nav className="tabbar" aria-label="Main">
        {tabs.map((t) => (
          <button key={t.id} aria-current={t.current ? 'page' : undefined} onClick={() => setTab(t.id)}>
            <span className="tab-icon">
              <Icon name={t.icon} size={24} />
              {t.id === 'lists' && dueNow > 0 && <b className="tab-badge" aria-label={`${dueNow} due`}>{dueNow}</b>}
            </span>
            {t.label}
          </button>
        ))}
      </nav>

      {editing && <EditorSheet editing={editing} ledger={ledger} onClose={() => setEditing(undefined)} onEdit={setEditing} onShowShifts={showShifts} />}
    </div>
  );
}
