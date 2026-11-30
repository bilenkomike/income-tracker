import type { IsoDate, RateTable } from './types';

/** Anything that can give us the EUR-based rates for a given day. */
export interface RateProvider {
  getRates(date: IsoDate): Promise<RateTable>;
}

/** Where fetched rate tables are kept (in memory for tests, IndexedDB in the app). */
export interface RateStore {
  get(date: IsoDate): Promise<RateTable | undefined>;
  put(table: RateTable): Promise<void>;
  /** Most recent stored table on or before `date`, used when offline. */
  latestOnOrBefore(date: IsoDate): Promise<RateTable | undefined>;
}

export const FRANKFURTER_URL = 'https://api.frankfurter.dev/v1';

type FetchFn = (url: string) => Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>;

interface FrankfurterResponse {
  base: string;
  date: string;
  rates: Record<string, number>;
}

/**
 * Free European Central Bank reference rates via frankfurter.dev (no API key).
 * Dates with no publication (weekends, holidays) return the previous business day.
 */
export class FrankfurterProvider implements RateProvider {
  private readonly fetchFn: FetchFn;
  private readonly baseUrl: string;
  private readonly today: () => IsoDate;

  constructor(
    fetchFn: FetchFn = (url) => fetch(url),
    baseUrl = FRANKFURTER_URL,
    today: () => IsoDate = todayIso,
  ) {
    this.fetchFn = fetchFn;
    this.baseUrl = baseUrl;
    this.today = today;
  }

  async getRates(date: IsoDate): Promise<RateTable> {
    const path = date >= this.today() ? 'latest' : date;
    const res = await this.fetchFn(`${this.baseUrl}/${path}?base=EUR`);
    if (!res.ok) throw new Error(`Exchange rate request failed (${res.status})`);
    const body = (await res.json()) as FrankfurterResponse;
    return { date, publishedDate: body.date, base: 'EUR', rates: { ...body.rates, EUR: 1 } };
  }
}

export const NBU_URL = 'https://bank.gov.ua/NBUStatService/v1/statdirectory/exchange';

interface NbuRate {
  cc: string;
  /** UAH for one unit of `cc`. */
  rate: number;
  exchangedate: string;
}

/**
 * Adds the Ukrainian hryvnia, which the ECB does not publish, using the official
 * National Bank of Ukraine rate (free, no key). UAH per EUR goes straight into the EUR-based table,
 * so UAH converts to every other currency through EUR.
 * If the NBU call fails the ECB rates are still returned, marked incomplete so they are fetched again later.
 */
export class WithUahProvider implements RateProvider {
  private readonly base: RateProvider;
  private readonly fetchFn: FetchFn;
  private readonly today: () => IsoDate;

  constructor(base: RateProvider, fetchFn: FetchFn = (url) => fetch(url), today: () => IsoDate = todayIso) {
    this.base = base;
    this.fetchFn = fetchFn;
    this.today = today;
  }

  async getRates(date: IsoDate): Promise<RateTable> {
    const [table, uah] = await Promise.all([this.base.getRates(date), this.uahPerEur(date).catch(() => undefined)]);
    if (uah === undefined) return { ...table, incomplete: true };
    return { ...table, rates: { ...table.rates, UAH: uah } };
  }

  private async uahPerEur(date: IsoDate): Promise<number> {
    const day = (date > this.today() ? this.today() : date).replace(/-/g, '');
    const res = await this.fetchFn(`${NBU_URL}?valcode=EUR&date=${day}&json`);
    if (!res.ok) throw new Error(`NBU rate request failed (${res.status})`);
    const body = (await res.json()) as NbuRate[];
    const rate = body.find((r) => r.cc === 'EUR')?.rate;
    if (!(typeof rate === 'number' && rate > 0)) throw new Error('NBU returned no EUR rate');
    return rate;
  }
}

/**
 * Looks in the store first, fetches and saves on a miss, and falls back to the
 * newest stored rates when the network is unavailable.
 * Rates for today are re-fetched (ECB publishes around 16:00 CET), older days are final.
 */
export class CachedRateProvider implements RateProvider {
  private readonly store: RateStore;
  private readonly remote: RateProvider;
  private readonly today: () => IsoDate;

  constructor(store: RateStore, remote: RateProvider, today: () => IsoDate = todayIso) {
    this.store = store;
    this.remote = remote;
    this.today = today;
  }

  async getRates(date: IsoDate): Promise<RateTable> {
    const isFinal = date < this.today();
    const cached = await this.store.get(date);
    if (cached && isFinal && !cached.incomplete) return cached;
    try {
      const fresh = await this.remote.getRates(date);
      await this.store.put(fresh);
      return fresh;
    } catch (err) {
      const fallback = cached ?? (await this.store.latestOnOrBefore(date));
      if (fallback) return { ...fallback, date };
      throw err;
    }
  }
}

export class MemoryRateStore implements RateStore {
  private readonly tables = new Map<IsoDate, RateTable>();

  async get(date: IsoDate) {
    return this.tables.get(date);
  }

  async put(table: RateTable) {
    this.tables.set(table.date, table);
  }

  async latestOnOrBefore(date: IsoDate) {
    let best: RateTable | undefined;
    for (const t of this.tables.values()) {
      if (t.date <= date && (!best || t.date > best.date)) best = t;
    }
    return best;
  }
}

export function todayIso(now: Date = new Date()): IsoDate {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}
