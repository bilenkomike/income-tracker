import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  RECOVERY_DELAY_MS,
  finishRecovery,
  getLock,
  getPasskeyUserId,
  isValidPin,
  leftRecently,
  noteUnlocked,
  requestRecovery,
  setLockAfter,
  tryPin,
  turnOffLock,
  turnOnLock,
} from './appLock';
import { createBackup, restoreBackup } from './backup';
import { TrackerDb } from './db';

let d: TrackerDb;
let n = 0;
const T = 1_800_000_000_000;

beforeEach(() => {
  d = new TrackerDb(`lock-${n++}`);
});

describe('app lock', () => {
  it('is off until turned on, and accepts only the right PIN', async () => {
    expect(await getLock(d)).toBeNull();
    await turnOnLock('123456', undefined, d);
    expect(await tryPin('654321', T, d)).toBe('wrong');
    expect(await tryPin('123456', T, d)).toBe('ok');
    expect((await getLock(d))?.wrongPins).toBe(0);
    await turnOffLock(d);
    expect(await getLock(d)).toBeNull();
  });

  it('never stores the PIN itself', async () => {
    await turnOnLock('123456', undefined, d);
    expect(JSON.stringify(await d.settings.toArray())).not.toContain('123456');
  });

  it('makes tries wait after 5 wrong PINs, then accepts the right one', async () => {
    await turnOnLock('123456', undefined, d);
    for (let i = 0; i < 5; i++) expect(await tryPin('000000', T, d)).toBe('wrong');
    expect(await tryPin('123456', T + 29_000, d)).toBe('wait');
    expect(await tryPin('000000', T + 30_000, d)).toBe('wrong');
    expect(await tryPin('123456', T + 60_000, d)).toBe('wait');
    expect(await tryPin('123456', T + 90_000, d)).toBe('ok');
  });

  it('can always be removed a day after "Forgot your PIN?", and keeps the data', async () => {
    await d.notes.add({ id: 'n1', text: 'keep me', updatedAt: '2026-12-24T00:00:00Z' } as never);
    await turnOnLock('123456', undefined, d);
    expect(await finishRecovery(T, d)).toBe(false);
    await requestRecovery(T, d);
    await requestRecovery(T + 5000, d); // asking again doesn't restart the wait
    expect(await finishRecovery(T + RECOVERY_DELAY_MS - 1, d)).toBe(false);
    expect(await finishRecovery(T + RECOVERY_DELAY_MS, d)).toBe(true);
    expect(await getLock(d)).toBeNull();
    expect(await d.notes.count()).toBe(1);
  });

  it('cancels a pending request when the owner unlocks', async () => {
    await turnOnLock('123456', undefined, d);
    await requestRecovery(T, d);
    await noteUnlocked(d);
    expect(await finishRecovery(T + RECOVERY_DELAY_MS * 2, d)).toBe(false);
    expect(await getLock(d)).not.toBeNull();
  });

  it('stays out of backups, and restoring a backup keeps it', async () => {
    await turnOnLock('123456', new Uint8Array([1, 2, 3]), d);
    await setLockAfter(0, d);
    const backup = await createBackup(d);
    expect(JSON.stringify(backup)).not.toMatch(/pinHash|appLock/);
    await restoreBackup(backup, d);
    expect(await getLock(d)).toMatchObject({ credentialId: new Uint8Array([1, 2, 3]), lockAfterMs: 0 });
  });

  it('reuses the passkey owner id, so turning it on again replaces the passkey', async () => {
    expect(await getPasskeyUserId(d)).toEqual(await getPasskeyUserId(d));
  });

  it('opens without asking only within the chosen time after leaving', () => {
    expect(leftRecently(undefined, 60_000, T)).toBe(false);
    expect(leftRecently(T - 59_000, 60_000, T)).toBe(true);
    expect(leftRecently(T - 60_000, 60_000, T)).toBe(false);
    expect(leftRecently(T, 0, T)).toBe(false);
    expect(leftRecently(T + 5000, 60_000, T)).toBe(false);
  });

  it('wants a 6-digit PIN', () => {
    expect(isValidPin('123456')).toBe(true);
    expect(isValidPin('12345')).toBe(false);
    expect(isValidPin('12345a')).toBe(false);
  });
});
