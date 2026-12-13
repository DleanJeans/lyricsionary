import { checkTypedAnswer, typedAnswerBox } from '../src/utils/wordQuiz';

// LYR-1: a right typed answer was marked Wrong while the answer card showed the right text, as Check
// read the box before its last letter had landed
describe('typed answer box (LYR-1)', () => {
  const cases = [
    { word: 'mer', line: 'Dévale en torrent vers la mer' },
    { word: 'senza', line: 'Sono un giardino senza fiori' },
  ];

  it.each(cases)('counts "$word" typed in full as right', ({ word }) => {
    expect(checkTypedAnswer(word, word)).toBe('right');
  });

  it.each(cases)('checks "$word" with the last letter that landed after Check was pressed', ({ word }) => {
    const box = typedAnswerBox();
    // Typed up to the last letter when Check was pressed
    box.change(word.slice(0, -1));
    const check = () => box.check(word);
    // The last letter (or the keyboard's composed word) arrives before the check runs
    box.change(word);
    expect(check()).toEqual({ text: word, result: 'right' });
  });

  it('shows the text that was checked: a change after the check is ignored', () => {
    const box = typedAnswerBox();
    box.change('senz');
    expect(box.check('senza').result).toBe('wrong');
    expect(box.change('senza')).toBe(false);
    expect(box.text).toBe('senz');
  });

  it('locks on giving up, and a restored answered quiz starts locked', () => {
    const box = typedAnswerBox('me');
    expect(box.lock()).toBe('me');
    expect(box.change('mer')).toBe(false);
    const restored = typedAnswerBox('mer', true);
    expect(restored.change('m')).toBe(false);
    expect(restored.text).toBe('mer');
  });
});
