import { useId, type ReactNode } from 'react';
import { fractionDigits } from '../domain';
import { Icon } from './bits';
import { currencyOptions } from './currencies';
import { appendKey, backspace } from './keypad';

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="field">
      <span className="field-label">{label}</span>
      {children}
      {hint && <span className="field-hint">{hint}</span>}
    </label>
  );
}

/** Amount as typed text (so "12," mid-typing works) plus a currency picker. */
export function MoneyField({
  label,
  amount,
  currency,
  onAmount,
  onCurrency,
  hint,
}: {
  label: string;
  amount: string;
  currency: string;
  onAmount: (v: string) => void;
  onCurrency: (v: string) => void;
  hint?: string;
}) {
  const id = useId();
  return (
    <div className="field">
      <label className="field-label" htmlFor={id}>
        {label}
      </label>
      <div className="money-input">
        <input
          id={id}
          inputMode="decimal"
          placeholder="0.00"
          value={amount}
          onChange={(e) => onAmount(e.target.value)}
        />
        <select aria-label={`${label} currency`} value={currency} onChange={(e) => onCurrency(e.target.value)}>
          {currencyOptions(currency).map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
      </div>
      {hint && <span className="field-hint">{hint}</span>}
    </div>
  );
}

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0'];

function symbol(currency: string) {
  try {
    const parts = new Intl.NumberFormat(undefined, { style: 'currency', currency, currencyDisplay: 'narrowSymbol' }).formatToParts(0);
    return parts.find((p) => p.type === 'currency')?.value ?? currency;
  } catch {
    return currency;
  }
}

/** A large amount with currency buttons and a number pad. `children` go between the amount and the pad. */
export function AmountPad({
  amount,
  currency,
  onAmount,
  onCurrency,
  children,
}: {
  amount: string;
  currency: string;
  onAmount: (v: string) => void;
  onCurrency: (v: string) => void;
  children?: ReactNode;
}) {
  const id = useId();
  const decimals = fractionDigits(currency);
  return (
    <>
      <div className={`big-amount${amount.length > 7 ? ' long' : ''}`}>
        <label htmlFor={id} aria-label="Amount">
          {symbol(currency)}
        </label>
        {/* inputMode none: the pad below replaces the phone keyboard, a computer keyboard still works. */}
        <input
          id={id}
          inputMode="none"
          autoComplete="off"
          placeholder="0"
          style={{ width: `${Math.max(1, amount.length)}ch` }}
          value={amount}
          onChange={(e) => onAmount(e.target.value)}
        />
      </div>
      <div className="currency-tabs" role="group" aria-label="Currency">
        {currencyOptions(currency).map((c) => (
          <button type="button" key={c} aria-pressed={c === currency} onClick={() => onCurrency(c)}>
            {c}
          </button>
        ))}
      </div>
      {children}
      <div className="keypad">
        {KEYS.map((k) => (
          <button type="button" key={k} aria-label={k === '.' ? 'Decimal point' : k} onClick={() => onAmount(appendKey(amount, k, decimals))}>
            {k}
          </button>
        ))}
        <button type="button" aria-label="Delete last digit" onClick={() => onAmount(backspace(amount))}>
          <Icon name="back" size={26} />
        </button>
      </div>
    </>
  );
}
