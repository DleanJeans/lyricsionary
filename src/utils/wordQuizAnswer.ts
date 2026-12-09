import type { QuizKind } from './wordQuiz';

/** What a word quiz notification carries to be answered later, without the app having to find its quiz again */
export interface QuizData {
  wordId: string;
  kind: QuizKind;
  typed: boolean;
  /** The quiz type it was asked as, which the answer ticks off */
  typeId?: string;
  options: string[];
  answerIndex: number;
}

export const TYPE_ACTION = 'type';
export const OPTION_ACTION = 'option-';

/** The bits of a notification response the answer needs, from the app's listener or the background task */
export interface QuizResponse {
  actionIdentifier: string;
  userText?: string;
  notification: {
    date: number;
    request: { identifier: string; content: { data?: unknown; dataString?: string } };
  };
}

/**
 * The quiz's data from a notification's content. The background task gets the raw content from
 * Android, where the data is still a JSON string (dataString), while the app's listener gets it parsed.
 */
export function quizDataFrom(content: { data?: unknown; dataString?: string } | undefined): QuizData | null {
  if (!content) return null;
  let data: unknown = content.data;
  if ((!data || typeof data !== 'object' || !('wordId' in data)) && typeof content.dataString === 'string') {
    try {
      data = JSON.parse(content.dataString);
    } catch {
      return null;
    }
  }
  if (!data || typeof data !== 'object' || typeof (data as QuizData).wordId !== 'string') return null;
  return data as QuizData;
}

/** A button or reply that answers the quiz, or null for a tap on the notification itself */
export function quizAction(response: Pick<QuizResponse, 'actionIdentifier' | 'userText'>): { option: number } | { typed: string } | null {
  const action = response.actionIdentifier;
  if (action.startsWith(OPTION_ACTION)) {
    const option = Number(action.slice(OPTION_ACTION.length));
    return Number.isInteger(option) ? { option } : null;
  }
  if (action === TYPE_ACTION && typeof response.userText === 'string') return { typed: response.userText };
  return null;
}

/** Tells one answer apart from another, so the app and the background task don't both count it */
export function responseKey(response: QuizResponse): string {
  return `${response.notification.request.identifier}:${response.notification.date}`;
}
