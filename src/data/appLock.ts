import { db, type TrackerDb } from './db';

/**
 * App lock: a screen in front of the app, opened with Face ID (a passkey kept by the phone) or a PIN.
 * Everything here runs on the device; there is no server. The data itself is NOT encrypted, on purpose:
 * losing the passkey and the PIN must never mean losing the data. The settings are left out of backups.
 */
export interface AppLock {
  /** The passkey made for this app. Missing when the lock uses only the PIN. */
  credentialId?: Uint8Array<ArrayBuffer>;
  pinSalt: Uint8Array<ArrayBuffer>;
  pinHash: Uint8Array<ArrayBuffer>;
  /** How long the app can stay in the background before it locks. */
  lockAfterMs: number;
  /** Wrong PINs since the last unlock. */
  wrongPins: number;
  /** No PIN is accepted before this time (ms since epoch). */
  retryAt?: number;
  /** Set by "Forgot your PIN?": from this time the lock can be removed without Face ID or the PIN. */
  recoveryAt?: number;
}

const LOCK_KEY = 'appLock';
const USER_KEY = 'appLockUserId';
export const PIN_LENGTH = 6;
export const DEFAULT_LOCK_AFTER_MS = 60_000;
export const RECOVERY_DELAY_MS = 24 * 60 * 60_000;
const FREE_TRIES = 5;
const MAX_WAIT_MS = 15 * 60_000;

export async function getLock(d: TrackerDb = db): Promise<AppLock | null> {
  return ((await d.settings.get(LOCK_KEY))?.value as AppLock | undefined) ?? null;
}

async function updateLock(changes: Partial<AppLock>, d: TrackerDb) {
  await d.transaction('rw', d.settings, async () => {
    const lock = await getLock(d);
    if (lock) await d.settings.put({ key: LOCK_KEY, value: { ...lock, ...changes } });
  });
}

export async function turnOnLock(pin: string, credentialId?: Uint8Array<ArrayBuffer>, d: TrackerDb = db) {
  const pinSalt = crypto.getRandomValues(new Uint8Array(16));
  const value: AppLock = {
    credentialId,
    pinSalt,
    pinHash: await hashPin(pin, pinSalt),
    lockAfterMs: DEFAULT_LOCK_AFTER_MS,
    wrongPins: 0,
  };
  await d.settings.put({ key: LOCK_KEY, value });
}

export const turnOffLock = (d: TrackerDb = db) => d.settings.delete(LOCK_KEY);
export const setLockAfter = (lockAfterMs: number, d: TrackerDb = db) => updateLock({ lockAfterMs }, d);

/** After any normal unlock: forget wrong PINs and cancel a pending "Forgot your PIN?" request. */
export const noteUnlocked = (d: TrackerDb = db) =>
  updateLock({ wrongPins: 0, retryAt: undefined, recoveryAt: undefined }, d);

export const isValidPin = (pin: string) => new RegExp(`^\\d{${PIN_LENGTH}}$`).test(pin);

async function hashPin(pin: string, salt: Uint8Array<ArrayBuffer>) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 210_000 }, key, 256);
  return new Uint8Array(bits);
}

const sameBytes = (a: Uint8Array, b: Uint8Array) => a.length === b.length && a.every((x, i) => x === b[i]);

/** Checks the PIN. After 5 wrong ones every further try has to wait, 30 seconds at first and up to 15 minutes. */
export async function tryPin(pin: string, now = Date.now(), d: TrackerDb = db): Promise<'ok' | 'wrong' | 'wait'> {
  const lock = await getLock(d);
  if (!lock) return 'ok';
  if (lock.retryAt && now < lock.retryAt) return 'wait';
  if (sameBytes(await hashPin(pin, lock.pinSalt), lock.pinHash)) {
    await noteUnlocked(d);
    return 'ok';
  }
  const wrongPins = lock.wrongPins + 1;
  const wait = Math.min(30_000 * 2 ** (wrongPins - FREE_TRIES), MAX_WAIT_MS);
  await updateLock({ wrongPins, retryAt: wrongPins >= FREE_TRIES ? now + wait : undefined }, d);
  return 'wrong';
}

/** The way back in when both Face ID and the PIN are gone: the lock can be removed a day later. */
export async function requestRecovery(now = Date.now(), d: TrackerDb = db) {
  const lock = await getLock(d);
  if (lock && !lock.recoveryAt) await updateLock({ recoveryAt: now + RECOVERY_DELAY_MS }, d);
}

/** Removes the lock (never the data) once the waiting day is over. */
export async function finishRecovery(now = Date.now(), d: TrackerDb = db): Promise<boolean> {
  const lock = await getLock(d);
  if (!lock?.recoveryAt || now < lock.recoveryAt) return false;
  await turnOffLock(d);
  return true;
}

const LEFT_KEY = 'appLockLeftAt';

/**
 * Remembers when the unlocked app went to the background. iOS often ends a web app soon after you leave it,
 * and without this every such restart would lock the app before the chosen time. localStorage, because it is
 * written at once, while an IndexedDB write may not finish before the app is stopped.
 */
export function noteLeft(now = Date.now()) {
  try {
    localStorage.setItem(LEFT_KEY, String(now));
  } catch {
    // Without storage the app only locks sooner.
  }
}

/** When the app was last left unlocked, if it hasn't been opened since. */
export function readLeftAt(): number | undefined {
  try {
    return Number(localStorage.getItem(LEFT_KEY)) || undefined;
  } catch {
    return undefined;
  }
}

export function forgetLeft() {
  try {
    localStorage.removeItem(LEFT_KEY);
  } catch {
    // Nothing was stored.
  }
}

/** True while the app may still open without asking. A clock set back counts as too long. */
export function leftRecently(leftAt: number | undefined, lockAfterMs: number, now = Date.now()): boolean {
  return leftAt !== undefined && now >= leftAt && now - leftAt < lockAfterMs;
}

/** True when this device has Face ID, Touch ID or a similar built-in check that a web app can use. */
export async function canUseBiometrics(): Promise<boolean> {
  try {
    return await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
  } catch {
    return false;
  }
}

/** Kept when the lock is turned off, so turning it on again replaces the old passkey instead of adding one. */
export async function getPasskeyUserId(d: TrackerDb = db): Promise<Uint8Array<ArrayBuffer>> {
  return d.transaction('rw', d.settings, async () => {
    const saved = (await d.settings.get(USER_KEY))?.value as Uint8Array<ArrayBuffer> | undefined;
    if (saved) return saved;
    const id = crypto.getRandomValues(new Uint8Array(16));
    await d.settings.put({ key: USER_KEY, value: id });
    return id;
  });
}

/** Asks for Face ID and creates the passkey. Call it straight from a tap: Safari requires one. */
export async function createPasskey(userId: Uint8Array<ArrayBuffer>): Promise<Uint8Array<ArrayBuffer>> {
  const credential = await navigator.credentials.create({
    publicKey: {
      challenge: crypto.getRandomValues(new Uint8Array(32)),
      rp: { name: 'Income Tracker' },
      user: { id: userId, name: 'Income Tracker lock', displayName: 'Income Tracker lock' },
      pubKeyCredParams: [
        { type: 'public-key', alg: -7 },
        { type: 'public-key', alg: -257 },
      ],
      authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required' },
      timeout: 60_000,
    },
  });
  if (!(credential instanceof PublicKeyCredential)) throw new Error('No passkey was created');
  return new Uint8Array(credential.rawId);
}

/**
 * Asks for Face ID. True only when the phone says it verified the person.
 * The signature isn't checked: with no server, anyone able to forge the answer could also skip this code.
 */
export async function checkPasskey(credentialId: Uint8Array<ArrayBuffer>, signal?: AbortSignal): Promise<boolean> {
  try {
    const credential = await navigator.credentials.get({
      signal,
      publicKey: {
        challenge: crypto.getRandomValues(new Uint8Array(32)),
        allowCredentials: [{ type: 'public-key', id: credentialId, transports: ['internal'] }],
        userVerification: 'required',
        timeout: 60_000,
      },
    });
    if (!(credential instanceof PublicKeyCredential)) return false;
    const { authenticatorData } = credential.response as AuthenticatorAssertionResponse;
    const USER_VERIFIED = 0x04;
    return (new Uint8Array(authenticatorData)[32] & USER_VERIFIED) !== 0;
  } catch {
    // Cancelled, not recognised, or the passkey was deleted: the browser doesn't say which.
    return false;
  }
}
