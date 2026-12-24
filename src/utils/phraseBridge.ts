// The width of the gap between two words of a justified phrase (LYR-351), so its underline can cross it: the
// words report where they were laid out in their paragraph, by line and token

export type BridgeRect = { x: number; y: number; width: number; height: number };

const rects = new Map<string, BridgeRect>();
const listeners = new Set<() => void>();
const keyOf = (line: number, token: number) => `${line}:${token}`;

export function reportWordRect(line: number, token: number, rect: BridgeRect): void {
  rects.set(keyOf(line, token), rect);
  listeners.forEach((listener) => listener());
}

export function onWordRects(listener: () => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

/** 0 until both words are laid out, or when the second one wrapped to the next row */
export function bridgeWidth(line: number, from: number, to: number): number {
  const a = rects.get(keyOf(line, from));
  const b = rects.get(keyOf(line, to));
  if (!a || !b || Math.abs(a.y + a.height - (b.y + b.height)) > a.height / 2) return 0;
  return Math.max(0, b.x - a.x - a.width);
}
