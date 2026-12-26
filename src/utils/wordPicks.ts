/**
 * The words picked in pick mode, and the words a finger is dragging over (LYR-330). They used to be state of
 * Learn and the reader, so each tap drew the whole screen again, and in a book every word on the page. Here
 * each drawn word listens for itself (components/PickInk), so a pick draws again only that word where it shows.
 */
export interface DraggedWords {
  /** The line, or the book's sentence (bookLineIndex) */
  line: number;
  /** The tokens of it, first and last */
  from: number;
  to: number;
}

export interface WordPicks<T> {
  /** Pick mode is on: a tap picks the word instead of opening it */
  isActive: () => boolean;
  start: () => void;
  /** Ends pick mode, with nothing picked */
  stop: () => void;
  has: (word: string) => boolean;
  size: () => number;
  values: () => T[];
  /** Picks a word, or lets it go when it's picked */
  toggle: (word: string, item: T) => void;
  /** Picks a word; one picked already stays as it is */
  add: (word: string, item: T) => void;
  clear: () => void;
  /**
   * Lets every word go but keeps them lit until settle, for words being set: they go straight from picked to their
   * new color, and more words can be picked meanwhile
   */
  release: () => void;
  settle: () => void;
  drag: (range: DraggedWords | null) => void;
  /** The range a finger is dragging over, when it covers this token */
  draggedAt: (line: number, token: number) => DraggedWords | null;
  /** Whether a word is drawn as picked or dragged over: the word itself, and which token of its line it is */
  isLit: (word: string, line: number, token: number) => boolean;
  /** The voice reading the page (LYR-419) is at this token of a line, or, with null, at no word */
  say: (word: { line: number; token: number } | null) => void;
  isSaid: (line: number, token: number) => boolean;
  /** Calls back when the word may be lit or not any more */
  onWord: (word: string, line: number, listener: () => void) => () => void;
  /** Calls back when the picked words change */
  onPicks: (listener: () => void) => () => void;
}

type Listeners = Set<() => void>;

function listen<K>(map: Map<K, Listeners>, key: K, listener: () => void): () => void {
  let set = map.get(key);
  if (!set) map.set(key, (set = new Set()));
  set.add(listener);
  return () => {
    set.delete(listener);
    if (!set.size && map.get(key) === set) map.delete(key);
  };
}

const call = (listeners: Listeners | undefined) => {
  // A copy: a word drawn again can stop listening while the others are called
  if (listeners) for (const listener of [...listeners]) listener();
};

/** Words are picked by their lower case, so every place a word comes up shows it picked */
export function createWordPicks<T>(): WordPicks<T> {
  let active = false;
  let picked = new Map<string, T>();
  /** Let go, still lit until the change made to them is drawn */
  let held: ReadonlySet<string> = new Set();
  let dragged: DraggedWords | null = null;
  let said: { line: number; token: number } | null = null;
  const byWord = new Map<string, Listeners>();
  const byLine = new Map<number, Listeners>();
  const onChange: Listeners = new Set();
  const redraw = (words: Iterable<string>) => {
    for (const word of words) call(byWord.get(word));
  };
  const changed = (words: Iterable<string>) => {
    redraw(words);
    call(onChange);
  };
  const settle = () => {
    if (!held.size) return;
    const before = held;
    held = new Set();
    redraw(before);
  };
  const clear = () => {
    if (!picked.size) return;
    const before = picked;
    picked = new Map();
    changed(before.keys());
  };
  const add = (word: string, item: T) => {
    const key = word.toLowerCase();
    if (picked.has(key)) return;
    picked.set(key, item);
    changed([key]);
  };
  return {
    isActive: () => active,
    start: () => {
      active = true;
    },
    stop: () => {
      active = false;
      settle();
      clear();
    },
    has: (word) => picked.has(word.toLowerCase()),
    size: () => picked.size,
    values: () => [...picked.values()],
    toggle: (word, item) => {
      const key = word.toLowerCase();
      if (picked.delete(key)) changed([key]);
      else add(word, item);
    },
    add,
    clear,
    release: () => {
      if (!picked.size) return;
      held = new Set([...held, ...picked.keys()]);
      picked = new Map();
      call(onChange);
    },
    settle,
    drag: (range) => {
      const before = dragged;
      if (before === range || (before && range && before.line === range.line && before.from === range.from && before.to === range.to)) return;
      dragged = range;
      if (before) call(byLine.get(before.line));
      if (range && range.line !== before?.line) call(byLine.get(range.line));
    },
    draggedAt: (line, token) => (dragged && dragged.line === line && token >= dragged.from && token <= dragged.to ? dragged : null),
    say: (word) => {
      const before = said;
      if (before === word || (before && word && before.line === word.line && before.token === word.token)) return;
      said = word;
      if (before) call(byLine.get(before.line));
      if (word && word.line !== before?.line) call(byLine.get(word.line));
    },
    isSaid: (line, token) => !!said && said.line === line && said.token === token,
    isLit: (word, line, token) =>
      (!!word && (picked.has(word) || held.has(word))) || (!!dragged && dragged.line === line && token >= dragged.from && token <= dragged.to),
    onWord: (word, line, listener) => {
      const offWord = word ? listen(byWord, word, listener) : undefined;
      const offLine = listen(byLine, line, listener);
      return () => {
        offWord?.();
        offLine();
      };
    },
    onPicks: (listener) => {
      onChange.add(listener);
      return () => {
        onChange.delete(listener);
      };
    },
  };
}
