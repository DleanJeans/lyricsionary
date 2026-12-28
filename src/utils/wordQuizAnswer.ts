import type { QuizKind } from './wordQuiz';
import { getFlagForLanguage } from '../constants/languages';
import { SKILL_NAMES, SKILLS, skillScores, skillType, wordScore, type SkillWord } from './skills';

/** What a word quiz notification carries to be answered later, without the app having to find its quiz again */
export interface QuizData {
  wordId: string;
  kind: QuizKind;
  typed: boolean;
  /** The quiz type it was asked as, which the answer ticks off */
  typeId?: string;
  options: string[];
  answerIndex: number;
  /** The profile whose word it is (LYR-602), so it's never counted in another. Missing on ones sent before profiles */
  profile?: string;
}

export const TYPE_ACTION = 'type';
export const OPTION_ACTION = 'option-';
/** The result notification's button that sends another quiz right away */
export const NEXT_ACTION = 'next-quiz';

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

const signed = (n: number) => `${n < 0 ? '−' : '+'}${Math.abs(n)}`;

/**
 * The result notification's text after a quiz answered from a notification: the title says right or
 * wrong and what each tested skill gained or lost ("Correct · Meaning +25"), so it shows collapsed;
 * the body has the answer, then each tested skill before → after (or why it didn't move, as the
 * in-app result says) and the word's score when it changed.
 */
/** A notification title led by the flag of the word's language, or as is when it has none */
export function withLanguageFlag(title: string, language: string | undefined): string {
  return language ? `${getFlagForLanguage(language)} ${title}` : title;
}

export function quizResultText(args: { language?: string; correct: boolean; answer: string; typeId: string | undefined; before: SkillWord; after: SkillWord }): { title: string; body: string } {
  const { correct, answer, typeId, before, after, language } = args;
  const type = skillType(typeId);
  const was = skillScores(before);
  const now = skillScores(after);
  // The skills the quiz type counts toward, plus any other that moved
  const skills = SKILLS.filter((s) => (now[s] ?? 0) !== (was[s] ?? 0) || (!!type?.skills.includes(s) && (s in now || s in was)));
  const stayed = (points: number) =>
    type?.version === 'easy' && points >= 50 ? 'easy quizzes stop at 50' : type?.version === 'hard' && correct ? 'one hard answer counts a day' : 'no change';
  const moved = skills.filter((s) => (now[s] ?? 0) !== (was[s] ?? 0));
  const verdict = correct ? 'Correct' : 'Not quite';
  const plain = moved.length ? `${verdict} · ${moved.map((s) => `${SKILL_NAMES[s]} ${signed((now[s] ?? 0) - (was[s] ?? 0))}`).join(', ')}` : verdict;
  const title = withLanguageFlag(plain, language);
  const lines = skills.map((s) => {
    const a = was[s] ?? 0;
    const b = now[s] ?? 0;
    return a === b ? `${SKILL_NAMES[s]} ${b}% · ${stayed(b)}` : `${SKILL_NAMES[s]} ${a}% → ${b}%`;
  });
  const scoreBefore = wordScore(before);
  const scoreAfter = wordScore(after);
  if (scoreBefore !== scoreAfter) lines.push(`word ${scoreBefore}% → ${scoreAfter}%`);
  return { title, body: lines.length ? `${answer}\n${lines.join(' · ')}` : answer };
}

/** A quiz chosen ahead, ready for the result's Next quiz button to send at once */
export interface ReadyQuiz {
  title: string;
  body: string;
  categoryIdentifier: string;
  data: QuizData;
}

/** What's saved for Next quiz: the quiz, or "none" when nothing was due */
export const readyQuizJson = (quiz: ReadyQuiz | null): string => (quiz ? JSON.stringify(quiz) : 'none');

/** The saved quiz Next quiz sends, 'none' when nothing was due, or null when none was saved (choose one then) */
export function readyQuizFrom(saved: string | null): ReadyQuiz | 'none' | null {
  if (saved === 'none') return 'none';
  if (!saved) return null;
  try {
    const quiz = JSON.parse(saved) as ReadyQuiz;
    return quiz && typeof quiz.body === 'string' && typeof quiz.categoryIdentifier === 'string' && quizDataFrom({ data: quiz.data }) ? quiz : null;
  } catch {
    return null;
  }
}
