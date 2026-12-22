import { describe, expect, it } from 'vitest';
import { lineDisplaySettings, type LineDisplaySettings } from '../src/utils/books/readSettings';

const make = (on: boolean): LineDisplaySettings => ({
  showIpa: on, showIpaBrackets: on, showEmoji: on, showMeaning: on, showMasteryLevelColors: on,
  quietKnownWords: on, highlightNewWords: on, wideWordSpacing: on, annotationGap: on ? 3 : 0,
});

describe('context card line display settings (LYR-226)', () => {
  it('follows Book settings for a book line', () => {
    expect(lineDisplaySettings(true, make(true), make(false))).toEqual(make(false));
  });
  it('follows Learn settings for a song line', () => {
    expect(lineDisplaySettings(false, make(true), make(false))).toEqual(make(true));
    expect(lineDisplaySettings(undefined, make(true), make(false))).toEqual(make(true));
  });
});
