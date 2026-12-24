import { describeSyncProgress } from '../src/utils/syncProgress';

describe('Sync progress', () => {
  it('has no percent while checking what changed', () => {
    expect(describeSyncProgress({ phase: 'checking', done: 0, total: 0 })).toEqual({ percent: null, text: 'Checking for changes…' });
    expect(describeSyncProgress(null).percent).toBeNull();
  });

  it('counts downloaded records', () => {
    expect(describeSyncProgress({ phase: 'downloading', done: 340, total: 3200 })).toEqual({ percent: 10, text: 'Downloading 340 of 3,200 · 10%' });
  });

  it('counts uploaded size, never past 100%', () => {
    expect(describeSyncProgress({ phase: 'uploading', done: 1024 * 1024, total: 4 * 1024 * 1024 })).toEqual({ percent: 25, text: 'Uploading 1.0 MB of 4.0 MB · 25%' });
    expect(describeSyncProgress({ phase: 'uploading', done: 11, total: 10 }).percent).toBe(100);
  });
});
