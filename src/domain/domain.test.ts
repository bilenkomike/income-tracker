import { describe, expect, it, vi } from 'vitest';
import {
  CachedRateProvider,
  currentBalance,
  currentBalanceWithRates,
  FrankfurterProvider,
  MemoryRateStore,
  MissingRateError,
  convert,
  formatMoney,
  money,
  monthlySummary,
  monthlySummaryWithRates,
  shiftPay,
  WithUahProvider,
  type Ledger,
  type RateTable,
  type Shift,
} from './index';

const table = (date: string, rates: Record<string, number>): RateTable => ({
  date,
  publishedDate: date,
  base: 'EUR',
  rates: { EUR: 1, ...rates },
});

const shift = (over: Partial<Shift>): Shift => ({
  id: crypto.randomUUID(),
  workplaceId: 'a',
  date: '2026-11-02',
  hours: 8,
  hourlyRate: money(10),
  cardTips: money(0),
  cashTips: money(0),
  ...over,
});

describe('money', () => {
  it('stores minor units and respects currency decimals', () => {
    expect(money(12.5)).toEqual({ amountMinor: 1250, currency: 'EUR' });
    expect(money(0.1 + 0.2).amountMinor).toBe(30);
    expect(money(500, 'JPY').amountMinor).toBe(500);
  });

  it('formats', () => {
    expect(formatMoney(money(1234.5), 'en-US')).toBe('€1,234.50');
  });
});

describe('convert', () => {
  const t = table('2026-11-02', { USD: 1.1, GBP: 0.85, JPY: 160 });

  it('converts to and from EUR', () => {
    expect(convert(money(11, 'USD'), 'EUR', t)).toEqual(money(10));
    expect(convert(money(10), 'USD', t)).toEqual(money(11, 'USD'));
  });

  it('cross converts through EUR', () => {
    expect(convert(money(11, 'USD'), 'GBP', t)).toEqual(money(8.5, 'GBP'));
    expect(convert(money(10), 'JPY', t)).toEqual(money(1600, 'JPY'));
  });

  it('throws on unknown currency', () => {
    expect(() => convert(money(1, 'XYZ'), 'EUR', t)).toThrow(MissingRateError);
  });
});

describe('shiftPay', () => {
  it('multiplies hours by the rate and rounds to the cent', () => {
    expect(shiftPay(shift({ hours: 7.5, hourlyRate: money(9.99) }))).toEqual(money(74.93));
  });
});

describe('monthlySummary', () => {
  const ledger: Ledger = {
    workplaces: [
      { id: 'a', name: 'Restaurant A', hourlyRate: money(10), payDay: 0 },
      { id: 'b', name: 'Restaurant B', hourlyRate: money(12), payDay: 0 },
    ],
    shifts: [
      shift({ workplaceId: 'a', hours: 8, cardTips: money(20), cashTips: money(15) }),
      shift({ workplaceId: 'a', date: '2026-11-03', hours: 6, cashTips: money(10) }),
      shift({ workplaceId: 'b', date: '2026-11-04', hours: 5, hourlyRate: money(12), cardTips: money(11, 'USD') }),
      shift({ workplaceId: 'b', date: '2026-10-31', hours: 10 }), // other month
    ],
    income: [{ id: 'i1', date: '2026-11-10', amount: money(110, 'USD'), description: 'Freelance' }],
    expenses: [
      { id: 'e1', date: '2026-11-05', amount: money(400), category: 'Rent' },
      { id: 'e2', date: '2026-11-06', amount: money(25.5), category: 'Food' },
      { id: 'e3', date: '2026-11-07', amount: money(17, 'GBP'), category: 'Food' },
    ],
    balances: [],
  };

  const rates: Record<string, RateTable> = {
    '2026-11-04': table('2026-11-04', { USD: 1.1 }),
    '2026-11-07': table('2026-11-07', { GBP: 0.85 }),
    '2026-11-10': table('2026-11-10', { USD: 1.0 }),
  };
  const lookup = (d: string) => rates[d];

  const s = monthlySummary(ledger, '2026-11', lookup);

  it('totals shift pay, card tips and cash tips separately', () => {
    expect(s.hours).toBe(19);
    expect(s.shiftPay).toEqual(money(80 + 60 + 60));
    expect(s.cardTips).toEqual(money(20 + 10));
    expect(s.cashTips).toEqual(money(25));
  });

  it('converts each entry at its own date rate', () => {
    expect(s.otherIncome).toEqual(money(110)); // USD 1.0 on the 10th
    expect(s.expensesByCategory.Food).toEqual(money(25.5 + 20));
  });

  it('computes income, expenses and net', () => {
    expect(s.totalIncome).toEqual(money(200 + 30 + 25 + 110));
    expect(s.expenses).toEqual(money(445.5));
    expect(s.net).toEqual(money(365 - 445.5));
  });

  it('breaks totals down per workplace', () => {
    const a = s.byWorkplace.find((w) => w.workplaceId === 'a')!;
    expect(a).toMatchObject({ name: 'Restaurant A', shifts: 2, hours: 14 });
    expect(a.total).toEqual(money(140 + 20 + 25));
    const b = s.byWorkplace.find((w) => w.workplaceId === 'b')!;
    expect(b.total).toEqual(money(70));
  });

  it('can report in another currency', () => {
    const allUsd = (d: string) => table(d, { USD: 2 });
    const eurOnly: Ledger = { ...ledger, income: [], expenses: [], shifts: ledger.shifts.slice(0, 1) };
    expect(monthlySummary(eurOnly, '2026-11', allUsd, 'USD').totalIncome).toEqual(money(230, 'USD'));
  });

  it('loads only the rates it needs', async () => {
    const getRates = vi.fn(async (d: string) => rates[d]);
    const r = await monthlySummaryWithRates(ledger, '2026-11', { getRates });
    expect(r.net).toEqual(s.net);
    expect(getRates.mock.calls.map((c) => c[0]).sort()).toEqual(Object.keys(rates).sort());
  });
});

describe('rates', () => {
  const ok = (body: unknown) => ({ ok: true, status: 200, json: async () => body });

  it('fetches a historical day from Frankfurter', async () => {
    const fetchFn = vi.fn(async () => ok({ base: 'EUR', date: '2026-11-06', rates: { USD: 1.1 } }));
    const p = new FrankfurterProvider(fetchFn, 'https://x', () => '2026-11-29');
    const t = await p.getRates('2026-11-08');
    expect(fetchFn).toHaveBeenCalledWith('https://x/2026-11-08?base=EUR');
    expect(t).toEqual({ date: '2026-11-08', publishedDate: '2026-11-06', base: 'EUR', rates: { USD: 1.1, EUR: 1 } });
  });

  it('uses latest for today', async () => {
    const fetchFn = vi.fn(async () => ok({ base: 'EUR', date: '2026-11-27', rates: {} }));
    await new FrankfurterProvider(fetchFn, 'https://x', () => '2026-11-29').getRates('2026-11-29');
    expect(fetchFn).toHaveBeenCalledWith('https://x/latest?base=EUR');
  });

  it('caches past days and falls back to stored rates offline', async () => {
    const store = new MemoryRateStore();
    const remote = { getRates: vi.fn(async (d: string) => table(d, { USD: 1.1 })) };
    const p = new CachedRateProvider(store, remote, () => '2026-11-29');

    await p.getRates('2026-11-02');
    await p.getRates('2026-11-02');
    expect(remote.getRates).toHaveBeenCalledTimes(1);

    remote.getRates.mockRejectedValue(new Error('offline'));
    const t = await p.getRates('2026-11-20');
    expect(t).toMatchObject({ date: '2026-11-20', publishedDate: '2026-11-02', rates: { USD: 1.1 } });

    await expect(new CachedRateProvider(new MemoryRateStore(), remote).getRates('2026-11-20')).rejects.toThrow('offline');
  });
});

describe('currentBalance', () => {
  const ledger: Ledger = {
    workplaces: [{ id: 'a', name: 'A', hourlyRate: money(10), payDay: 0 }],
    shifts: [
      shift({ date: '2026-11-01', hours: 5 }), // before snapshot, ignored
      shift({ date: '2026-11-10', hours: 8, cardTips: money(20), cashTips: money(11, 'USD') }),
    ],
    income: [{ id: 'i', date: '2026-11-05', amount: money(100) }], // same day as snapshot, ignored
    expenses: [
      { id: 'e', date: '2026-11-12', amount: money(50), category: 'Food' },
      { id: 'f', date: '2026-12-01', amount: money(999), category: 'Rent' }, // after asOf
    ],
    balances: [
      { id: 'b0', date: '2026-10-01', amount: money(1) },
      { id: 'b1', date: '2026-11-05', amount: money(1000) },
    ],
  };
  const rates = (d: string) => table(d, { USD: 1.1 });

  it('starts from the latest snapshot and applies later entries', () => {
    const b = currentBalance(ledger, '2026-11-29', rates);
    expect(b.from?.id).toBe('b1');
    // Tips only: the hourly pay (8 h x 10) is an estimate until the real amount came.
    expect(b.incomeSince).toEqual(money(20 + 10));
    expect(b.tipsSince).toEqual(money(30));
    expect(b.payReceivedSince).toEqual(money(0));
    expect(b.expensesSince).toEqual(money(50));
    expect(b.balance).toEqual(money(1000 + 30 - 50));
  });

  it('works with no snapshot and with a foreign currency snapshot', async () => {
    expect(currentBalance({ ...ledger, balances: [] }, '2026-11-04', rates).balance).toEqual(money(0));
    expect(currentBalance({ ...ledger, balances: [] }, '2026-11-05', rates).balance).toEqual(money(100));
    const usd = { ...ledger, balances: [{ id: 'u', date: '2026-11-20', amount: money(110, 'USD') }] };
    const b = await currentBalanceWithRates(usd, '2026-11-29', { getRates: async (d) => rates(d) });
    expect(b.balance).toEqual(money(100));
  });
});

describe('actual pay from the payslip', () => {
  const t = table('2026-12-05', { USD: 1.25 });
  const ledger: Ledger = {
    workplaces: [
      { id: 'a', name: 'Restaurant A', hourlyRate: money(10), payDay: 0 },
      { id: 'b', name: 'Restaurant B', hourlyRate: money(12), payDay: 0 },
    ],
    shifts: [
      shift({ workplaceId: 'a', hours: 8, cardTips: money(20) }),
      shift({ workplaceId: 'a', hours: 4, date: '2026-11-03' }),
      shift({ workplaceId: 'b', hours: 5, hourlyRate: money(12) }),
    ],
    actualPay: [
      { id: 'p1', workplaceId: 'a', month: '2026-11', amount: money(112.5), date: '2026-12-05' },
      { id: 'p2', workplaceId: 'a', month: '2026-10', amount: money(999), date: '2026-11-05' },
    ],
    income: [],
    expenses: [],
    balances: [],
  };

  it('replaces the estimate for that restaurant and shows the difference', () => {
    const s = monthlySummary(ledger, '2026-11', () => t);
    const a = s.byWorkplace.find((w) => w.workplaceId === 'a')!;
    const b = s.byWorkplace.find((w) => w.workplaceId === 'b')!;
    expect(a.estimatedPay).toEqual(money(120));
    expect(a.actualPay).toEqual(money(112.5));
    expect(a.difference).toEqual(money(-7.5));
    expect(a.pay).toEqual(money(112.5));
    expect(a.total).toEqual(money(132.5));
    expect(b.actualPay).toBeUndefined();
    expect(b.pay).toEqual(money(60));
    expect(s.estimatedShiftPay).toEqual(money(180));
    expect(s.shiftPay).toEqual(money(172.5));
    expect(s.totalIncome).toEqual(money(192.5));
  });

  it('converts actual pay at the rate of its pay date', () => {
    const l: Ledger = {
      ...ledger,
      actualPay: [{ id: 'p', workplaceId: 'a', month: '2026-11', amount: money(125, 'USD'), date: '2026-12-05' }],
    };
    const a = monthlySummary(l, '2026-11', () => t).byWorkplace.find((w) => w.workplaceId === 'a')!;
    expect(a.actualPay).toEqual(money(100));
  });

  it('counts a restaurant with actual pay but no shifts that month', () => {
    const s = monthlySummary(ledger, '2026-10', () => t);
    expect(s.byWorkplace).toHaveLength(1);
    expect(s.byWorkplace[0].pay).toEqual(money(999));
    expect(s.byWorkplace[0].difference).toEqual(money(999));
  });
});

describe('UAH from the National Bank of Ukraine', () => {
  const ecb = { getRates: async (date: string) => table(date, { USD: 1.1 }) };
  const ok = (body: unknown) => async () => ({ ok: true, status: 200, json: async () => body });

  it('adds UAH per EUR to the table and cross converts', async () => {
    const fetchFn = vi.fn(ok([{ cc: 'EUR', rate: 48, exchangedate: '27.11.2026' }]));
    const p = new WithUahProvider(ecb, fetchFn, () => '2026-11-30');
    const t = await p.getRates('2026-11-27');
    expect(fetchFn).toHaveBeenCalledWith(expect.stringContaining('valcode=EUR&date=20261127&json'));
    expect(t.rates.UAH).toBe(48);
    expect(t.incomplete).toBeUndefined();
    expect(convert(money(480, 'UAH'), 'EUR', t)).toEqual(money(10));
    expect(convert(money(480, 'UAH'), 'USD', t)).toEqual(money(11, 'USD'));
  });

  it('asks for today when the date is in the future', async () => {
    const fetchFn = vi.fn(ok([{ cc: 'EUR', rate: 48, exchangedate: '30.11.2026' }]));
    await new WithUahProvider(ecb, fetchFn, () => '2026-11-30').getRates('2026-12-02');
    expect(fetchFn).toHaveBeenCalledWith(expect.stringContaining('date=20261130'));
  });

  it('keeps ECB rates and marks the table incomplete when NBU fails, so the cache retries', async () => {
    const fail = vi.fn(async () => ({ ok: false, status: 503, json: async () => null }));
    const store = new MemoryRateStore();
    const cached = new CachedRateProvider(store, new WithUahProvider(ecb, fail, () => '2026-11-30'), () => '2026-11-30');
    const t1 = await cached.getRates('2026-11-27');
    expect(t1.incomplete).toBe(true);
    expect(t1.rates.USD).toBe(1.1);

    const good = new WithUahProvider(ecb, vi.fn(ok([{ cc: 'EUR', rate: 48, exchangedate: '27.11.2026' }])), () => '2026-11-30');
    const t2 = await new CachedRateProvider(store, good, () => '2026-11-30').getRates('2026-11-27');
    expect(t2.rates.UAH).toBe(48);
    expect((await store.get('2026-11-27'))?.incomplete).toBeUndefined();
  });
});
