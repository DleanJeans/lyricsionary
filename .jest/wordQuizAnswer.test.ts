import { quizAction, quizDataFrom, responseKey } from '../src/utils/wordQuizAnswer';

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
