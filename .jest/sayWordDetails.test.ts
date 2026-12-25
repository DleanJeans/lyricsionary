import { readFileSync } from 'fs';
import { join } from 'path';
import { beforeEach, describe, expect, it } from 'vitest';
import type { WordEntry } from '../src/types';
import { sayLineEarn } from '../src/utils/sayLine';
import { sayWordIdle, wordSaidChanges } from '../src/utils/sayWord';
import { setSpeakingOff, skillPoints } from '../src/utils/skills';

const DAY = 24 * 60 * 60 * 1000;
const now = new Date(2026, 11, 25, 12).getTime();
const word = (extra: Partial<WordEntry> = {}) =>
  ({ id: 'w', word: 'hintereinander', language: 'German', pronunciation: 'x', contexts: [], ...extra }) as unknown as WordEntry;
const src = (file: string) => readFileSync(join(__dirname, '..', 'src', file), 'utf8');

beforeEach(() => setSpeakingOff([]));

describe('say the word from Word Details (LYR-375)', () => {
  it('ticks off Say the word even while Speaking is locked, then rests', () => {
    const before = word();
    const earn = sayLineEarn(before, now);
    expect(earn.earn).toBe('points');
    const { changes, type } = wordSaidChanges(before, now);
    expect(type).toBe('say-word');
    const after = { ...before, ...changes };
    expect(skillPoints(after, 'speaking')).toBe(earn.points);
    expect(sayLineEarn(after, now + 60_000).earn).toBe('resting');
    expect(wordSaidChanges(after, now + 2 * DAY).type).not.toBe('say-word');
  });

  it('says why a try earns nothing', () => {
    const earn = { earn: 'points' as const };
    expect(sayWordIdle(false, true, 'German', earn, now)).toBe('Tap the mic and say it');
    expect(sayWordIdle(false, false, 'German', { earn: 'none' }, now)).toBe('Save the word to earn Speaking points.');
    expect(sayWordIdle(false, true, 'German', { earn: 'resting', restsUntil: now + 3 * 60 * 60 * 1000 }, now)).toBe('Speaking is resting. Points again in 3 h.');
    setSpeakingOff(['German']);
    expect(sayWordIdle(false, true, 'German', { earn: 'none' }, now)).toContain('Speaking is off');
  });

  it('opens from a mic in the line under the word, inside Word Details rather than a Modal', () => {
    expect(src('components/WordDetailsLine.tsx')).toContain('accessibilityLabel="Say the word"');
    expect(src('screens/WordLookupScreen.tsx')).toContain('<SayWordSheet');
    expect(src('components/SayWordSheet.tsx')).not.toContain('<Modal');
  });
});

describe('play and the mic under the word on Android (LYR-375)', () => {
  it('keeps them side by side: one row that never wraps, and no stretching player', () => {
    expect(src('components/WordDetailsLine.tsx')).toContain('<View style={styles.buttons}>');
    expect(src('components/PronunciationAudio.tsx')).toContain("rowIconOnly: { flexWrap: 'nowrap' }");
    expect(src('components/AudioPlayer.tsx')).toContain('containerStyle={styles.player}');
  });
});
