import { readFileSync } from 'fs';
import { openContextUid } from '../src/utils/openContext';

const a = { uid: 1 };
const b = { uid: 2 };
const fresh = { uid: 3, isNew: true };
const open = (cards: { uid: number; isNew?: boolean }[], opts: Partial<Parameters<typeof openContextUid>[2]> = {}) =>
  openContextUid(cards, cards, { openByDefault: true, ...opts });

// LYR-426: the open context card folds with an arrow in its bottom right corner
describe('openContextUid', () => {
  it('opens the only context, or the new or first of several', () => {
    expect(open([a])).toBe(1);
    expect(open([a, b])).toBe(1);
    expect(open([a, b, fresh])).toBe(3);
    expect(open([a, b], { openByDefault: false })).toBeUndefined();
    expect(open([])).toBeUndefined();
  });

  it('opens the looked-up card, until another is tapped', () => {
    expect(open([a, b], { anchorUid: 2 })).toBe(2);
    expect(open([a, b], { anchorUid: 2, openUid: 1 })).toBe(1);
    expect(open([a, b], { openByDefault: false, anchorUid: 2 })).toBe(2);
  });

  it('keeps a folded card folded, with no other opening instead', () => {
    expect(open([a], { foldedUid: 1 })).toBeUndefined();
    expect(open([a, b], { foldedUid: 1 })).toBeUndefined();
    expect(open([a, b], { openUid: 2, foldedUid: 2 })).toBeUndefined();
    expect(open([a, b], { anchorUid: 2, foldedUid: 2 })).toBeUndefined();
  });

  it('still opens another card, or a new one, after a fold', () => {
    expect(open([a, b], { openUid: 2 })).toBe(2);
    expect(open([a, fresh], { openUid: 3, foldedUid: 1 })).toBe(3);
  });

  it('opens on the remaining card when the open one is removed', () => {
    expect(open([a, b], { openUid: 9 })).toBe(1);
  });
});

describe('the arrow on the context card', () => {
  const card = readFileSync('src/components/WordSenseCard.tsx', 'utf8');

  it('is drawn open and folded, over the same corner', () => {
    expect(card.match(/^\s+\{arrow\}$/gm)).toHaveLength(2);
    expect(card).toMatch(/arrow: \{\s*position: 'absolute',\s*right: 8,\s*bottom: 8,/);
  });

  it('leaves the header its own tap, to open the song or book', () => {
    const header = card.slice(card.indexOf('const header = ('), card.indexOf('const toggle ='));
    expect(header).toContain('onPress: openSource');
    expect(header).not.toContain('onCollapse');
  });

  it('never covers the last row: the buttons, a folded meaning or a note keep clear of it', () => {
    expect(card).toMatch(/actionRow: \{[^}]*paddingHorizontal: ARROW_SIZE/);
    expect(card).toMatch(/foldedSummary: \{[^}]*paddingRight: ARROW_SIZE/);
    expect(card).toMatch(/foldedNote: \{[^}]*paddingRight: ARROW_SIZE/);
    expect(card).toContain('arrow && !hasActions && styles.bodyOverArrow');
  });
});
