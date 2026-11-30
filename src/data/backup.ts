import { toMajor, shiftPay, type Ledger, type Money } from '../domain';
import { db, loadLedger, type TrackerDb } from './db';

export const BACKUP_VERSION = 1;

export interface Backup {
  app: 'income-tracker';
  version: number;
  exportedAt: string;
  ledger: Ledger;
}

export async function createBackup(d: TrackerDb = db): Promise<Backup> {
  return {
    app: 'income-tracker',
    version: BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    ledger: await loadLedger(d),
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
      income: l.income ?? [],
      expenses: l.expenses ?? [],
      balances: l.balances ?? [],
    },
  };
}

/** Replace everything on this device with the backup's contents. */
export async function restoreBackup(backup: Backup, d: TrackerDb = db): Promise<void> {
  const { ledger } = backup;
  await d.transaction('rw', [d.workplaces, d.shifts, d.actualPay, d.income, d.expenses, d.balances], async () => {
    await Promise.all([
      d.workplaces.clear(),
      d.shifts.clear(),
      d.actualPay.clear(),
      d.income.clear(),
      d.expenses.clear(),
      d.balances.clear(),
    ]);
    await Promise.all([
      d.workplaces.bulkAdd(ledger.workplaces),
      d.shifts.bulkAdd(ledger.shifts),
      d.actualPay.bulkAdd(ledger.actualPay ?? []),
      d.income.bulkAdd(ledger.income),
      d.expenses.bulkAdd(ledger.expenses),
      d.balances.bulkAdd(ledger.balances),
    ]);
  });
}

const csvCell = (v: string | number) => {
  const s = String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/** One row per money movement, in its original currency, for spreadsheets. */
export function ledgerToCsv(ledger: Ledger): string {
  const names = new Map(ledger.workplaces.map((w) => [w.id, w.name]));
  const rows: (string | number)[][] = [['date', 'type', 'category', 'description', 'hours', 'amount', 'currency']];
  const push = (date: string, type: string, cat: string, desc: string, hours: number | '', m: Money) => {
    if (m.amountMinor !== 0 || type === 'shift pay') rows.push([date, type, cat, desc, hours, toMajor(m), m.currency]);
  };
  for (const s of ledger.shifts) {
    const place = names.get(s.workplaceId) ?? '';
    push(s.date, 'shift pay', place, s.note ?? '', s.hours, shiftPay(s));
    push(s.date, 'card tips', place, '', '', s.cardTips);
    push(s.date, 'cash tips', place, '', '', s.cashTips);
  }
  for (const a of ledger.actualPay ?? []) {
    push(a.date, 'actual pay', names.get(a.workplaceId) ?? '', `pay for ${a.month}${a.note ? ` (${a.note})` : ''}`, '', a.amount);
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
