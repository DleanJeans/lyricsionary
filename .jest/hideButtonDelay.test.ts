import { clampHideButtonDelay, HIDE_BUTTON_DELAY_DEFAULT, readBookSettings } from '../src/utils/books/readSettings';

const learn: any = { fontSize: 18, showEmoji: true, showMeaning: true, showIpa: true, showIpaBrackets: true, wideWordSpacing: false, annotationGap: 0, highlightNewWords: true, quietKnownWords: false, showMasteryLevelColors: true, autoPlayAudio: false };

describe('corner button fade delay (LYR-234)', () => {
  it('defaults to 1.5s and clamps to 0.5-5s in half-second steps', () => {
    expect(readBookSettings(null, learn).hideButtonDelay).toBe(HIDE_BUTTON_DELAY_DEFAULT);
    expect(clampHideButtonDelay(0)).toBe(0.5);
    expect(clampHideButtonDelay(9)).toBe(5);
    expect(clampHideButtonDelay(1.7)).toBe(1.5);
  });
  it('keeps a saved delay and fixes an out of range one', () => {
    expect(readBookSettings(JSON.stringify({ hideButtonDelay: 3 }), learn).hideButtonDelay).toBe(3);
    expect(readBookSettings(JSON.stringify({ hideButtonDelay: 99 }), learn).hideButtonDelay).toBe(5);
  });
});
