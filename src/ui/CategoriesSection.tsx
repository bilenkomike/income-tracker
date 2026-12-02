import { sortCategories, usageCount } from '../data/categories';
import type { CategoryKind, Ledger } from '../domain';
import type { Editing } from './forms';

/** Add, rename and delete income and expense categories. */
export function CategoriesSection({ ledger, onEdit }: { ledger: Ledger; onEdit: (e: Editing) => void }) {
  const kinds: { kind: CategoryKind; title: string }[] = [
    { kind: 'income', title: 'Income' },
    { kind: 'expense', title: 'Expenses' },
  ];
  return (
    <section className="card">
      <h3>Categories</h3>
      <p className="muted small">Tap a category to rename or delete it. Renaming also updates every entry that uses it.</p>
      {kinds.map(({ kind, title }) => (
        <div key={kind}>
          <div className="cat-head">
            <h4>{title}</h4>
            <button className="link-btn" onClick={() => onEdit({ kind: 'category', categoryKind: kind })}>
              + Add
            </button>
          </div>
          <ul className="cat-list">
            {sortCategories((ledger.categories ?? []).filter((c) => c.kind === kind)).map((c) => {
              const n = usageCount(ledger, c);
              return (
                <li key={c.id}>
                  <button onClick={() => onEdit({ kind: 'category', categoryKind: kind, entry: c })}>
                    <span>{c.name}</span>
                    <span className="muted small">{n > 0 ? `${n} ${n === 1 ? 'entry' : 'entries'}` : ''} ›</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </section>
  );
}
