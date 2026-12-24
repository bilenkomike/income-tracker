import type { InputHTMLAttributes } from 'react';
import { PIN_LENGTH } from '../data/appLock';

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'> & {
  value: string;
  onChange: (pin: string) => void;
};

/** A text input drawn as dots: a password input would make the phone offer to save the PIN as a website password. */
export function PinInput({ value, onChange, ...rest }: Props) {
  return (
    <input
      {...rest}
      className="pin-input"
      type="text"
      inputMode="numeric"
      autoComplete="off"
      maxLength={PIN_LENGTH}
      value={value}
      onChange={(e) => onChange(e.target.value.replace(/\D/g, ''))}
    />
  );
}
