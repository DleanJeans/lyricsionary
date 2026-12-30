import { readFileSync } from 'fs';
import { join } from 'path';
import { describe, expect, it } from 'vitest';
import { enterReplays, replayTarget, spaceReplays } from '../src/utils/replayKeys';

const read = (file: string) => readFileSync(join(__dirname, '../src/components', file), 'utf8');
const enter = { key: 'Enter', typing: false, modified: false, onButton: false, unanswered: true, repeat: false, used: false };

describe('listening quiz replay keys (LYR-648)', () => {
  it('Space replays anywhere but a text box', () => {
    expect(spaceReplays({ key: ' ', typing: false, modified: false })).toBe(true);
    expect(spaceReplays({ key: ' ', typing: true, modified: false })).toBe(false);
    expect(spaceReplays({ key: ' ', typing: false, modified: true })).toBe(false);
    expect(spaceReplays({ key: 'a', typing: false, modified: false })).toBe(false);
  });

  it('Enter replays only while nothing is answered and nothing else used it', () => {
    expect(enterReplays(enter)).toBe(true);
    for (const change of [{ unanswered: false }, { typing: true }, { onButton: true }, { used: true }, { repeat: true }]) {
      expect(enterReplays({ ...enter, ...change })).toBe(false);
    }
  });

  it("goes to the screen's quiz over the sidebar's", () => {
    const side = { place: 'side' as const };
    const old = { place: 'main' as const };
    const top = { place: 'main' as const };
    expect(replayTarget([old, top, side])).toBe(top);
    expect(replayTarget([side])).toBe(side);
    expect(replayTarget([])).toBeUndefined();
  });

  it('every listening quiz takes the keys', () => {
    expect(read('ReviewSession.tsx')).toContain('replayKeys="main"');
    expect(read('LineQuizMode.tsx')).toContain('replayKeys="main"');
    expect(read('QuickQuiz.tsx')).toContain('replayKeys="side"');
    expect(read('LineTypingQuiz.tsx')).toContain('useReplayKeys');
    expect(read('WordQuiz.tsx')).toContain('listenQuiz && selected === null ? replayListening()');
  });
});
