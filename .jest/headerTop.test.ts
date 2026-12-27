import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';

const platform = vi.hoisted(() => ({ OS: 'ios' }));
vi.mock('react-native', () => ({ Platform: platform }));

import { headerTop } from '../src/utils/headerTop';

describe('headerTop', () => {
  it('starts just inside the inset of a notched or Dynamic Island iPhone', () => {
    platform.OS = 'ios';
    // X, 14, 12 mini, 15, 17
    for (const inset of [44, 47, 50, 59, 62]) expect(headerTop(inset)).toBe(inset - 4);
  });

  it('keeps the gap under other status bars', () => {
    platform.OS = 'ios';
    for (const inset of [0, 20, 24]) expect(headerTop(inset)).toBe(inset + 12);
    for (const os of ['android', 'web']) {
      platform.OS = os;
      expect(headerTop(48)).toBe(60);
      expect(headerTop(48, 0)).toBe(48);
    }
  });

  it('places every top header', () => {
    for (const file of ['components/ScreenWrapper', 'screens/WordLookupScreen', 'screens/WebScreen', 'components/VocabTest', 'components/BackToQuizPill']) {
      expect(readFileSync(`src/${file}.tsx`, 'utf8'), file).toContain('headerTop(');
    }
  });
});
