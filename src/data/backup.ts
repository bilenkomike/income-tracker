import { expectedPayDate, toMajor, shiftPay, type Ledger, type Money, type Note, type Todo } from '../domain';
import { seedCategories } from './categories';
import { db, loadLedger, loadPlanner, type TrackerDb } from './db';

/**
 * 2: restaurants' pay day and the category list. 3: to-dos and notes. 4: avans.
 * Older backups still restore; they have no to-dos or notes, so the ones on the device are kept.
 */
export const BACKUP_VERSION = 4;

export interface Backup {
  app: 'income-tracker';
  version: number;
  exportedAt: string;
  ledger: Ledger;
  /** Missing in backups made before version 3. */
  todos?: Todo[];
  notes?: Note[];
}

export async function createBackup(d: TrackerDb = db): Promise<Backup> {
  return {
    app: 'income-tracker',
    version: BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    ledger: await loadLedger(d),
    ...(await loadPlanner(d)),
  };
}

export function parseBackup(text: string): Backup {
  const data = JSON.parse(text) as Partial<Backup>;
  if (data.app !== 'income-tracker' || typeof data.version !== 'number' || !data.ledger) {
    throw new Error('This file is not an Income Tracker backup');
  }
  if (data.version > BACKUP_VERSION) {
    throw new Error('This backup was made by a newer version of the app');
  }
  const l = data.ledger;
  return {
    ...(data as Backup),
    ledger: {
      workplaces: l.workplaces ?? [],
      shifts: l.shifts ?? [],
      actualPay: l.actualPay ?? [],
      advances: l.advances ?? [],
      income: l.income ?? [],
      expenses: l.expenses ?? [],
      balances: l.balances ?? [],
      // Older backups have no category list: rebuild it from the defaults and the names on the entries.
      categories: l.categories ?? seedCategories({ income: l.income ?? [], expenses: l.expenses ?? [] }),
    },
  };
}

/**
 * Replace everything on this device with the backup's contents.
 * To-dos and notes are replaced only when the backup has them (version 3 and later), so restoring an
 * older backup never wipes the to-dos and notes on the device.
 */
export async function restoreBackup(backup: Backup, d: TrackerDb = db): Promise<void> {
  const { ledger } = backup;
  const tables = [d.workplaces, d.shifts, d.actualPay, d.advances, d.income, d.expenses, d.balances, d.categories, d.settings, d.todos, d.notes];
  await d.transaction('rw', tables, async () => {
    if (backup.todos) {
      await d.todos.clear();
      await d.todos.bulkAdd(backup.todos);
    }
    if (backup.notes) {
      await d.notes.clear();
      await d.notes.bulkAdd(backup.notes);
    }
    await Promise.all([
      d.workplaces.clear(),
      d.shifts.clear(),
      d.actualPay.clear(),
      d.advances.clear(),
      d.income.clear(),
      d.expenses.clear(),
      d.balances.clear(),
      d.categories.clear(),
    ]);
    await Promise.all([
      d.workplaces.bulkAdd(ledger.workplaces),
      d.shifts.bulkAdd(ledger.shifts),
      d.actualPay.bulkAdd(ledger.actualPay ?? []),
      d.advances.bulkAdd(ledger.advances ?? []),
      d.income.bulkAdd(ledger.income),
      d.expenses.bulkAdd(ledger.expenses),
      d.balances.bulkAdd(ledger.balances),
      d.categories.bulkAdd(ledger.categories ?? seedCategories(ledger)),
      d.settings.put({ key: 'categoriesSeeded', value: true }),
    ]);
  });
}

const csvCell = (v: string | number) => {
  const s = String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/** One row per money movement, in its original currency, for spreadsheets. */
export function ledgerToCsv(ledger: Ledger): string {
  const places = new Map(ledger.workplaces.map((w) => [w.id, w]));
  const names = new Map(ledger.workplaces.map((w) => [w.id, w.name]));
  const rows: (string | number)[][] = [['date', 'type', 'category', 'description', 'hours', 'amount', 'currency', 'counts_on']];
  const push = (date: string, type: string, cat: string, desc: string, hours: number | '', m: Money, countsOn = date) => {
    if (m.amountMinor !== 0 || type === 'shift pay') rows.push([date, type, cat, desc, hours, toMajor(m), m.currency, countsOn]);
  };
  for (const s of ledger.shifts) {
    const place = names.get(s.workplaceId) ?? '';
    // Restaurants that pay next month: the estimate counts on the expected pay day.
    push(s.date, 'shift pay', place, s.note ?? '', s.hours, shiftPay(s), expectedPayDate(places.get(s.workplaceId), s.date.slice(0, 7)));
    push(s.date, 'card tips', place, '', '', s.cardTips);
    push(s.date, 'cash tips', place, '', '', s.cashTips);
  }
  for (const a of ledger.actualPay ?? []) {
    push(a.date, 'actual pay', names.get(a.workplaceId) ?? '', `pay for ${a.month}${a.note ? ` (${a.note})` : ''}`, '', a.amount);
  }
  for (const a of ledger.advances ?? []) {
    const about = `part of the pay for ${a.month}${a.alreadyCounted ? ', not added to income' : ''}${a.note ? ` (${a.note})` : ''}`;
    push(a.date, 'avans', names.get(a.workplaceId) ?? '', about, '', a.amount);
  }
  for (const i of ledger.income) push(i.date, 'income', i.category ?? '', i.description ?? '', '', i.amount);
  for (const e of ledger.expenses) {
    push(e.date, 'expense', e.category, e.description ?? '', '', { ...e.amount, amountMinor: -e.amount.amountMinor });
  }
  for (const b of ledger.balances) push(b.date, 'balance', '', b.note ?? '', '', b.amount);
  const [header, ...body] = rows;
  body.sort((a, b) => String(a[0]).localeCompare(String(b[0])));
  return [header, ...body].map((r) => r.map(csvCell).join(',')).join('\n') + '\n';
}

export function downloadFile(name: string, content: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
