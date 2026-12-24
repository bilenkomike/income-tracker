/** What the amount becomes after tapping a digit or the decimal point. */
export function appendKey(text: string, key: string, decimals: number): string {
  const point = text.search(/[.,]/);
  if (key === '.') return point >= 0 || decimals === 0 ? text : `${text || '0'}.`;
  if (point >= 0 && text.length - point > decimals) return text;
  if (text === '0') return key;
  if (text.length >= 10) return text;
  return text + key;
}

export function backspace(text: string): string {
  return text.slice(0, -1);
}
