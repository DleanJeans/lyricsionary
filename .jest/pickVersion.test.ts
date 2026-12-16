import { pickVersionOf } from '../src/utils/reviewQuiz';

const quiz = { options: ['a', 'b', 'c', 'd'], answerIndex: 1 };
const base = { typeId: 'lyric-typed', typed: true, quiz } as any;

describe('pickVersionOf', () => {
  it('switches a typed gap quiz to its picked version, same quiz', () => {
    const p = pickVersionOf(base)!;
    expect(p.typeId).toBe('lyric');
    expect(p.typed).toBe(false);
    expect(p.quiz).toBe(quiz);
  });
  it('keeps the no-translation and listening variants', () => {
    expect(pickVersionOf({ ...base, typeId: 'lyric-typed-blind' })!.typeId).toBe('lyric-blind');
    expect(pickVersionOf({ ...base, typeId: 'lyric-listen-typed' })!.typeId).toBe('lyric-listen');
  });
  it('is null when there is nothing to pick from or it is another kind of quiz', () => {
    expect(pickVersionOf({ ...base, quiz: { options: ['a'], answerIndex: 0 } })).toBeNull();
    expect(pickVersionOf({ ...base, typeId: 'lyric-ipa' })).toBeNull();
    expect(pickVersionOf({ ...base, typeId: 'lyric' , typed: false })).toBeNull();
    expect(pickVersionOf({ ...base, speak: true })).toBeNull();
    expect(pickVersionOf({ ...base, lineTyping: {} })).toBeNull();
  });
});
