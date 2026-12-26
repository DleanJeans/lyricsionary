import { describe, expect, it } from 'vitest';
import { newWordsOnPage } from '../src/utils/books/newWords';
import { panelKept } from '../src/utils/books/splitView';
import { readBookSettings } from '../src/utils/books/readSettings';

describe('keep right panel open (LYR-473)', () => {
  it('is off until turned on, and kept once saved', () => {
    expect(readBookSettings(null, {} as any).keepPanel).toBe(false);
    expect(readBookSettings(JSON.stringify({ keepPanel: true }), {} as any).keepPanel).toBe(true);
  });

  it('stays only on wide screens, where two columns do not already fill the side', () => {
    expect(panelKept({ keep: true, isWide: true, layout: 'single' })).toBe(true);
    expect(panelKept({ keep: true, isWide: true, layout: 'columns' })).toBe(false);
    expect(panelKept({ keep: true, isWide: false, layout: 'single' })).toBe(false);
    expect(panelKept({ keep: false, isWide: true, layout: 'single' })).toBe(false);
  });

  it("lists the page's new words once each, in reading order, with elisions split", () => {
    const words = newWordsOnPage(
      [['Hors champ.'], ["Le phare et l'océan.", 'Le vent, 12 fois.'], ['Plus tard.']],
      { from: 1, to: 1 },
      'French',
      (w) => w.toLowerCase() === 'le',
      (w) => w === 'et',
    );
    expect(words.map((w) => w.word)).toEqual(['phare', 'océan', 'vent', 'fois']);
    expect(words[2]).toMatchObject({ paragraph: 1, sentence: 1 });
  });
});
