import Dexie, { type EntityTable } from 'dexie';
import type {
  ActualPay,
  Advance,
  BalanceSnapshot,
  Category,
  Expense,
  IncomeEntry,
  IsoDate,
  Ledger,
  Note,
  Planner,
  RateStore,
  RateTable,
  Shift,
  Todo,
  Workplace,
} from '../domain';

export interface Setting {
  key: string;
  value: unknown;
}

export class TrackerDb extends Dexie {
  workplaces!: EntityTable<Workplace, 'id'>;
  shifts!: EntityTable<Shift, 'id'>;
  actualPay!: EntityTable<ActualPay, 'id'>;
  advances!: EntityTable<Advance, 'id'>;
  income!: EntityTable<IncomeEntry, 'id'>;
  expenses!: EntityTable<Expense, 'id'>;
  balances!: EntityTable<BalanceSnapshot, 'id'>;
  categories!: EntityTable<Category, 'id'>;
  rates!: EntityTable<RateTable, 'date'>;
  settings!: EntityTable<Setting, 'key'>;
  todos!: EntityTable<Todo, 'id'>;
  notes!: EntityTable<Note, 'id'>;

  constructor(name = 'income-tracker') {
    super(name);
    this.version(1).stores({
      workplaces: 'id, name',
      shifts: 'id, date, workplaceId',
      income: 'id, date',
      expenses: 'id, date, category',
      balances: 'id, date',
      rates: 'date',
      settings: 'key',
    });
    // v2: real monthly pay per restaurant from the payslip.
    this.version(2).stores({ actualPay: 'id, month, workplaceId' });
    // v3: income and expense categories you can add, rename and delete. Filled on first start (see ensureCategories).
    this.version(3).stores({ categories: 'id, kind' });
    // v4: to-do list and notes. New tables only, nothing existing changes.
    this.version(4).stores({ todos: 'id, due', notes: 'id, date, updatedAt' });
    // v5: avans (part of the hourly pay paid early). New table only, nothing existing changes.
    this.version(5).stores({ advances: 'id, date, month, workplaceId' });
  }
}

export const db = new TrackerDb();

export async function loadLedger(d: TrackerDb = db): Promise<Ledger> {
  const [workplaces, shifts, actualPay, advances, income, expenses, balances, categories] = await Promise.all([
    d.workplaces.toArray(),
    d.shifts.toArray(),
    d.actualPay.toArray(),
    d.advances.toArray(),
    d.income.toArray(),
    d.expenses.toArray(),
    d.balances.toArray(),
    d.categories.toArray(),
  ]);
  return { workplaces, shifts, actualPay, advances, income, expenses, balances, categories };
}

export async function loadPlanner(d: TrackerDb = db): Promise<Planner> {
  const [todos, notes] = await Promise.all([d.todos.toArray(), d.notes.toArray()]);
  return { todos, notes };
}

/** Exchange rates cached in IndexedDB so past months work offline. */
export class DexieRateStore implements RateStore {
  private readonly d: TrackerDb;

  constructor(d: TrackerDb = db) {
    this.d = d;
  }

  get(date: IsoDate) {
    return this.d.rates.get(date);
  }

  async put(table: RateTable) {
    await this.d.rates.put(table);
  }

  latestOnOrBefore(date: IsoDate) {
    return this.d.rates.where('date').belowOrEqual(date).last();
  }
}

/** Ask the browser not to evict our data under storage pressure. */
export async function requestPersistentStorage(): Promise<boolean> {
  try {
    if (!navigator.storage?.persist) return false;
    if (await navigator.storage.persisted()) return true;
    return await navigator.storage.persist();
  } catch {
    return false;
  }
}

export const newId = () => crypto.randomUUID();
