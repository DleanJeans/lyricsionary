import { isWordIgnored, makeIgnoredWordChecker } from '../src/store/useStore';

vi.mock('@react-native-async-storage/async-storage', async () => ({
  default: (await vi.importActual<any>('@react-native-async-storage/async-storage/jest/async-storage-mock')).default,
}));
// uuid ships ES modules only, which Jest doesn't transform
vi.mock('uuid', () => ({ v4: () => 'id' }));

describe('makeIgnoredWordChecker', () => {
  const ignoredWords = [
    { word: 'la', language: 'French' },
    { word: 'oh', language: 'English' },
  ];

  it('answers like isWordIgnored', () => {
    const isIgnored = makeIgnoredWordChecker(ignoredWords);
    for (const [word, language] of [['La', 'French'], ['la', 'Spanish'], ['oh', 'English'], ['ohh', 'English']]) {
      expect(isIgnored(word, language)).toBe(isWordIgnored(ignoredWords, word, language));
    }
    expect(isIgnored('LA', 'French')).toBe(true);
    expect(isIgnored('la', 'Spanish')).toBe(false);
  });
});
