/** The full screen Word Editor's tab, which is pulled up over the screen it was opened from (LYR-544) */
export const PULL_UP_ROUTE = 'WordLookup';

export interface PullUp {
  /** The Word Editor's route and the screen under it, both drawn while it moves */
  editor: string;
  under: string;
  /** Going up, else back down */
  up: boolean;
}

type Route = { key: string; name: string };

/** What moves when the shown tab changes from `from` to `to`: the Word Editor, up or down, else nothing */
export function pullUpBetween(from: Route, to: Route): PullUp | null {
  if (from.key === to.key) return null;
  if (to.name === PULL_UP_ROUTE) return { editor: to.key, under: from.key, up: true };
  if (from.name === PULL_UP_ROUTE) return { editor: from.key, under: to.key, up: false };
  return null;
}

/** The layers of the two screens while one moves over the other; the Word Editor is the one on top */
export function raisedLayers(pull: PullUp): Record<string, number> {
  return { [pull.under]: 0, [pull.editor]: 1 };
}
