import { docId, hashText, localRecords, mergeActivity, mergeRecord, mergeUsage, mergeWords, planSync, SYNCED_KEYS, type SyncRecord } from '../src/services/sync/records';
import type { Song, WordEntry } from '../src/types';

const word = (id: string, extra: Partial<WordEntry> = {}): WordEntry => ({
  id, word: id, language: 'German', pronunciation: '', contexts: [], lastLookedUp: 1, ...extra,
});
const song = (id: string, extra: Partial<Song> = {}): Song => ({
  id, songName: id, artistName: 'A', originalLyrics: 'la', translations: [], createdAt: 1, updatedAt: 1, ...extra,
});
const rec = (w: WordEntry): SyncRecord => ({ kind: 'word', id: w.id, data: JSON.stringify(w) });
const hashesOf = (records: SyncRecord[]) => Object.fromEntries(records.map((r) => [docId(r.kind, r.id), hashText(r.data)]));

describe('Cloud sync records', () => {
  it('sends everything on the first sync to an empty cloud', () => {
    const local = localRecords([song('s')], [word('w')], { learn_settings: '{"fontSize":18}', daily_goal: null });
    const plan = planSync(local, [], {});
    expect(plan.push.map((r) => `${r.kind}:${r.id}`).sort()).toEqual(['key:learn_settings', 'song:s', 'word:w']);
    expect(plan.apply).toEqual([]);
  });

  it('takes everything from the cloud on a new device', () => {
    const remote = [rec(word('w'))];
    const plan = planSync([], remote, {});
    expect(plan.apply).toEqual(remote);
    expect(plan.push).toEqual([]);
  });

  it('sends nothing when nothing changed since the last sync', () => {
    const local = [rec(word('w'))];
    const plan = planSync(local, [], hashesOf(local));
    expect(plan.push).toEqual([]);
  });

  it('sends only what changed here and takes what changed in the cloud', () => {
    const before = [rec(word('a')), rec(word('b'))];
    const local = [rec(word('a', { note: 'mine' })), rec(word('b'))];
    const remote = [rec(word('b', { note: 'theirs' }))];
    const plan = planSync(local, remote, hashesOf(before));
    expect(plan.push.map((r) => r.id)).toEqual(['a']);
    expect(plan.apply.map((r) => JSON.parse(r.data!).note)).toEqual(['theirs']);
  });

  it('sends a delete made here, and applies a delete made elsewhere', () => {
    const before = [rec(word('a')), rec(word('b'))];
    const local = [rec(word('b'))];
    const plan = planSync(local, [{ kind: 'word', id: 'b', data: null }], hashesOf(before));
    expect(plan.push).toEqual([{ kind: 'word', id: 'a', data: null }]);
    expect(plan.apply).toEqual([{ kind: 'word', id: 'b', data: null }]);
  });

  it('keeps an edit over a delete from the other side', () => {
    const before = [rec(word('a'))];
    const local = [rec(word('a', { note: 'edited' }))];
    const plan = planSync(local, [{ kind: 'word', id: 'a', data: null }], hashesOf(before));
    expect(plan.apply).toEqual([]);
    expect(plan.push.map((r) => r.id)).toEqual(['a']);
  });

  it('merges a word changed on both sides, keeping the quiz answers of both', () => {
    const before = [rec(word('a'))];
    const local = [rec(word('a', { history: [{ at: 10, kind: 'meaning', correct: true }] }))];
    const remote = [rec(word('a', { note: 'n', lastLookedUp: 50, history: [{ at: 20, kind: 'lyric', correct: false }] }))];
    const plan = planSync(local, remote, hashesOf(before));
    const merged = JSON.parse(plan.apply[0].data!) as WordEntry;
    expect(merged.note).toBe('n');
    expect(merged.history!.map((e) => e.at)).toEqual([10, 20]);
    expect(plan.push.map((r) => r.id)).toEqual(['a']);
  });

  it('dedupes word history events and keeps the most recently used side', () => {
    const e = { at: 5, kind: 'meaning' as const, correct: true };
    const merged = mergeWords(word('a', { note: 'old', history: [e] }), word('a', { note: 'new', lastLookedUp: 9, history: [e] }));
    expect(merged.note).toBe('new');
    expect(merged.history).toHaveLength(1);
  });

  it('merges activity by day, keeping the larger count', () => {
    expect(mergeActivity({ d1: { saved: 3 }, d2: { answers: 1 } }, { d1: { saved: 5, answers: 2 } })).toEqual({
      d1: { saved: 5, answers: 2 },
      d2: { answers: 1 },
    });
  });
});

describe('Synced time stats', () => {
  it('syncs the usage keys', () => {
    expect(SYNCED_KEYS).toEqual(expect.arrayContaining(['usage_time', 'usage_languages']));
  });
  it('keeps the larger time for each day', () => {
    expect(mergeUsage({ '2026-12-09': 5, '2026-12-10': 1 }, { '2026-12-09': 3, '2026-12-08': 9 })).toEqual({ '2026-12-09': 5, '2026-12-10': 1, '2026-12-08': 9 });
  });
  it('keeps the larger time for each language and day', () => {
    const merged = mergeUsage({ d: { German: 5, French: 1 } }, { d: { German: 7, Spanish: 2 }, e: { German: 1 } });
    expect(merged).toEqual({ d: { German: 7, French: 1, Spanish: 2 }, e: { German: 1 } });
  });
  it('merges usage when both sides changed', () => {
    const r = mergeRecord({ kind: 'key', id: 'usage_time', data: '{"a":5}' }, { kind: 'key', id: 'usage_time', data: '{"a":9,"b":1}' });
    expect(JSON.parse(r.data!)).toEqual({ a: 9, b: 1 });
  });
});

describe('LYR-218 synced settings', () => {
  it('syncs the native languages, review skills, Spotify prefs and migration flags, but not the books list', () => {
    expect(SYNCED_KEYS).toEqual(
      expect.arrayContaining(['native_languages', 'review_skills', 'quiz_song_mode', 'spotify_bar_mode', 'spotify_bar_hidden', 'senses_migrated', 'case_twins_merged', 'book_settings'])
    );
    expect(SYNCED_KEYS).not.toContain('books');
    expect(SYNCED_KEYS).not.toContain('app_mode');
  });
});
