import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { describe, expect, it } from 'vitest';
import { money } from '../domain';
import { DexieRateStore, TrackerDb, loadLedger, loadPlanner } from './db';
import { createBackup, ledgerToCsv, parseBackup, restoreBackup } from './backup';
import { deleteCategory, ensureCategories, renameCategory } from './categories';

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
      workplaces: [{ id: 'w', name: 'Cafe', hourlyRate: money(10), payDay: 10 }],
      shifts: [{ id: 's', workplaceId: 'w', date: '2026-11-02', hours: 8, hourlyRate: money(10), cardTips: money(5), cashTips: money(0) }],
      income: [],
      expenses: [{ id: 'e', date: '2026-11-03', amount: money(12.5), category: 'Food, drinks' }],
      balances: [],
    });
    expect(csv.split('\n')).toEqual([
      'date,type,category,description,hours,amount,currency,counts_on',
      '2026-11-02,shift pay,Cafe,,8,80,EUR,2026-12-10',
      '2026-11-02,card tips,Cafe,,,5,EUR,2026-11-02',
      '2026-11-03,expense,"Food, drinks",,,-12.5,EUR,2026-11-03',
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

  it('restores a version 1 backup and rebuilds its categories from the entries', async () => {
    const v1 = JSON.stringify({
      app: 'income-tracker', version: 1, exportedAt: '2026-11-01T00:00:00Z',
      ledger: { workplaces: [], shifts: [], income: [], balances: [], expenses: [{ id: 'e', date: '2026-11-03', amount: money(5), category: 'Cats' }] },
    });
    const d = sample();
    await restoreBackup(parseBackup(v1), d);
    const names = (await d.categories.toArray()).filter((c) => c.kind === 'expense').map((c) => c.name);
    expect(names).toContain('Cats');
    expect(names).toContain('Groceries');
  });
});

describe('categories', () => {
  it('seeds once from defaults and used names, then renames and deletes across entries', async () => {
    const d = sample();
    await d.expenses.bulkAdd([
      { id: 'e1', date: '2026-11-03', amount: money(5), category: 'Coffee' },
      { id: 'e2', date: '2026-11-04', amount: money(6), category: 'Coffee' },
    ]);
    await d.income.add({ id: 'i1', date: '2026-11-04', amount: money(6) });
    await ensureCategories(d);
    await ensureCategories(d);
    const all = await d.categories.toArray();
    expect(all.filter((c) => c.name === 'Coffee')).toHaveLength(1);
    expect(all.some((c) => c.kind === 'income' && c.name === 'Salary')).toBe(true);

    const coffee = all.find((c) => c.name === 'Coffee')!;
    await renameCategory(coffee, 'Cafés', d);
    expect((await d.expenses.toArray()).map((e) => e.category)).toEqual(['Cafés', 'Cafés']);

    // Renaming onto an existing name merges.
    await renameCategory({ ...coffee, name: 'Cafés' }, 'Eating out', d);
    expect((await d.categories.where('kind').equals('expense').toArray()).filter((c) => c.name === 'Eating out')).toHaveLength(1);
    expect((await d.expenses.get('e1'))!.category).toBe('Eating out');

    const eating = (await d.categories.toArray()).find((c) => c.name === 'Eating out')!;
    await deleteCategory(eating, 'Other', d);
    expect((await d.expenses.get('e2'))!.category).toBe('Other');

    // Income without a category counts as "Other"; renaming Other updates it.
    const otherIncome = (await d.categories.toArray()).find((c) => c.kind === 'income' && c.name === 'Other')!;
    await renameCategory(otherIncome, 'Misc', d);
    expect((await d.income.get('i1'))!.category).toBe('Misc');
  });
});

describe('upgrade from the version already on the phone', () => {
  it('keeps every existing entry when the database moves from v2 to v3', async () => {
    const name = `upgrade-${Math.random()}`;
    // The schema as shipped before this change (v1 + v2).
    const old = new Dexie(name);
    old.version(1).stores({
      workplaces: 'id, name', shifts: 'id, date, workplaceId', income: 'id, date',
      expenses: 'id, date, category', balances: 'id, date', rates: 'date', settings: 'key',
    });
    old.version(2).stores({ actualPay: 'id, month, workplaceId' });
    await old.open();
    await old.table('workplaces').add({ id: 'w', name: 'Cafe', hourlyRate: money(10) });
    await old.table('shifts').add({ id: 's', workplaceId: 'w', date: '2026-11-02', hours: 8, hourlyRate: money(10), cardTips: money(5), cashTips: money(3) });
    await old.table('actualPay').add({ id: 'p', workplaceId: 'w', month: '2026-10', amount: money(90), date: '2026-11-05' });
    await old.table('income').add({ id: 'i', date: '2026-11-04', amount: money(50) });
    await old.table('expenses').add({ id: 'e', date: '2026-11-03', amount: money(12.5), category: 'Coffee' });
    await old.table('balances').add({ id: 'b', date: '2026-10-31', amount: money(500) });
    await old.table('settings').add({ key: 'runningShift', value: { workplaceId: 'w', startedAt: '2026-12-02T18:00:00Z' } });
    old.close();

    const upgraded = new TrackerDb(name);
    await ensureCategories(upgraded);
    const l = await loadLedger(upgraded);
    expect(l.workplaces).toHaveLength(1);
    expect(l.shifts[0].cardTips).toEqual(money(5));
    expect(l.actualPay).toHaveLength(1);
    expect(l.income).toHaveLength(1);
    expect(l.expenses[0].category).toBe('Coffee');
    expect(l.balances).toHaveLength(1);
    expect((await upgraded.settings.get('runningShift'))?.value).toBeTruthy();
    expect(l.categories!.some((c) => c.kind === 'expense' && c.name === 'Coffee')).toBe(true);
  });
});

describe('to-dos and notes', () => {
  const t = { id: 't', title: 'Call the bank', due: '2026-12-10', done: false, createdAt: '2026-12-01T10:00:00Z' };
  const n = { id: 'n', text: 'Ask for Saturday off', date: '2026-12-03', createdAt: '2026-12-01T10:00:00Z', updatedAt: '2026-12-01T10:00:00Z' };

  it('are in the backup and come back on restore', async () => {
    const a = sample();
    await a.todos.add(t);
    await a.notes.add(n);
    const text = JSON.stringify(await createBackup(a));
    const b = sample();
    await b.todos.add({ ...t, id: 'other' });
    await restoreBackup(parseBackup(text), b);
    expect(await loadPlanner(b)).toEqual({ todos: [t], notes: [n] });
  });

  it('restoring an older backup without them keeps the ones on the device', async () => {
    const v2 = JSON.stringify({
      app: 'income-tracker', version: 2, exportedAt: '2026-12-01T00:00:00Z',
      ledger: { workplaces: [], shifts: [], income: [{ id: 'i', date: '2026-11-04', amount: money(50) }], expenses: [], balances: [], categories: [] },
    });
    const d = sample();
    await d.todos.add(t);
    await d.notes.add(n);
    await restoreBackup(parseBackup(v2), d);
    expect(await loadPlanner(d)).toEqual({ todos: [t], notes: [n] });
    expect((await loadLedger(d)).income).toHaveLength(1);
  });

  it('upgrading the database from v3 to v4 keeps every existing entry', async () => {
    const name = `upgrade-v4-${Math.random()}`;
    const old = new Dexie(name);
    old.version(1).stores({
      workplaces: 'id, name', shifts: 'id, date, workplaceId', income: 'id, date',
      expenses: 'id, date, category', balances: 'id, date', rates: 'date', settings: 'key',
    });
    old.version(2).stores({ actualPay: 'id, month, workplaceId' });
    old.version(3).stores({ categories: 'id, kind' });
    await old.open();
    await old.table('workplaces').add({ id: 'w', name: 'Cafe', hourlyRate: money(10), payDay: 10 });
    await old.table('shifts').add({ id: 's', workplaceId: 'w', date: '2026-11-02', hours: 8, hourlyRate: money(10), cardTips: money(5), cashTips: money(3) });
    await old.table('actualPay').add({ id: 'p', workplaceId: 'w', month: '2026-10', amount: money(90), date: '2026-11-05' });
    await old.table('income').add({ id: 'i', date: '2026-11-04', amount: money(50) });
    await old.table('expenses').add({ id: 'e', date: '2026-11-03', amount: money(12.5), category: 'Coffee' });
    await old.table('balances').add({ id: 'b', date: '2026-10-31', amount: money(500) });
    await old.table('categories').add({ id: 'c', kind: 'expense', name: 'Coffee' });
    await old.table('settings').add({ key: 'categoriesSeeded', value: true });
    await old.table('rates').add({ date: '2026-11-02', publishedDate: '2026-11-02', base: 'EUR', rates: { EUR: 1 } });
    const before = {
      workplaces: await old.table('workplaces').toArray(), shifts: await old.table('shifts').toArray(),
      actualPay: await old.table('actualPay').toArray(), income: await old.table('income').toArray(),
      expenses: await old.table('expenses').toArray(), balances: await old.table('balances').toArray(),
      categories: await old.table('categories').toArray(),
    };
    old.close();

    const upgraded = new TrackerDb(name);
    expect(await loadLedger(upgraded)).toEqual({ ...before, advances: [] });
    expect(await upgraded.rates.count()).toBe(1);
    expect((await upgraded.settings.get('categoriesSeeded'))?.value).toBe(true);
    expect(await loadPlanner(upgraded)).toEqual({ todos: [], notes: [] });
    await upgraded.todos.add(t);
    expect(await upgraded.todos.where('due').equals('2026-12-10').count()).toBe(1);
  });
});

describe('avans', () => {
  const v = { id: 'v', workplaceId: 'w', month: '2026-12', amount: money(200), date: '2026-12-20', alreadyCounted: true };

  it('is in the backup, comes back on restore and is in the CSV', async () => {
    const a = sample();
    await a.workplaces.add({ id: 'w', name: 'Cafe', hourlyRate: money(10) });
    await a.advances.add(v);
    const b = sample();
    await restoreBackup(parseBackup(JSON.stringify(await createBackup(a))), b);
    const l = await loadLedger(b);
    expect(l.advances).toEqual([v]);
    expect(ledgerToCsv(l)).toContain('2026-12-20,avans,Cafe,"part of the pay for 2026-12, not added to income",,200,EUR,2026-12-20');
  });

  it('upgrading the database from v4 to v5 keeps every existing entry', async () => {
    const name = `upgrade-v5-${Math.random()}`;
    const old = new Dexie(name);
    old.version(1).stores({
      workplaces: 'id, name', shifts: 'id, date, workplaceId', income: 'id, date',
      expenses: 'id, date, category', balances: 'id, date', rates: 'date', settings: 'key',
    });
    old.version(2).stores({ actualPay: 'id, month, workplaceId' });
    old.version(3).stores({ categories: 'id, kind' });
    old.version(4).stores({ todos: 'id, due', notes: 'id, date, updatedAt' });
    await old.open();
    const rows = {
      workplaces: { id: 'w', name: 'Cafe', hourlyRate: money(10), payDay: 10 },
      shifts: { id: 's', workplaceId: 'w', date: '2026-11-02', hours: 8, hourlyRate: money(10), cardTips: money(5), cashTips: money(3) },
      actualPay: { id: 'p', workplaceId: 'w', month: '2026-10', amount: money(90), date: '2026-11-05' },
      income: { id: 'i', date: '2026-11-04', amount: money(50) },
      expenses: { id: 'e', date: '2026-11-03', amount: money(12.5), category: 'Coffee' },
      balances: { id: 'b', date: '2026-10-31', amount: money(500) },
      categories: { id: 'c', kind: 'expense', name: 'Coffee' },
      todos: { id: 't', title: 'Call', done: false, createdAt: '2026-12-01T10:00:00Z' },
      notes: { id: 'n', text: 'Hi', createdAt: '2026-12-01T10:00:00Z', updatedAt: '2026-12-01T10:00:00Z' },
      settings: { key: 'categoriesSeeded', value: true },
      rates: { date: '2026-11-02', publishedDate: '2026-11-02', base: 'EUR', rates: { EUR: 1 } },
    };
    for (const [table, row] of Object.entries(rows)) await old.table(table).add(row);
    old.close();

    const upgraded = new TrackerDb(name);
    for (const [table, row] of Object.entries(rows)) expect(await upgraded.table(table).toArray()).toEqual([row]);
    expect((await loadLedger(upgraded)).advances).toEqual([]);
  });
});
