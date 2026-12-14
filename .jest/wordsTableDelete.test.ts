import { describe, expect, it } from 'vitest';
import { usesSwipeDelete } from '../src/utils/wordsTable';

describe('usesSwipeDelete', () => {
  it('drops swipe only for web table rows', () => {
    expect(usesSwipeDelete(true, 'web')).toBe(false);
    expect(usesSwipeDelete(false, 'web')).toBe(true);
    expect(usesSwipeDelete(true, 'android')).toBe(true);
    expect(usesSwipeDelete(false, 'ios')).toBe(true);
  });
});
