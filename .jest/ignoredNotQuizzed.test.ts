import type { WordEntry } from '../src/types';
import { setLineTypingEnv } from '../src/utils/lineTyping';
import { dueWords, extraPool, buildTypeItems, QUIZ_TYPES } from '../src/utils/reviewQuiz';

const now = new Date(2026, 11, 8, 12).getTime();
const word = (id: string, w: string): WordEntry => ({
  id, word: w, language: 'French', pronunciation: '',
  contexts: [{ context: `la ${w}`, definition: 'meaning', songId: 's1' }],
  lastLookedUp: 0,
});

describe('ignored words in review', () => {
  const a = word('1', 'chat');
  const b = word('2', 'chien');
  beforeAll(() => setLineTypingEnv({ isIgnored: (w, l) => w.toLowerCase() === 'chat' && l === 'French' }));
  afterAll(() => setLineTypingEnv({ isIgnored: () => false }));

  it('leaves ignored words out of the due words', () => {
    expect(dueWords([a, b], now, [a, b]).map((w) => w.id)).toEqual(['2']);
  });
  it('leaves them out of the extra pool', () => {
    expect(extraPool([a, b], new Set(), new Set(['French']), () => false, now).map((w) => w.id)).not.toContain('1');
  });
  it('leaves them out of per-type quizzes', () => {
    const items = buildTypeItems(QUIZ_TYPES[0], 'French', [a, b], []);
    expect(items.every((i) => i.entry.id !== '1')).toBe(true);
  });
});
