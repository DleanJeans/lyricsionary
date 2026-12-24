export interface WordRect {
  x: number;
  y: number;
  width: number;
  height: number;
  // false for a highlighted piece of a word that doesn't reach that side of it, so it isn't joined across
  joinsLeft?: boolean;
  joinsRight?: boolean;
}

// The rect to highlight when only characters `from` to `to` of a word are, e.g. "fact" of "fact—".
// `piece` is where those characters are drawn inside the word's padded box. A piece reaching an edge of
// the word takes the word's padding there, so it joins the highlighted word next to it.
export function partWordRect(
  word: WordRect,
  piece: { x: number; width: number },
  from: number,
  to: number,
  length: number,
  padding: number,
): WordRect {
  const joinsLeft = from === 0;
  const joinsRight = to === length;
  const left = joinsLeft ? word.x : word.x + padding + piece.x;
  const right = joinsRight ? word.x + word.width : word.x + padding + piece.x + piece.width;
  return { x: left, y: word.y, width: right - left, height: word.height, joinsLeft, joinsRight };
}

// Boxes covering each run of neighboring highlighted words that sit on the same line. An entry of
// `words` is the rect of a word's highlight (partWordRect for a piece of it), undefined when it has none.
export function solidRunBoxes(words: (WordRect | undefined)[]): WordRect[] {
  const boxes: WordRect[] = [];
  let open: WordRect | null = null;
  let last: WordRect | undefined;
  words.forEach((rect) => {
    if (!rect) {
      open = null;
      last = undefined;
      return;
    }
    // A word that starts a new line, or sits left of the one before it, starts a new box
    if (open && last && rect.joinsLeft !== false && last.joinsRight !== false && Math.abs(rect.y - last.y) < last.height / 2 && rect.x >= last.x) {
      const left = open.x;
      const top = Math.min(open.y, rect.y);
      const bottom = Math.max(open.y + open.height, rect.y + rect.height);
      open.width = rect.x + rect.width - left;
      open.y = top;
      open.height = bottom - top;
    } else {
      open = { x: rect.x, y: rect.y, width: rect.width, height: rect.height };
      boxes.push(open);
    }
    last = rect;
  });
  return boxes;
}

