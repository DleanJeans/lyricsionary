import { docId, hashText, localRecords, planSync, recordDocId, type RecordKind, type SyncRecord } from '../src/services/sync/records';
import type { Song, WordEntry } from '../src/types';

/**
 * Two devices syncing through a fake cloud that pulls and pushes the way cloudSync.ts does: a pull asks
 * for records with a server time after the device's cursor minus a minute, the cursor moves to the
 * newest record pulled, and a push stamps each record with the server time.
 */
const PULL_OVERLAP_MS = 60_000;

interface CloudDoc extends SyncRecord {
  serverAt: number;
}

class FakeCloud {
  docs = new Map<string, CloudDoc>();
  now = 1_000_000;
  pull(cursor: number) {
    const since = Math.max(0, cursor - PULL_OVERLAP_MS);
    const records = [...this.docs.values()].filter((d) => d.serverAt > since).sort((a, b) => a.serverAt - b.serverAt);
    return { records, cursor: Math.max(cursor, ...records.map((r) => r.serverAt)) };
  }
  push(records: SyncRecord[]) {
    for (const r of records) {
      this.now += 1_000;
      this.docs.set(recordDocId(r), { ...r, serverAt: this.now });
    }
  }
  has(kind: RecordKind, id: string) {
    return (this.docs.get(docId(kind, id))?.data ?? null) !== null;
  }
}

class Device {
  songs = new Map<string, Song>();
  words = new Map<string, WordEntry>();
  keys: Record<string, string | null> = {};
  cursor = 0;
  hashes: Record<string, string> = {};
  constructor(private cloud: FakeCloud) {}
  sync() {
    const local = localRecords([...this.songs.values()], [...this.words.values()], this.keys);
    const pulled = this.cloud.pull(this.cursor);
    const plan = planSync(local, pulled.records, this.hashes);
    for (const r of plan.apply) {
      if (r.kind === 'song') {
        if (r.data === null) this.songs.delete(r.id);
        else this.songs.set(r.id, JSON.parse(r.data));
      } else if (r.kind === 'word') {
        if (r.data === null) this.words.delete(r.id);
        else this.words.set(r.id, JSON.parse(r.data));
      } else this.keys[r.id] = r.data;
    }
    this.cloud.push(plan.push);
    this.cursor = pulled.cursor;
    this.hashes = plan.hashes;
    this.cloud.now += 5_000;
  }
}

const word = (id: string, extra: Partial<WordEntry> = {}): WordEntry => ({
  id, word: id, language: 'German', pronunciation: '', contexts: [], lastLookedUp: 1, ...extra,
});
const song = (id: string): Song => ({ id, songName: id, artistName: 'A', originalLyrics: 'la', translations: [], createdAt: 1, updatedAt: 1 });

function setup() {
  const cloud = new FakeCloud();
  const a = new Device(cloud);
  const b = new Device(cloud);
  a.words.set('kalt', word('kalt'));
  a.words.set('warm', word('warm'));
  a.songs.set('s1', song('s1'));
  a.keys.ignored_words = '{"German":["und"]}';
  a.keys.compound_splits = '{"Hausboot":["Haus","boot"]}';
  a.sync();
  b.sync();
  return { cloud, a, b };
}

describe('Cloud sync deletes', () => {
  it('sends a word deleted right after the sync that sent it, instead of pulling it back', () => {
    const { cloud, a } = setup();
    // The word was just sent, so the next pull brings it back as an "edit" from the cloud
    a.words.delete('kalt');
    a.sync();
    expect(a.words.has('kalt')).toBe(false);
    expect(cloud.has('word', 'kalt')).toBe(false);
    a.sync();
    expect(a.words.has('kalt')).toBe(false);
  });

  it('sends a delete of a word answered in a quiz a moment before', () => {
    const { cloud, a } = setup();
    a.sync();
    a.words.set('kalt', word('kalt', { history: [{ at: 5, kind: 'meaning', correct: true }] as WordEntry['history'] }));
    a.sync();
    a.words.delete('kalt');
    a.sync();
    expect(a.words.has('kalt')).toBe(false);
    expect(cloud.has('word', 'kalt')).toBe(false);
  });

  it('deletes the word on the other device too', () => {
    const { cloud, a, b } = setup();
    expect(b.words.has('kalt')).toBe(true);
    a.words.delete('kalt');
    a.sync();
    b.sync();
    expect(b.words.has('kalt')).toBe(false);
    b.sync();
    a.sync();
    expect(a.words.has('kalt')).toBe(false);
    expect(cloud.has('word', 'kalt')).toBe(false);
  });

  it('sends a delete made on the second device', () => {
    const { cloud, a, b } = setup();
    b.words.delete('warm');
    b.sync();
    expect(b.words.has('warm')).toBe(false);
    a.sync();
    expect(a.words.has('warm')).toBe(false);
    expect(cloud.has('word', 'warm')).toBe(false);
  });

  it('sends a deleted song, and the other device drops it', () => {
    const { cloud, a, b } = setup();
    a.songs.delete('s1');
    a.sync();
    expect(a.songs.has('s1')).toBe(false);
    expect(cloud.has('song', 's1')).toBe(false);
    b.sync();
    expect(b.songs.has('s1')).toBe(false);
  });

  it('sends a cleared synced setting (ignored words, splits)', () => {
    const { cloud, a, b } = setup();
    a.keys.ignored_words = null;
    delete a.keys.compound_splits;
    a.sync();
    expect(a.keys.ignored_words).toBeNull();
    expect(a.keys.compound_splits).toBeUndefined();
    expect(cloud.has('key', 'ignored_words')).toBe(false);
    expect(cloud.has('key', 'compound_splits')).toBe(false);
    b.sync();
    expect(b.keys.ignored_words ?? null).toBeNull();
    expect(b.keys.compound_splits ?? null).toBeNull();
  });

  it('still keeps an edit made here over a delete from the other device', () => {
    const { cloud, a, b } = setup();
    a.words.delete('kalt');
    a.sync();
    b.words.set('kalt', word('kalt', { note: 'edited offline' }));
    b.sync();
    expect(b.words.get('kalt')?.note).toBe('edited offline');
    expect(cloud.has('word', 'kalt')).toBe(true);
    a.sync();
    expect(a.words.get('kalt')?.note).toBe('edited offline');
  });

  it('still takes an edit from the other device made after this one sent the word', () => {
    const { a, b } = setup();
    b.words.set('warm', word('warm', { note: 'from b', lastLookedUp: 9 }));
    b.sync();
    a.sync();
    expect(a.words.get('warm')?.note).toBe('from b');
  });

  it('treats a record the cloud has as this device last saw it as unchanged there', () => {
    const before = [{ kind: 'word' as const, id: 'x', data: JSON.stringify(word('x')) }];
    const hashes = { [docId('word', 'x')]: hashText(before[0].data) };
    const plan = planSync([], before, hashes);
    expect(plan.apply).toEqual([]);
    expect(plan.push).toEqual([{ kind: 'word', id: 'x', data: null }]);
  });
});
