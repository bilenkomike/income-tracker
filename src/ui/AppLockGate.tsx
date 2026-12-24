import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import {
  PIN_LENGTH,
  checkPasskey,
  finishRecovery,
  getLock,
  isValidPin,
  noteUnlocked,
  requestRecovery,
  tryPin,
  type AppLock,
} from '../data/appLock';
import { PinInput } from './PinInput';
import './appLock.css';

/** Shows the app, or the lock screen in front of it when the lock is on. */
export function AppLockGate({ children }: { children: ReactNode }) {
  const lock = useLiveQuery(() => getLock(), []);
  const [unlocked, setUnlocked] = useState(false);
  // The app isn't started at all until the first unlock; after that it stays mounted behind the lock screen.
  const [started, setStarted] = useState(false);
  const lockAfterMs = lock?.lockAfterMs;

  const open = () => {
    setUnlocked(true);
    setStarted(true);
  };

  // With no lock the app is open, so turning the lock on doesn't lock you out of the screen you are on.
  if (lock === null && !unlocked) open();

  useEffect(() => {
    if (lockAfterMs === undefined) return;
    const root = document.documentElement;
    let hiddenAt: number | undefined;
    const onChange = () => {
      if (document.visibilityState === 'hidden') {
        hiddenAt = Date.now();
        // Set directly, not through React, to be drawn before the phone takes its app switcher picture.
        root.classList.add('app-covered');
        return;
      }
      if (hiddenAt !== undefined && Date.now() - hiddenAt >= lockAfterMs) setUnlocked(false);
      hiddenAt = undefined;
      // One frame later, so the lock screen is there before the cover goes.
      requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove('app-covered')));
    };
    document.addEventListener('visibilitychange', onChange);
    return () => {
      document.removeEventListener('visibilitychange', onChange);
      root.classList.remove('app-covered');
    };
  }, [lockAfterMs]);

  if (lock === undefined) return <div className="loading">Loading…</div>;
  const locked = lock !== null && !unlocked;
  return (
    <>
      {started && (
        <div className={locked ? 'app-locked' : undefined} inert={locked}>
          {children}
        </div>
      )}
      {locked && <LockScreen lock={lock} onUnlock={open} />}
    </>
  );
}

function LockScreen({ lock, onUnlock }: { lock: AppLock; onUnlock: () => void }) {
  const [mode, setMode] = useState<'faceId' | 'pin' | 'forgot'>(lock.credentialId ? 'faceId' : 'pin');
  const [pin, setPin] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [now, setNow] = useState(() => Date.now());
  const active = useRef(true);

  useEffect(() => {
    active.current = true;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => {
      active.current = false;
      window.clearInterval(id);
    };
  }, []);

  const show = (next: typeof mode) => {
    setMode(next);
    setPin('');
    setError(undefined);
  };

  const unlockWithFaceId = async () => {
    if (!lock.credentialId) return;
    setBusy(true);
    setError(undefined);
    const ok = await checkPasskey(lock.credentialId);
    if (!active.current) return;
    setBusy(false);
    if (!ok) {
      setError('That didn’t work. Try again, or use your PIN.');
      return;
    }
    await noteUnlocked();
    onUnlock();
  };

  const unlockWithPin = async (e: FormEvent) => {
    e.preventDefault();
    if (!isValidPin(pin)) {
      setError(`The PIN has ${PIN_LENGTH} digits.`);
      return;
    }
    setBusy(true);
    const result = await tryPin(pin);
    if (!active.current) return;
    setBusy(false);
    setPin('');
    if (result === 'ok') onUnlock();
    else setError(result === 'wrong' ? 'Wrong PIN.' : undefined);
  };

  const waitSeconds = lock.retryAt ? Math.ceil((lock.retryAt - now) / 1000) : 0;
  const recoveryReady = !!lock.recoveryAt && now >= lock.recoveryAt;

  return (
    <div className="lock-screen" role="dialog" aria-modal="true" aria-labelledby="lock-title">
      <div className="lock-body">
        <img className="lock-icon" src="/icon.svg" alt="" />
        <h1 id="lock-title">Income Tracker is locked</h1>

        {mode === 'faceId' && (
          <>
            <button className="btn primary" onClick={unlockWithFaceId} disabled={busy}>
              Unlock with Face ID
            </button>
            <button className="link-btn" onClick={() => show('pin')}>
              Use PIN
            </button>
          </>
        )}

        {mode === 'pin' && (
          <form className="lock-body" onSubmit={unlockWithPin}>
            <PinInput value={pin} onChange={setPin} aria-label="PIN" placeholder="PIN" autoFocus />
            {waitSeconds > 0 && <p className="form-error">Too many wrong PINs. Try again in {formatWait(waitSeconds)}.</p>}
            <button className="btn primary" disabled={busy || waitSeconds > 0}>
              Unlock
            </button>
            {lock.credentialId && (
              <button type="button" className="link-btn" onClick={() => show('faceId')}>
                Use Face ID
              </button>
            )}
            <button type="button" className="link-btn" onClick={() => show('forgot')}>
              Forgot your PIN?
            </button>
          </form>
        )}

        {mode === 'forgot' && (
          <>
            {!lock.recoveryAt && (
              <>
                <p>Your data is safe on this phone. You can remove the lock without the PIN after a 24-hour wait.</p>
                <p className="small muted">Unlocking with Face ID or the PIN before then cancels the request.</p>
                <button className="btn primary" onClick={() => requestRecovery()}>
                  Start the 24-hour wait
                </button>
              </>
            )}
            {lock.recoveryAt && !recoveryReady && (
              <p>
                You can remove the lock from <strong>{new Date(lock.recoveryAt).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}</strong>.
                Your data stays on this phone.
              </p>
            )}
            {recoveryReady && (
              <>
                <p>The wait is over. Your data is still here.</p>
                <button className="btn primary" onClick={() => finishRecovery().then((done) => done && onUnlock())}>
                  Remove the lock and open
                </button>
              </>
            )}
            <button className="link-btn" onClick={() => show('pin')}>
              Back
            </button>
          </>
        )}

        {error && waitSeconds <= 0 && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
      </div>
    </div>
  );
}

const formatWait = (seconds: number) => (seconds < 60 ? `${seconds} s` : `${Math.ceil(seconds / 60)} min`);
