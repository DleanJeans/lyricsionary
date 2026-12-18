import { TYPE_POINTS } from './skills';

export type QuizHint = 'reveal' | 'highlight' | 'audio';

/** What the label over the quiz hints says a hint costs (LYR-136): "+25" struck through and "+0 points", or "−25 points" on a refresh */
export type HintCost = { kind: 'lose'; points: number } | { kind: 'refresh'; points: number } | null;

export const hintCost = ({ costs, refreshing }: { costs: boolean; refreshing: boolean }): HintCost =>
  !costs ? null : refreshing ? { kind: 'refresh', points: TYPE_POINTS } : { kind: 'lose', points: TYPE_POINTS };

/** A hint's segment text; the section label says "Hints", so the segments only say what they do */
export const hintSegmentLabel = (hint: QuizHint): string =>
  hint === 'audio' ? 'Hear it' : hint === 'reveal' ? 'Show translation' : 'Highlight meaning';

export const PICK_SEGMENT_LABEL = 'Pick from 4';

/** Screen reader text for the label */
export const hintCostLabel = (cost: HintCost): string =>
  !cost ? 'Hints' : cost.kind === 'refresh' ? `Hints. Costs this quiz type its ${cost.points} points` : `Hints. This answer earns 0 points instead of ${cost.points}`;
