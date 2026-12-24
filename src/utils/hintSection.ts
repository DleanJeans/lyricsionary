import { QUIZ_HINT_COST, skillType, TYPE_POINTS } from './skills';

export type QuizHint = 'reveal' | 'highlight' | 'audio';

/** What the label over the quiz hints says a hint costs (LYR-136): "−15 points", or "−25 points" on a refresh */
export type HintCost = { kind: 'lose'; points: number } | { kind: 'refresh'; points: number } | null;

export const hintCost = ({ costs, refreshing }: { costs: boolean; refreshing: boolean }): HintCost =>
  !costs ? null : refreshing ? { kind: 'refresh', points: TYPE_POINTS } : { kind: 'lose', points: QUIZ_HINT_COST };

/** A hint's segment text; the section label says "Hints", so the segments only say what they do */
export const hintSegmentLabel = (hint: QuizHint): string =>
  hint === 'audio' ? 'Hear it' : hint === 'reveal' ? 'Show translation' : 'Highlight meaning';

export const PICK_SEGMENT_LABEL = 'Pick from 4';

/** Screen reader text for the label */
export const hintCostLabel = (cost: HintCost): string =>
  !cost ? 'Hints' : cost.kind === 'refresh' ? `Hints. Costs this quiz type its ${cost.points} points` : `Hints. This answer earns ${cost.points} points less`;

/** A typed quiz that counts toward Writing: its hints are priced one by one (LYR-291) */
export const isWritingQuiz = (quiz: { typeId?: string; typed?: boolean; speak?: boolean }): boolean =>
  !!quiz.typed && !quiz.speak && !!skillType(quiz.typeId)?.skills.includes('writing');

/**
 * The hints that count against the answer. In a writing quiz, showing the hidden translation is free
 * (LYR-291); switching to Pick from 4 is always a hint.
 */
export const paidHints = (hints: number, { writing, translationHidden, pickSwitched }: { writing: boolean; translationHidden: boolean; pickSwitched: boolean }): number => {
  const paid = writing && translationHidden && hints > 0 ? hints - 1 : hints;
  return pickSwitched ? Math.max(1, paid) : paid;
};

/** What one segment of a writing quiz's hints costs, shown beside its text; 0 shows nothing */
export const writingHintCost = (hint: QuizHint | 'pick', { costs, refreshing }: { costs: boolean; refreshing: boolean }): number =>
  !costs || hint === 'reveal' || hint === 'audio' ? 0 : hint === 'pick' || refreshing ? TYPE_POINTS : QUIZ_HINT_COST;

/** The Easy type a Hard writing quiz turns into once its translation is shown (LYR-291); the same type otherwise */
export const easedTypeId = (typeId: string | undefined, shown: boolean): string | undefined => (shown && typeId === 'lyric-typed-blind' ? 'lyric-typed' : typeId);
