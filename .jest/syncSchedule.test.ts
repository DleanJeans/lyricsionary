import { PERIOD_MS, syncOnAppState, syncOnTick } from '../src/services/sync/schedule';

const now = 1_000_000_000;

describe('Sync schedule', () => {
  it("doesn't sync on coming back to the app when the last sync is recent", () => {
    expect(syncOnAppState('active', { dirty: false, lastSyncAt: now - 60_000, now })).toBe(false);
    expect(syncOnAppState('active', { dirty: true, lastSyncAt: now - 60_000, now })).toBe(false);
  });

  it('syncs on coming back after a period, or before any sync', () => {
    expect(syncOnAppState('active', { dirty: false, lastSyncAt: now - PERIOD_MS, now })).toBe(true);
    expect(syncOnAppState('active', { dirty: false, lastSyncAt: null, now })).toBe(true);
  });

  it('syncs on leaving the app only to send unsent saves', () => {
    expect(syncOnAppState('background', { dirty: false, lastSyncAt: null, now })).toBe(false);
    expect(syncOnAppState('background', { dirty: true, lastSyncAt: now, now })).toBe(true);
    expect(syncOnAppState('inactive', { dirty: true, lastSyncAt: now, now })).toBe(true);
  });

  it('syncs every period only while the app is open', () => {
    expect(syncOnTick(true, { dirty: false, lastSyncAt: now - PERIOD_MS, now })).toBe(true);
    expect(syncOnTick(true, { dirty: false, lastSyncAt: now - 1000, now })).toBe(false);
    expect(syncOnTick(false, { dirty: false, lastSyncAt: now - PERIOD_MS, now })).toBe(false);
  });
});
