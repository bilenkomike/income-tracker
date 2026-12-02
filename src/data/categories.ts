import type { Category, CategoryKind, Ledger } from '../domain';
import { db, newId, type TrackerDb } from './db';

export const DEFAULT_CATEGORIES: Record<CategoryKind, string[]> = {
  expense: [
    'Rent', 'Groceries', 'Eating out', 'Transport', 'Utilities', 'Phone & internet', 'Health',
    'Shopping', 'Fun', 'Travel', 'Subscriptions', 'Other',
  ],
  income: ['Salary', 'Freelance', 'Gift', 'Refund', 'Other'],
};

/** The default categories plus every name already used on an entry, without duplicates. */
export function seedCategories(ledger: Pick<Ledger, 'income' | 'expenses'>): Category[] {
  const out: Category[] = [];
  const add = (kind: CategoryKind, names: (string | undefined)[]) => {
    const seen = new Set(out.filter((c) => c.kind === kind).map((c) => c.name.toLowerCase()));
    for (const n of names) {
      const name = n?.trim();
      if (!name || seen.has(name.toLowerCase())) continue;
      seen.add(name.toLowerCase());
      out.push({ id: newId(), kind, name });
    }
  };
  add('expense', [...DEFAULT_CATEGORIES.expense, ...ledger.expenses.map((e) => e.category)]);
  add('income', [...DEFAULT_CATEGORIES.income, ...ledger.income.map((i) => i.category)]);
  return out;
}

/** Fill the category list once (first start after the update, or a fresh install). */
export async function ensureCategories(d: TrackerDb = db): Promise<void> {
  await d.transaction('rw', [d.categories, d.settings, d.income, d.expenses], async () => {
    if (await d.settings.get('categoriesSeeded')) return;
    if ((await d.categories.count()) === 0) {
      await d.categories.bulkAdd(seedCategories({ income: await d.income.toArray(), expenses: await d.expenses.toArray() }));
    }
    await d.settings.put({ key: 'categoriesSeeded', value: true });
  });
}

/** Sorted by name, with "Other" last. */
export function sortCategories(list: Category[]): Category[] {
  return [...list].sort((a, b) => Number(a.name === 'Other') - Number(b.name === 'Other') || a.name.localeCompare(b.name));
}

export function usageCount(ledger: Ledger, c: Pick<Category, 'kind' | 'name'>): number {
  return c.kind === 'expense'
    ? ledger.expenses.filter((e) => e.category === c.name).length
    : ledger.income.filter((i) => (i.category || 'Other') === c.name).length;
}

export async function addCategory(kind: CategoryKind, name: string, d: TrackerDb = db): Promise<void> {
  const n = name.trim();
  if (!n) throw new Error('Give the category a name.');
  const existing = await d.categories.where('kind').equals(kind).toArray();
  if (existing.some((c) => c.name.toLowerCase() === n.toLowerCase())) throw new Error(`“${n}” already exists.`);
  await d.categories.add({ id: newId(), kind, name: n });
}

/** Rename a category and every entry that uses it. Renaming to an existing name merges the two. */
export async function renameCategory(c: Category, name: string, d: TrackerDb = db): Promise<void> {
  const n = name.trim();
  if (!n) throw new Error('Give the category a name.');
  if (n === c.name) return;
  await d.transaction('rw', [d.categories, d.income, d.expenses], async () => {
    const same = (await d.categories.where('kind').equals(c.kind).toArray()).find(
      (x) => x.id !== c.id && x.name.toLowerCase() === n.toLowerCase(),
    );
    if (same) await d.categories.delete(c.id);
    else await d.categories.update(c.id, { name: n });
    const target = same?.name ?? n;
    if (c.kind === 'expense') await d.expenses.where('category').equals(c.name).modify({ category: target });
    else await d.income.filter((i) => (i.category || 'Other') === c.name).modify({ category: target });
  });
}

/** Delete a category; entries that used it move to `moveTo` (default "Other"). */
export async function deleteCategory(c: Category, moveTo = 'Other', d: TrackerDb = db): Promise<void> {
  await d.transaction('rw', [d.categories, d.income, d.expenses], async () => {
    await d.categories.delete(c.id);
    const list = await d.categories.where('kind').equals(c.kind).toArray();
    if (!list.some((x) => x.name === moveTo)) await d.categories.add({ id: newId(), kind: c.kind, name: moveTo });
    if (c.kind === 'expense') await d.expenses.where('category').equals(c.name).modify({ category: moveTo });
    else await d.income.filter((i) => i.category === c.name).modify({ category: moveTo });
  });
}
