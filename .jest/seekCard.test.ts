import { readFileSync } from 'fs';
import { join } from 'path';
import { describe, expect, it } from 'vitest';
import { seekTarget } from '../src/utils/musicSources';

const read = (f: string) => readFileSync(join(__dirname, '..', 'src', f), 'utf8');

describe('seeking on the now-playing card (LYR-678)', () => {
  it('turns a point of the bar into a moment of the song, kept within it', () => {
    expect(seekTarget(50, 200, 180_000)).toBe(45_000);
    expect(seekTarget(-10, 200, 180_000)).toBe(0);
    expect(seekTarget(260, 200, 180_000)).toBe(180_000);
  });

  it('seeks the player and holds off polls that still tell the old spot', () => {
    const src = read('components/SpotifyNowPlaying.tsx');
    expect(src).toContain('await seekMusic(positionMs)');
    expect(src).toContain('asked >= changedAt.current + SETTLE_MS');
  });

  it('keeps the touch from the card and the sidebar swipe', () => {
    const src = read('components/SeekProgress.tsx');
    expect(src).toContain('beforeSidebar(');
    expect(src).toContain('onStartShouldSetResponder');
    expect(src).toContain('stopPropagation');
  });
});
