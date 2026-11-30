import { useId, type ReactNode } from 'react';
import { currencyOptions } from './currencies';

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
