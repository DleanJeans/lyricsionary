import { quizAction, quizDataFrom, quizResultText, readyQuizFrom, readyQuizJson, responseKey, withLanguageFlag } from '../src/utils/wordQuizAnswer';
import { skillPoints, wordScore } from '../src/utils/skills';

const data = { wordId: 'w1', kind: 'meaning', typed: false, options: ['something', 'yourself', 'nothing'], answerIndex: 2 };

describe('word quiz notification answers', () => {
  it('reads the quiz from the background task, where Android leaves the data as a JSON string', () => {
    expect(quizDataFrom({ dataString: JSON.stringify(data) })).toEqual(data);
  });

  it('reads the quiz from the app listener, where the data is already parsed', () => {
    expect(quizDataFrom({ data })).toEqual(data);
  });

  it('gives null for content without a quiz', () => {
    expect(quizDataFrom({ data: {} })).toBeNull();
    expect(quizDataFrom({ dataString: 'nope' })).toBeNull();
    expect(quizDataFrom(undefined)).toBeNull();
  });

  it('tells option buttons and typed replies from a tap on the notification', () => {
    expect(quizAction({ actionIdentifier: 'option-2' })).toEqual({ option: 2 });
    expect(quizAction({ actionIdentifier: 'type', userText: 'nichts' })).toEqual({ typed: 'nichts' });
    expect(quizAction({ actionIdentifier: 'type' })).toBeNull();
    expect(quizAction({ actionIdentifier: 'expo.modules.notifications.actions.DEFAULT' })).toBeNull();
  });

  it('keys an answer by its notification, so the app and the background task count it once', () => {
    const response = { actionIdentifier: 'option-0', notification: { date: 123, request: { identifier: 'word-quiz', content: {} } } };
    expect(responseKey(response)).toBe(responseKey({ ...response, actionIdentifier: 'option-1' }));
    expect(responseKey(response)).not.toBe(responseKey({ ...response, notification: { ...response.notification, date: 456 } }));
  });
});

describe('word quiz notification result (LYR-25)', () => {
  const word = { language: 'German', contexts: [{ context: 'Wenn ich dich sehe' }] };
  const at = (types: Record<string, boolean>) => ({ ...word, quizTypes: Object.fromEntries(Object.entries(types).map(([id, correct]) => [id, { correct, at: 1 }])) });
  const pts = (w: ReturnType<typeof at>, s: 'meaning' | 'writing') => skillPoints(w, s) ?? 0;
  const sign = (n: number) => `${n < 0 ? '−' : '+'}${Math.abs(n)}`;

  it('puts the skill gained in the title and before → after in the body', () => {
    const before = at({});
    const after = at({ meaning: true });
    const text = quizResultText({ correct: true, answer: 'wenn means if', typeId: 'meaning', before, after });
    expect(text.title).toBe(`Correct · Meaning ${sign(pts(after, 'meaning') - pts(before, 'meaning'))}`);
    expect(text.body).toBe(`wenn means if\nMeaning ${pts(before, 'meaning')}% → ${pts(after, 'meaning')}% · word ${wordScore(before)}% → ${wordScore(after)}%`);
  });

  it('lists both skills a typed answer counts toward', () => {
    const before = at({ meaning: true });
    const after = at({ meaning: true, 'lyric-typed': true });
    const text = quizResultText({ correct: true, answer: 'Herz', typeId: 'lyric-typed', before, after });
    expect(text.title).toMatch(/^Correct · Meaning \+\d+, Writing \+\d+$/);
    expect(text.body).toContain(`Writing ${pts(before, 'writing')}% → ${pts(after, 'writing')}%`);
  });

  it('shows a loss on a wrong answer that takes a tick away', () => {
    const before = at({ meaning: true, lyric: true });
    const after = at({ meaning: true, lyric: false });
    const text = quizResultText({ correct: false, answer: 'wenn means if', typeId: 'lyric', before, after });
    expect(text.title).toBe(`Not quite · Meaning ${sign(pts(after, 'meaning') - pts(before, 'meaning'))}`);
    expect(text.title).toContain('−');
    expect(text.body).toContain(`Meaning ${pts(before, 'meaning')}% → ${pts(after, 'meaning')}%`);
  });

  it('says why a tested skill did not move', () => {
    const full = at({ meaning: true, lyric: true });
    expect(quizResultText({ correct: true, answer: 'Sonne means sun', typeId: 'meaning', before: full, after: full })).toEqual({
      title: 'Correct',
      body: `Sonne means sun\nMeaning ${pts(full, 'meaning')}% · easy quizzes stop at 50`,
    });
    expect(quizResultText({ correct: false, answer: 'x', typeId: 'meaning', before: at({}), after: at({ meaning: false }) }).body).toBe('x\nMeaning 0% · no change');
  });
});

describe('the quiz kept ready for Next quiz (LYR-25)', () => {
  const quiz = { title: 'Quick word', body: 'What does "wenn" mean?', categoryIdentifier: 'word-quiz-now-w1', data };

  it('round-trips a ready quiz so Next quiz can send it without choosing one', () => {
    expect(readyQuizFrom(readyQuizJson(quiz as never))).toEqual(quiz);
  });

  it('says nothing is due when the last answer found none', () => {
    expect(readyQuizFrom(readyQuizJson(null))).toBe('none');
  });

  it('gives null when nothing was saved or it is broken, so one is chosen then', () => {
    expect(readyQuizFrom(null)).toBeNull();
    expect(readyQuizFrom('{oops')).toBeNull();
    expect(readyQuizFrom(JSON.stringify({ title: 'x' }))).toBeNull();
  });

  it('leads the notification title with the language flag of the word', () => {
    expect(withLanguageFlag('Quick word', 'German')).toBe('🇩🇪 Quick word');
    expect(withLanguageFlag('Quick word', 'de')).toBe('🇩🇪 Quick word');
    expect(withLanguageFlag('Quick word', undefined)).toBe('Quick word');
    const before = { id: 'w', word: 'hat', language: 'German', meaningScore: 35 } as never;
    const after = { id: 'w', word: 'hat', language: 'German', meaningScore: 50 } as never;
    expect(quizResultText({ language: 'German', correct: true, answer: 'x', typeId: 'meaning', before, after }).title.startsWith('🇩🇪 Correct')).toBe(true);
  });
});
