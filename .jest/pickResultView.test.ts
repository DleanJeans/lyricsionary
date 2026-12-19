import { readFileSync } from 'fs';
import { pickResultOptions, resolvePickResultView } from '../src/utils/pickResult';

const word = (w: string, definition: string, language = 'Italian') =>
  ({ id: w, word: w, language, contexts: [{ definition }], definitions: [] } as any);

describe('pick quiz result in Review (LYR-132)', () => {
  const words = [word('un', 'a, an'), word('una', 'a; an'), word('ancora', 'still')];

  it('starts compact on phones and with meanings on web, then keeps the chosen view', () => {
    expect(resolvePickResultView('auto', 'android')).toBe('compact');
    expect(resolvePickResultView('auto', 'web')).toBe('meanings');
    expect(resolvePickResultView('compact', 'web')).toBe('compact');
    expect(resolvePickResultView('meanings', 'android')).toBe('meanings');
  });

  it('keeps all options in order, marking the answer and a wrong pick, with word meanings', () => {
    const options = pickResultOptions(["un'", 'un', "l'", 'una'], 1, 3, 'lyric', { word: 'un', language: 'Italian' }, words);
    expect(options.map((o) => o.state)).toEqual(['other', 'right', 'other', 'wrong']);
    expect(options[3]).toEqual({ text: 'una', state: 'wrong', note: 'a' });
    expect(options[0].note).toBeUndefined();
  });

  it('notes the word each meaning option belongs to', () => {
    const options = pickResultOptions(['still', 'a, an'], 1, 0, 'meaning', { word: 'un', language: 'Italian' }, words);
    expect(options[0]).toEqual({ text: 'still', state: 'wrong', note: 'ancora' });
    expect(options[1].note).toBe('un');
  });

  it('Review keeps the options through the answer, with the word card above and the Compact switch below (LYR-163)', () => {
    const src = readFileSync('src/components/ReviewSession.tsx', 'utf8');
    expect(src).not.toMatch(/PickOptionsGrid/);
    expect(src).toMatch(/keepOptions=\{keepOptions\}/);
    expect(src).toMatch(/const keepOptions = usePickResultView\(\) === 'meanings'/);
    // The word card on top, the switch at the start of the part below the options
    expect(src.indexOf('top: (')).toBeLessThan(src.indexOf('<AnsweredWordCard entry={current}'));
    expect(src.indexOf('bottom: (')).toBeLessThan(src.indexOf('<PickViewSwitch view="meanings" />'));
    expect(src).toMatch(/<PickOptionChips options=\{chips\}/);
  });
});

// LYR-163: the question's options stay mounted once answered and grow into their meanings and IPA
describe('kept pick options in Review', () => {
  const words = [
    { ...word('un', 'a, an'), pronunciation: '/un/' },
    { ...word('una', 'a; an'), contexts: [{ definition: 'a; an', ipa: '[ˈuna]' }] },
    word('ancora', 'still'),
  ];

  it('gives each option the IPA of its word, without slashes', () => {
    const options = pickResultOptions(["un'", 'un', "l'", 'una'], 1, 3, 'lyric', { word: 'un', language: 'Italian' }, words);
    expect(options.map((o) => o.ipa)).toEqual([undefined, 'un', undefined, 'ˈuna']);
  });

  it('gives a meaning option the IPA of the word it belongs to', () => {
    const options = pickResultOptions(['a; an', 'a, an', 'still'], 1, 0, 'meaning', { word: 'un', language: 'Italian' }, words);
    expect(options[0].ipa).toBe('ˈuna');
    expect(options[1].ipa).toBe('un');
    expect(options[2].ipa).toBeUndefined();
  });

  it('draws the options once, between the answer\'s top and bottom, growing with a layout transition', () => {
    const src = readFileSync('src/components/WordQuiz.tsx', 'utf8');
    // One return for the question and its answer, so the options aren't remounted
    expect(src).not.toMatch(/if \(answered && renderAnswered\) \{/);
    const top = src.indexOf('{answeredView ? parts!.top');
    const grid = src.indexOf('{optionGrid}');
    const bottom = src.indexOf('{parts!.bottom}');
    expect(top).toBeGreaterThan(0);
    expect(grid).toBeGreaterThan(top);
    expect(bottom).toBeGreaterThan(grid);
    expect(src).toMatch(/LinearTransition\.duration\(GROW_MS\)/);
    // Meaning and IPA fade in as the option grows; no pop
    expect(src).toMatch(/entering=\{fadeIn\} style=\{styles\.optionIpaBox\}/);
    expect(src).toMatch(/<Text style=\{styles\.optionNote\}/);
    expect(src).toMatch(/textAlign: 'right'/);
  });
});

describe('pick result switch', () => {
  it('shows the Meanings button as just its icon', () => {
    const src = readFileSync('src/components/PickResultOptions.tsx', 'utf8');
    expect(src).not.toMatch(/'Meanings'\}<\/Text>/);
    expect(src).toMatch(/toMeanings \? null : <Text/);
  });
});
