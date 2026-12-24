import type { Workplace } from '../domain';
import type { IconName } from './icons';

/** White text is readable (4.5:1 or better) on all of these, in light and dark mode. */
const PLACE_COLORS = ['#b93a26', '#0b6b66', '#6b3fa0', '#a34a00', '#a8326b', '#2f6b2a', '#1f5f8b', '#3f3d8f'];

function hash(text: string): number {
  let h = 0;
  for (const c of text) h = (h * 31 + c.codePointAt(0)!) >>> 0;
  return h;
}

/**
 * A restaurant's color. It comes from the restaurant's id, so it stays the same without being stored;
 * two restaurants that would share one get the next free color.
 */
export function placeColor(id: string, places: Pick<Workplace, 'id'>[]): string {
  const n = PLACE_COLORS.length;
  const taken = new Set<number>();
  for (const p of places) {
    let i = hash(p.id) % n;
    if (taken.size < n) while (taken.has(i)) i = (i + 1) % n;
    if (p.id === id) return PLACE_COLORS[i];
    taken.add(i);
  }
  return PLACE_COLORS[hash(id) % n];
}

const CATEGORY_ICONS: [RegExp, IconName][] = [
  [/grocer|supermarket|food/i, 'cart'],
  [/coffee|cafe|café|tea\b/i, 'cup'],
  [/eating|restaurant|lunch|dinner|takeaway/i, 'fork'],
  [/transport|bus|taxi|train|fuel|petrol|car\b/i, 'bus'],
  [/rent|home|house|mortgage/i, 'home'],
  [/phone|internet|mobile/i, 'phone'],
  [/utilit|electric|water|gas|energy/i, 'bolt'],
  [/health|doctor|pharmac|medic|gym|sport/i, 'heart'],
  [/shop|cloth/i, 'bag'],
  [/fun|entertain|hobby|game|cinema/i, 'star'],
  [/travel|holiday|flight|hotel/i, 'plane'],
  [/subscri/i, 'repeat'],
  [/gift|present|birthday/i, 'gift'],
  [/salary|freelance|bonus|job|wage/i, 'brief'],
  [/refund/i, 'repeat'],
];

/** An icon for a category you named yourself; a plain tag (or arrow for income) when nothing fits. */
export function categoryIcon(name: string, kind: 'income' | 'expense'): IconName {
  return CATEGORY_ICONS.find(([re]) => re.test(name))?.[1] ?? (kind === 'income' ? 'down' : 'tag');
}
