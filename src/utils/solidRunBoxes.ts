export interface WordRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

// Boxes covering each run of neighboring highlighted words that sit on the same line. An entry of
// `words` is a word's rect when it's highlighted whole, otherwise undefined.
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
    if (open && last && Math.abs(rect.y - last.y) < last.height / 2 && rect.x >= last.x) {
      const left = open.x;
      const top = Math.min(open.y, rect.y);
      const bottom = Math.max(open.y + open.height, rect.y + rect.height);
      open.width = rect.x + rect.width - left;
      open.y = top;
      open.height = bottom - top;
    } else {
      open = { ...rect };
      boxes.push(open);
    }
    last = rect;
  });
  return boxes;
}

