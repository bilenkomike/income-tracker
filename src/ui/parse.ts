/** Parse "12,50" or "12.50"; empty means 0. Returns NaN for junk. */
export function parseAmount(text: string): number {
  const t = text.trim().replace(/\s/g, '').replace(',', '.');
  if (t === '') return 0;
  return /^-?\d*\.?\d*$/.test(t) ? Number(t) : NaN;
}

export function amountText(n: number): string {
  return n === 0 ? '' : String(n);
}

/** Hours between two HH:MM times, wrapping past midnight. */
export function hoursBetween(start: string, end: string): number | undefined {
  const toMin = (t: string) => {
    const [h, m] = t.split(':').map(Number);
    return h * 60 + m;
  };
  if (!start || !end) return undefined;
  let diff = toMin(end) - toMin(start);
  if (diff <= 0) diff += 24 * 60;
  return Math.round((diff / 60) * 100) / 100;
}
