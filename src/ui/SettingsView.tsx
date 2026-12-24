import { useEffect, useRef, useState } from 'react';
import { todayIso, type Ledger } from '../domain';
import { createBackup, downloadFile, ledgerToCsv, parseBackup, restoreBackup } from '../data/backup';
import { requestPersistentStorage } from '../data/db';
import { AppLockSection } from './AppLockSection';
import { CategoriesSection } from './CategoriesSection';
import { currencyOptions } from './currencies';
import type { Editing } from './forms';
import { Field } from './fields';
import { useReportCurrency, useSetting } from './hooks';

export function SettingsView({ ledger, onEdit }: { ledger: Ledger; onEdit: (e: Editing) => void }) {
  const [currency, setCurrency] = useReportCurrency();
  const [lastBackup, setLastBackup] = useSetting<string | null>('lastBackupAt', null);
  const [persisted, setPersisted] = useState<boolean>();
  const [message, setMessage] = useState<string>();
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    requestPersistentStorage().then(setPersisted);
  }, []);

  const exportJson = async () => {
    const backup = await createBackup();
    downloadFile(`income-tracker-backup-${todayIso()}.json`, JSON.stringify(backup, null, 2), 'application/json');
    await setLastBackup(backup.exportedAt);
  };

  const importJson = async (file: File) => {
    try {
      const backup = parseBackup(await file.text());
      const n = backup.ledger.shifts.length + backup.ledger.income.length + backup.ledger.expenses.length;
      if (!window.confirm(`Replace all data on this device with the backup from ${backup.exportedAt.slice(0, 10)} (${n} entries)?`)) return;
      await restoreBackup(backup);
      setMessage('Backup restored.');
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Could not read that file.');
    }
  };

  const entries = ledger.shifts.length + ledger.income.length + ledger.expenses.length;

  return (
    <div className="view">
      <header className="view-head">
        <h1>Settings</h1>
      </header>

      <section className="card form">
        <Field label="Show totals in" hint="Each entry is converted at the official rate of its own date (ECB, and National Bank of Ukraine for UAH).">
          <select value={currency} onChange={(e) => setCurrency(e.target.value)}>
            {currencyOptions(currency).map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </Field>
      </section>

      <CategoriesSection ledger={ledger} onEdit={onEdit} />

      <AppLockSection />

      <section className="card">
        <h3>Backup</h3>
        <p className="muted">
          Your data is stored only on this device ({entries} entries). Export a backup regularly and keep it in Files or iCloud Drive.
          Removing the app from the home screen deletes its data.
        </p>
        <p className="small muted">Last backup: {lastBackup ? new Date(lastBackup).toLocaleString() : 'never'}</p>
        <div className="stack">
          <button className="btn primary" onClick={exportJson}>
            Export backup (JSON)
          </button>
          <button className="btn" onClick={() => fileRef.current?.click()}>
            Restore from backup
          </button>
          <button className="btn" onClick={() => downloadFile(`income-tracker-${todayIso()}.csv`, ledgerToCsv(ledger), 'text/csv')}>
            Export for spreadsheet (CSV)
          </button>
        </div>
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) importJson(f);
            e.target.value = '';
          }}
        />
        {message && <p className="banner">{message}</p>}
      </section>

      <section className="card">
        <h3>About</h3>
        <p className="small muted">
          Storage: {persisted === undefined ? 'checking…' : persisted ? 'protected from automatic clean-up' : 'not marked persistent by the browser'}.
          <br />
          Exchange rates: European Central Bank via frankfurter.dev, saved on the device for offline use.
        </p>
      </section>
    </div>
  );
}
