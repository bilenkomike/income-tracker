import { convert } from './convert';
import { DEFAULT_CURRENCY } from './money';
import type { RateProvider } from './rates';
import { shiftPay } from './summary';
import type { BalanceSnapshot, CurrencyCode, IsoDate, Ledger, Money, RateTable } from './types';

export interface CurrentBalance {
  asOf: IsoDate;
  /** The snapshot the balance starts from, undefined if none was entered yet. */
  from?: BalanceSnapshot;
  starting: Money;
  incomeSince: Money;
  expensesSince: Money;
  balance: Money;
}

/** Latest snapshot on or before `asOf` (by date, then by entry order). */
export function latestSnapshot(ledger: Ledger, asOf: IsoDate): BalanceSnapshot | undefined {
  let best: BalanceSnapshot | undefined;
  for (const b of ledger.balances) {
    if (b.date <= asOf && (!best || b.date >= best.date)) best = b;
  }
  return best;
}

/** Every money amount after the snapshot date up to `asOf`, tagged as in or out. */
function flowsAfter(ledger: Ledger, after: IsoDate | undefined, asOf: IsoDate) {
  const inRange = (d: IsoDate) => (after === undefined || d > after) && d <= asOf;
  const flows: { date: IsoDate; amount: Money; sign: 1 | -1 }[] = [];
  for (const s of ledger.shifts) {
    if (!inRange(s.date)) continue;
    flows.push({ date: s.date, amount: shiftPay(s), sign: 1 });
    flows.push({ date: s.date, amount: s.cardTips, sign: 1 });
    flows.push({ date: s.date, amount: s.cashTips, sign: 1 });
  }
  for (const i of ledger.income) if (inRange(i.date)) flows.push({ date: i.date, amount: i.amount, sign: 1 });
  for (const e of ledger.expenses) if (inRange(e.date)) flows.push({ date: e.date, amount: e.amount, sign: -1 });
  return flows;
}

/**
 * Balance = latest snapshot + income - expenses dated after it, up to `asOf`.
 * Entries on the snapshot's own date are treated as already included in it.
 */
export function currentBalance(
  ledger: Ledger,
  asOf: IsoDate,
  ratesByDate: (date: IsoDate) => RateTable,
  currency: CurrencyCode = DEFAULT_CURRENCY,
): CurrentBalance {
  const to = (m: Money, date: IsoDate) =>
    m.currency === currency ? m.amountMinor : convert(m, currency, ratesByDate(date)).amountMinor;
  const from = latestSnapshot(ledger, asOf);
  const starting = from ? to(from.amount, from.date) : 0;
  let inc = 0;
  let out = 0;
  for (const f of flowsAfter(ledger, from?.date, asOf)) {
    if (f.sign > 0) inc += to(f.amount, f.date);
    else out += to(f.amount, f.date);
  }
  const m = (amountMinor: number): Money => ({ amountMinor, currency });
  return {
    asOf,
    from,
    starting: m(starting),
    incomeSince: m(inc),
    expensesSince: m(out),
    balance: m(starting + inc - out),
  };
}

export async function currentBalanceWithRates(
  ledger: Ledger,
  asOf: IsoDate,
  provider: RateProvider,
  currency: CurrencyCode = DEFAULT_CURRENCY,
): Promise<CurrentBalance> {
  const from = latestSnapshot(ledger, asOf);
  const amounts = flowsAfter(ledger, from?.date, asOf).map((f) => ({ date: f.date, amount: f.amount }));
  if (from) amounts.push({ date: from.date, amount: from.amount });
  const dates = new Set(amounts.filter((a) => a.amount.currency !== currency).map((a) => a.date));
  const tables = new Map<IsoDate, RateTable>();
  await Promise.all([...dates].map(async (d) => tables.set(d, await provider.getRates(d))));
  return currentBalance(ledger, asOf, (d) => tables.get(d)!, currency);
}
