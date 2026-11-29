import Dexie, { type EntityTable } from 'dexie';
import type {
  BalanceSnapshot,
  Expense,
  IncomeEntry,
  IsoDate,
  Ledger,
  RateStore,
  RateTable,
  Shift,
  Workplace,
} from '../domain';

export interface Setting {
  key: string;
  value: unknown;
}

export class TrackerDb extends Dexie {
  workplaces!: EntityTable<Workplace, 'id'>;
  shifts!: EntityTable<Shift, 'id'>;
  income!: EntityTable<IncomeEntry, 'id'>;
  expenses!: EntityTable<Expense, 'id'>;
  balances!: EntityTable<BalanceSnapshot, 'id'>;
  rates!: EntityTable<RateTable, 'date'>;
  settings!: EntityTable<Setting, 'key'>;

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
  }
}

export const db = new TrackerDb();

export async function loadLedger(d: TrackerDb = db): Promise<Ledger> {
  const [workplaces, shifts, income, expenses, balances] = await Promise.all([
    d.workplaces.toArray(),
    d.shifts.toArray(),
    d.income.toArray(),
    d.expenses.toArray(),
    d.balances.toArray(),
  ]);
  return { workplaces, shifts, income, expenses, balances };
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
