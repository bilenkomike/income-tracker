import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useState, type FormEvent } from 'react';
import {
  PIN_LENGTH,
  canUseBiometrics,
  createPasskey,
  getLock,
  getPasskeyUserId,
  isValidPin,
  setLockAfter,
  turnOffLock,
  turnOnLock,
} from '../data/appLock';
import { Field } from './fields';
import { PinInput } from './PinInput';

/** Settings card that turns the app lock on and off. */
export function AppLockSection() {
  const lock = useLiveQuery(() => getLock(), []);
  const [faceId, setFaceId] = useState<boolean>();
  // Read ahead of time: Safari wants the Face ID request to come straight from the tap.
  const [userId, setUserId] = useState<Uint8Array<ArrayBuffer>>();
  const [settingUp, setSettingUp] = useState(false);

  useEffect(() => {
    canUseBiometrics().then(setFaceId);
    getPasskeyUserId().then(setUserId);
  }, []);

  if (lock === undefined || faceId === undefined || !userId) return null;

  return (
    <section className="card">
      <h3>{faceId || lock?.credentialId ? 'Face ID lock' : 'App lock'}</h3>
      {lock ? (
        <div className="form">
          <p className="muted">On. The app opens with {lock.credentialId ? 'Face ID or your PIN' : 'your PIN'}.</p>
          <Field label="Lock after leaving the app">
            <select value={lock.lockAfterMs} onChange={(e) => setLockAfter(Number(e.target.value))}>
              <option value={0}>Right away</option>
              <option value={60_000}>1 minute</option>
              <option value={300_000}>5 minutes</option>
              <option value={900_000}>15 minutes</option>
              <option value={3_600_000}>1 hour</option>
            </select>
          </Field>
          <button
            className="btn"
            onClick={() => {
              if (window.confirm('Turn off the lock? Anyone using this phone could open the app.')) turnOffLock();
            }}
          >
            Turn off
          </button>
        </div>
      ) : settingUp ? (
        <LockSetup faceId={faceId} userId={userId} onDone={() => setSettingUp(false)} />
      ) : (
        <>
          <p className="muted">
            Ask for {faceId ? 'Face ID' : 'a PIN'} when the app opens. This hides your numbers from someone holding your unlocked phone. It
            does not encrypt your data.
          </p>
          <div className="stack">
            <button className="btn primary" onClick={() => setSettingUp(true)}>
              {faceId ? 'Turn on Face ID lock' : 'Turn on PIN lock'}
            </button>
          </div>
        </>
      )}
    </section>
  );
}

function LockSetup({ faceId, userId, onDone }: { faceId: boolean; userId: Uint8Array<ArrayBuffer>; onDone: () => void }) {
  const [pin, setPin] = useState('');
  const [repeat, setRepeat] = useState('');
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  const save = async (withFaceId: boolean) => {
    if (!isValidPin(pin)) return setError(`Choose a PIN with ${PIN_LENGTH} digits.`);
    if (pin !== repeat) return setError('The two PINs are different.');
    setError(undefined);
    setBusy(true);
    try {
      const credentialId = withFaceId ? await createPasskey(userId) : undefined;
      await turnOnLock(pin, credentialId);
      onDone();
    } catch {
      setError('Face ID was not set up, so the lock is still off. Try again, or use only the PIN.');
      setBusy(false);
    }
  };

  return (
    <form
      className="form"
      onSubmit={(e: FormEvent) => {
        e.preventDefault();
        save(faceId);
      }}
    >
      <Field label={`${faceId ? 'Backup PIN' : 'PIN'} (${PIN_LENGTH} digits)`} hint={faceId ? 'Opens the app if Face ID fails or its passkey is deleted.' : undefined}>
        <PinInput value={pin} onChange={setPin} />
      </Field>
      <Field label="Repeat the PIN">
        <PinInput value={repeat} onChange={setRepeat} />
      </Field>
      {faceId && <p className="small muted">Your phone will offer to save a passkey for Income Tracker. It holds none of your income data.</p>}
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <div className="stack">
        <button className="btn primary" disabled={busy}>
          {faceId ? 'Continue with Face ID' : 'Turn on'}
        </button>
        {faceId && (
          <button type="button" className="btn" disabled={busy} onClick={() => save(false)}>
            Use only the PIN
          </button>
        )}
        <button type="button" className="link-btn" disabled={busy} onClick={onDone}>
          Cancel
        </button>
      </div>
    </form>
  );
}
