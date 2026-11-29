import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { money } from '../domain';
import { DexieRateStore, TrackerDb, loadLedger } from './db';
import { createBackup, ledgerToCsv, parseBackup, restoreBackup } from './backup';

const sample = () => {
  const d = new TrackerDb(`test-${Math.random()}`);
  return d;
};

describe('storage and backup', () => {
  it('round trips a backup into a fresh database', async () => {
    const a = sample();
    await a.workplaces.add({ id: 'w', name: 'Cafe', hourlyRate: money(10) });
    await a.shifts.add({
      id: 's', workplaceId: 'w', date: '2026-11-02', hours: 8,
      hourlyRate: money(10), cardTips: money(5), cashTips: money(3),
    });
    await a.expenses.add({ id: 'e', date: '2026-11-03', amount: money(12.5), category: 'Food, drinks' });
    await a.balances.add({ id: 'b', date: '2026-11-01', amount: money(500) });

    const text = JSON.stringify(await createBackup(a));
    const b = sample();
    await b.income.add({ id: 'old', date: '2020-01-01', amount: money(1) });
    await restoreBackup(parseBackup(text), b);

    const ledger = await loadLedger(b);
    expect(ledger.income).toEqual([]);
    expect(ledger).toEqual(await loadLedger(a));
  });

  it('rejects files that are not backups', () => {
    expect(() => parseBackup('{"hello":1}')).toThrow('not an Income Tracker backup');
  });

  it('exports CSV with escaped cells and signed expenses', async () => {
    const csv = ledgerToCsv({
      workplaces: [{ id: 'w', name: 'Cafe', hourlyRate: money(10) }],
      shifts: [{ id: 's', workplaceId: 'w', date: '2026-11-02', hours: 8, hourlyRate: money(10), cardTips: money(5), cashTips: money(0) }],
      income: [],
      expenses: [{ id: 'e', date: '2026-11-03', amount: money(12.5), category: 'Food, drinks' }],
      balances: [],
    });
    expect(csv.split('\n')).toEqual([
      'date,type,category,description,hours,amount,currency',
      '2026-11-02,shift pay,Cafe,,8,80,EUR',
      '2026-11-02,card tips,Cafe,,,5,EUR',
      '2026-11-03,expense,"Food, drinks",,,-12.5,EUR',
      '',
    ]);
  });

  it('finds the latest cached rates on or before a date', async () => {
    const store = new DexieRateStore(sample());
    for (const date of ['2026-11-01', '2026-11-05', '2026-11-09']) {
      await store.put({ date, publishedDate: date, base: 'EUR', rates: { EUR: 1 } });
    }
    expect((await store.latestOnOrBefore('2026-11-07'))?.date).toBe('2026-11-05');
    expect(await store.latestOnOrBefore('2026-10-01')).toBeUndefined();
  });
});
