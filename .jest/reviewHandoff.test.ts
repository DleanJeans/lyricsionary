import fs from 'node:fs';
import path from 'node:path';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { WordEntry } from '../src/types';

vi.mock('@react-native-async-storage/async-storage', () => {
  const store = new Map<string, string>();
  return {
    __esModule: true,
    default: {
      setItem: async (k: string, v: string) => void store.set(k, v),
      getItem: async (k: string) => store.get(k) ?? null,
      removeItem: async (k: string) => void store.delete(k),
    },
  };
});
const navigate = vi.fn();
vi.mock('../src/navigation/navigationRef', () => ({ navigationRef: { isReady: () => true, getRootState: () => ({ routeNames: ['Tabs'] }), navigate: (...a: unknown[]) => navigate(...a) } }));
const words: WordEntry[] = [
  { id: 'a', word: 'che', language: 'Italian' } as WordEntry,
  { id: 'b', word: 'non', language: 'Italian' } as WordEntry,
];
vi.mock('../src/store/useStore', () => ({ useStore: { getState: () => ({ words, songs: [] }) } }));

import { onPersist } from '../src/services/storageWrites';
import { docId, hashText, mergeReviewProgress, planSync, SYNCED_KEYS, type SyncRecord } from '../src/services/sync/records';
import { clearReviewProgress, loadReviewState, reviewSnapshot, reviewWritesDone, saveReviewProgress, NO_PAST } from '../src/utils/reviewProgress';
import { endReview, getHostedReview, startReview } from '../src/navigation/reviewHost';
import { takeOverSyncedReview } from '../src/navigation/reviewHandoff';
import type { ReviewItem } from '../src/utils/reviewQuiz';

const KEY = '@lyricsionary_review_progress';
const review = (ids: string[], results: boolean[], savedAt: number) => ({ ids, types: ids.map(() => null), results, partials: {}, done: results.length, savedAt });
// The quiz on screen when the other device stopped, kept whole, so it comes back as it was
const shownQuiz = (id: string) => ({ entryId: id, kind: 'meaning', typeId: 'meaning', quiz: { options: ['how', 'not', 'two', 'that'], answerIndex: 1 } });
const keyRec = (data: object | null): SyncRecord => ({ kind: 'key', id: 'review_progress', data: data === null ? null : JSON.stringify(data) });
const read = async () => JSON.parse((await AsyncStorage.getItem(KEY))!);
const src = (file: string) => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');

afterEach(async () => {
  endReview();
  await reviewWritesDone();
  await AsyncStorage.removeItem(KEY);
  navigate.mockClear();
});

describe('LYR-204: an unfinished review syncs between mobile and web', () => {
  it('syncs the review left half way with the other synced keys', () => {
    expect(SYNCED_KEYS).toContain('review_progress');
  });

  it('keeps the device that got further with the same review, even if the other saved it later', () => {
    const phone = review(['c', 'd'], [true, true, false], 1_000);
    const web = review(['a', 'b', 'c', 'd'], [true], 2_000);
    expect(mergeReviewProgress(web, phone)).toBe('remote');
    expect(mergeReviewProgress(phone, web)).toBe('local');
  });

  it('keeps the one that moved last when the two devices hold different reviews', () => {
    expect(mergeReviewProgress(review(['x'], [true, true, true], 1_000), review(['y', 'z'], [], 2_000))).toBe('remote');
    expect(mergeReviewProgress(review(['x'], [], 3_000), review(['y', 'z'], [true], 2_000))).toBe('local');
  });

  it('a sync takes the review that got further when both devices changed it since the last sync', () => {
    const before = keyRec(review(['a', 'b', 'c'], [], 500));
    const lastHashes = { [docId('key', 'review_progress')]: hashText(before.data) };
    const mine = keyRec(review(['b', 'c'], [true], 2_000));
    const theirs = keyRec(review(['c'], [true, false], 1_500));
    const plan = planSync([mine], [theirs], lastHashes);
    expect(plan.apply).toEqual([theirs]);
    expect(plan.push).toEqual([]);
  });

  it('a review finished on one device is taken away on the other', () => {
    const before = keyRec(review(['a'], [true], 500));
    const plan = planSync([before], [keyRec(null)], { [docId('key', 'review_progress')]: hashText(before.data) });
    expect(plan.apply).toEqual([keyRec(null)]);
  });

  it('saving the same review again keeps its time, so a reload does not count as moving it on', async () => {
    const changed: string[] = [];
    const stop = onPersist((k) => changed.push(k));
    const snap = reviewSnapshot([{ entry: words[0] }, { entry: words[1] }] as ReviewItem[], [true], {}, 1, NO_PAST);
    saveReviewProgress(snap);
    await reviewWritesDone();
    const first = await read();
    await new Promise((r) => setTimeout(r, 5));
    saveReviewProgress(JSON.parse(JSON.stringify(snap)));
    await reviewWritesDone();
    expect((await read()).savedAt).toBe(first.savedAt);
    expect(changed.filter((k) => k === KEY)).toHaveLength(1);
    saveReviewProgress(reviewSnapshot([{ entry: words[0] }, { entry: words[1] }] as ReviewItem[], [true, false], {}, 2, NO_PAST));
    clearReviewProgress();
    await reviewWritesDone();
    expect(changed.filter((k) => k === KEY)).toHaveLength(3);
    expect(await AsyncStorage.getItem(KEY)).toBeNull();
    stop();
  });

  it("carries on another device's review here, from the word it stopped at, without leaving the screen showing", async () => {
    await AsyncStorage.setItem(KEY, JSON.stringify({ ...review(['b'], [true, false], Date.now()), current: shownQuiz('b') }));
    startReview({ dueItems: [] });
    navigate.mockClear();
    const setup = vi.fn(() => null);
    await takeOverSyncedReview({ kind: 'came' }, { setup, beforeReady: vi.fn() });
    const hosted = getHostedReview()!;
    expect(hosted.dueItems.map((i) => i.entry.id)).toEqual(['b']);
    expect(hosted.past?.results).toEqual([true, false]);
    expect(hosted.resume).toBe(true);
    expect(hosted.dueItems[0].quiz.options).toEqual(['how', 'not', 'two', 'that']);
    expect(navigate).not.toHaveBeenCalled();
  });

  it('hands the review to the launch when the screens are not up yet', async () => {
    await AsyncStorage.setItem(KEY, JSON.stringify({ ...review(['a', 'b'], [], Date.now()), current: shownQuiz('a') }));
    const beforeReady = vi.fn();
    await takeOverSyncedReview({ kind: 'came' }, { setup: () => null, beforeReady, isReady: () => false });
    expect(beforeReady).toHaveBeenCalledWith(expect.objectContaining({ past: { results: [], partials: {}, languages: undefined } }));
    expect(getHostedReview()).toBeNull();
  });

  it('closes the review here when it was finished on the other device, going back to the setup', async () => {
    startReview({ dueItems: [], resume: true, setup: () => ({ dueItems: [], dueTotals: { Italian: 3 } }) });
    await takeOverSyncedReview({ kind: 'gone', wasLive: true }, { setup: () => null, beforeReady: vi.fn() });
    expect(getHostedReview()?.dueTotals).toEqual({ Italian: 3 });
    expect(getHostedReview()?.resume).toBeUndefined();
  });

  it('leaves a review alone when what went was an old one that could no longer be carried on', async () => {
    startReview({ dueItems: [] });
    const key = getHostedReview()!.key;
    await takeOverSyncedReview({ kind: 'gone', wasLive: false }, { setup: () => null, beforeReady: vi.fn() });
    expect(getHostedReview()?.key).toBe(key);
  });

  it('looks for a review moved on the other device when coming back to the app soon after a sync', () => {
    const sync = src('src/services/sync/cloudSync.ts');
    expect(sync).toMatch(/if \(appState === 'active'\) void lookForReviewElsewhere\(\);/);
    expect(sync).toMatch(/window\.addEventListener\('focus', \(\) => void lookForReviewElsewhere\(\)\)/);
    expect(src('App.tsx')).toMatch(/onSyncedReview\(\(change\) => void takeOverSyncedReview\(change/);
  });

  it('loads what was saved last, after the saves still being written', async () => {
    saveReviewProgress(reviewSnapshot([{ entry: words[0] }, { entry: words[1] }] as ReviewItem[], [], {}, 0, NO_PAST));
    expect((await loadReviewState())?.ids).toEqual(['a', 'b']);
  });
});
