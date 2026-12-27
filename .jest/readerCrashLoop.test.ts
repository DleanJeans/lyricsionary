import { readFileSync } from 'node:fs';
import { useLastTexts } from '../src/store/useLastTexts';

// LYR-535: the reader crashed on a kept "New words" list giving way to the version's column, and the app
// kept reopening that book
const read = (file: string) => readFileSync(file, 'utf8');

describe('a side panel with no word', () => {
  it('leaves the Word Editor with an empty word, never an undefined one', () => {
    const editor = read('src/screens/WordLookupScreen.tsx');
    expect(editor).toContain("useState(word ?? '')");
    expect(editor).toContain("setDisplayWord(word ?? '')");
  });

  it("is not given the Word Editor by the reader's right side", () => {
    expect(read('src/screens/ReadScreen.tsx')).toMatch(/\) : lookupParams \? \(\s*\/\/[^\n]*\n\s*wordEditor\s*\) : null;/);
  });
});

describe('the way out of a page that keeps crashing', () => {
  it('forgets the text opened last, so the app no longer starts on it', async () => {
    useLastTexts.setState({ texts: [{ kind: 'book', id: 'broken', at: 2 }, { kind: 'song', id: 'fine', at: 1 }] });
    await useLastTexts.getState().forgetLatest();
    expect(useLastTexts.getState().texts).toEqual([{ kind: 'song', id: 'fine', at: 1 }]);
  });

  it('is on the crash screen', () => {
    const guard = read('src/components/CrashGuard.tsx');
    expect(guard).toContain('forgetLatest()');
    expect(guard).toContain("window.location.assign('/library')");
  });
});
