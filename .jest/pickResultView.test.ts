import { readFileSync } from 'fs';
import { pickResultOptions } from '../src/utils/pickResult';

const word = (w: string, definition: string, language = 'Italian') =>
  ({ id: w, word: w, language, contexts: [{ definition }], definitions: [] } as any);

describe('pick quiz result in Review (LYR-132)', () => {
  const words = [word('un', 'a, an'), word('una', 'a; an'), word('ancora', 'still')];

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

  it('Review always keeps the options through the answer, with no Compact version or switch', () => {
    const src = readFileSync('src/components/ReviewSession.tsx', 'utf8');
    expect(src).toMatch(/^\s*keepOptions$/m);
    // The shared compact outline button styles (LYR-183, used by LYR-201's hints) aren't a Compact pick view
    expect(src).not.toMatch(/(?<!ui\.outline(?:Button)?)Compact|PickOptionChips|PickViewSwitch|usePickResultView/);
    expect(src.indexOf('top: (')).toBeLessThan(src.indexOf('<AnsweredWordCard entry={current}'));
    expect(readFileSync('src/store/useStore.ts', 'utf8')).not.toMatch(/pickResultView/);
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
    // The IPA sits at the right of the word's line: the option for a word option, the note under a meaning option
    const body = src.slice(src.indexOf('<View style={styles.optionBody}>'));
    expect(body).toMatch(/\{result\?\.ipa && kind !== 'meaning' \? ipaText\(result\.ipa\) : null\}/);
    expect(body).toMatch(/\{result\.ipa && kind === 'meaning' \? ipaText\(result\.ipa\) : null\}/);
    expect(body.indexOf("kind !== 'meaning'")).toBeLessThan(body.indexOf('styles.optionNote'));
    expect(body.indexOf("kind === 'meaning'")).toBeGreaterThan(body.indexOf('styles.optionNote'));
    // Side by side when they fit; a long word wraps the IPA onto its own line instead of squeezing itself
    expect(src).toMatch(/optionIpaRow: \{\s*flexDirection: 'row',\s*flexWrap: 'wrap',\s*justifyContent: 'space-between'/);
    expect(src).toMatch(/optionTextStacked: \{[^}]*flexShrink: 0,[^}]*maxWidth: '100%'/);
  });
});

// LYR-163: the tick no longer takes a column of its own, which pushed a meaning option's IPA (on the word's line under it) left
describe('kept pick option tick', () => {
  const src = readFileSync('src/components/WordQuiz.tsx', 'utf8');

  it('sits over the corner once grown, with only the first line making room for it', () => {
    expect(src).toMatch(/<View style=\{grown && \[styles\.optionTick, isWide && styles\.optionTickWide\]\}>/);
    expect(src).toMatch(/optionTick: \{\s*position: 'absolute',/);
    expect(src).toMatch(/<View style=\{\[styles\.optionIpaRow, grown && state !== 'other' && styles\.optionTickRoom\]\}>/);
    // The note line (a meaning option's word and its IPA) has no room kept for it
    const note = src.slice(src.indexOf('{result?.note ? ('), src.indexOf('styles.optionNote'));
    expect(note).not.toContain('optionTickRoom');
  });
});

// LYR-163: once answered, the word card and the line's context come first and the kept options sit at the bottom
describe('Review answer order', () => {
  it('puts the line card in the top part, above the options', () => {
    const src = readFileSync('src/components/ReviewSession.tsx', 'utf8');
    const answered = src.slice(src.indexOf('renderAnswered={(current, correct, verdict) => ({'));
    const top = answered.indexOf('top: (');
    expect(answered.indexOf('<AnsweredWordCard')).toBeGreaterThan(top);
    expect(answered.indexOf('style={styles.lineCard}')).toBeGreaterThan(answered.indexOf('<AnsweredWordCard'));
    expect(answered.slice(0, answered.indexOf('style={styles.lineCard}'))).not.toContain('bottom: (');
  });
});
