import { affectedEntries, ENTRIES } from '../scripts/press/affected';
import { seed } from '../scripts/press/seed';

const files: Record<string, string> = {
  'src/screens/A.tsx': "import Shared from '../components/Shared';\nimport OnlyA from '../components/OnlyA';",
  'src/screens/B.tsx': "import Shared from '../components/Shared';",
  'src/components/Shared.tsx': '',
  'src/components/OnlyA.tsx': "const later = () => import('../utils/lazy');",
  'src/utils/lazy.ts': '',
};
const graph = { read: (f: string) => files[f], exists: (f: string) => f in files, entries: { a: ['src/screens/A.tsx'], b: ['src/screens/B.tsx'] } };

describe('press-buttons: the screens a change can touch', () => {
  it('follows imports to the screens that use a file', () => {
    expect(affectedEntries(['src/utils/lazy.ts'], graph)).toEqual(['a']);
    expect(affectedEntries(['src/components/Shared.tsx'], graph)).toEqual(['a', 'b']);
  });

  it('presses everything for a file no screen imports, and nothing for docs and tests', () => {
    expect(affectedEntries(['App.tsx'], graph)).toEqual(['a', 'b']);
    expect(affectedEntries(['docs/workflow.md', '.jest/x.test.ts', 'e2e/android/run.py'], graph)).toEqual([]);
  });

  it('starts every entry from a file that exists', () => {
    expect(affectedEntries(['src/screens/WordsScreen.tsx'])).toContain('words');
    for (const name of Object.keys(ENTRIES)) expect(ENTRIES[name as keyof typeof ENTRIES].length).toBeGreaterThan(0);
  });

  it('has made-up data for streaks: words answered today', () => {
    const now = Date.now();
    const words = JSON.parse(seed(now).storage['@lyricsionary_words']);
    expect(words.some((w: { history: { at: number }[] }) => w.history.some((h) => now - h.at < 3600e3))).toBe(true);
  });
});
