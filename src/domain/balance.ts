import { convert } from './convert';
import { DEFAULT_CURRENCY } from './money';
import type { RateProvider } from './rates';
import { countedAdvances, payItems } from './pay';
import type { BalanceSnapshot, CurrencyCode, IsoDate, Ledger, Money, RateTable } from './types';

export interface CurrentBalance {
  asOf: IsoDate;
  /** The snapshot the balance starts from, undefined if none was entered yet. */
  from?: BalanceSnapshot;
  starting: Money;
  incomeSince: Money;
  /** incomeSince split up, so the balance can be checked by hand. */
  tipsSince: Money;
  payReceivedSince: Money;
  advancesSince: Money;
  otherIncomeSince: Money;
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
  type Kind = 'tips' | 'pay' | 'advance' | 'other' | 'expense';
  const flows: { date: IsoDate; rateDate: IsoDate; amount: Money; kind: Kind }[] = [];
  const add = (date: IsoDate, amount: Money, kind: Kind, rateDate = date) => {
    if (inRange(date)) flows.push({ date, rateDate, amount, kind });
  };
  for (const s of ledger.shifts) {
    add(s.date, s.cardTips, 'tips');
    add(s.date, s.cashTips, 'tips');
  }
  // Hourly pay only once it came (the exact amount, on the day it came). An estimate (hours x rate)
  // is not money you have yet.
  for (const p of payItems(ledger)) if (p.inBalance) add(p.date, p.amount, 'pay', p.rateDate);
  for (const a of countedAdvances(ledger)) add(a.date, a.amount, 'advance');
  for (const i of ledger.income) add(i.date, i.amount, 'other');
  for (const e of ledger.expenses) add(e.date, e.amount, 'expense');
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
  const sum = { tips: 0, pay: 0, advance: 0, other: 0, expense: 0 };
  for (const f of flowsAfter(ledger, from?.date, asOf)) sum[f.kind] += to(f.amount, f.rateDate);
  const inc = sum.tips + sum.pay + sum.advance + sum.other;
  const out = sum.expense;
  const m = (amountMinor: number): Money => ({ amountMinor, currency });
  return {
    asOf,
    from,
    starting: m(starting),
    incomeSince: m(inc),
    tipsSince: m(sum.tips),
    payReceivedSince: m(sum.pay),
    advancesSince: m(sum.advance),
    otherIncomeSince: m(sum.other),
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
  const amounts = flowsAfter(ledger, from?.date, asOf).map((f) => ({ date: f.rateDate, amount: f.amount }));
  if (from) amounts.push({ date: from.date, amount: from.amount });
  const dates = new Set(amounts.filter((a) => a.amount.currency !== currency).map((a) => a.date));
  const tables = new Map<IsoDate, RateTable>();
  await Promise.all([...dates].map(async (d) => tables.set(d, await provider.getRates(d))));
  return currentBalance(ledger, asOf, (d) => tables.get(d)!, currency);
}
