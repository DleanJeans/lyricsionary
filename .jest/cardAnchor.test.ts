import fs from 'fs';
import { anchorScroll, findAnchorBlock, foldedScroll, isNearTop, START_OFFSET } from '../src/utils/cardAnchor';
import { openWordDetails, useEmbeddedLookup } from '../src/navigation/embeddedLookup';

describe('keeping a context card in place across a lookup (LYR-259)', () => {
  it('scrolls so the card sits where it was', () => {
    expect(anchorScroll(500, 120, 700)).toEqual({ spacer: 0, scrollY: 380, minHeight: 1080 });
  });

  it('makes room above a card with less over it than before', () => {
    expect(anchorScroll(300, 450, 700)).toEqual({ spacer: 150, scrollY: 0, minHeight: 700 });
  });

  it('keeps a card that was scrolled partly off the top there', () => {
    expect(anchorScroll(300, -40, 700)).toEqual({ spacer: 0, scrollY: 340, minHeight: 1040 });
  });

  it('finds the card of the same line, preferring the same word of it', () => {
    const blocks = [
      { uid: 1, context: 'other line', songId: 's' },
      { uid: 2, context: 'la la land', songId: 's', occurrence: 1 },
      { uid: 3, context: 'la la land', songId: 's', occurrence: 2 },
    ];
    const anchor = { context: 'la la land', songId: 's', offset: 0 };
    expect(findAnchorBlock(blocks, { ...anchor, occurrence: 2 })?.uid).toBe(3);
    expect(findAnchorBlock(blocks, { ...anchor, occurrence: 3 })?.uid).toBe(2);
    expect(findAnchorBlock(blocks, { ...anchor, songId: 'x' })).toBeUndefined();
  });

  it('is aimed by a tapped line word', () => {
    const screen = fs.readFileSync('src/screens/WordLookupScreen.tsx', 'utf8');
    expect(screen.match(/openOnto\(/g)).toHaveLength(1);
    expect(screen).toContain('anchor={cardAnchor}');
    expect(fs.readFileSync('src/components/CardPage.tsx', 'utf8')).toContain('{...anchor.scrollProps}');
  });
});

describe('Word Details opens at the looked-up line\'s card (LYR-268)', () => {
  it('passes the line and each opening to the card anchor', () => {
    const screen = fs.readFileSync('src/screens/WordLookupScreen.tsx', 'utf8');
    expect(screen).toContain('scrollContentRef, startLine, opens');
    expect(screen).toContain('lyricsLine ? { context: lyricsLine, songId, bookId, occurrence: routeOccurrence } : undefined');
  });

  it('keeps what loads above a card near the top in view (LYR-401)', () => {
    expect(isNearTop(START_OFFSET, 700)).toBe(true);
    expect(isNearTop(400, 700)).toBe(false);
    // The card moves down with the row that loaded, so the page isn't scrolled
    expect(anchorScroll(START_OFFSET + 40, START_OFFSET + 40, 700).scrollY).toBe(0);
    const hook = fs.readFileSync('src/hooks/useCardAnchor.ts', 'utf8');
    expect(hook).toContain('if (held.nearTop && near) held.anchor');
  });

  it('counts every opening, in the panel or as a screen', () => {
    useEmbeddedLookup.setState({ hosted: null, opens: 0 });
    openWordDetails({ word: 'a' });
    useEmbeddedLookup.setState({ hosted: 'Words' });
    openWordDetails({ word: 'a' });
    expect(useEmbeddedLookup.getState().opens).toBe(2);
    useEmbeddedLookup.setState({ hosted: null, params: null });
  });
});

describe('where the page goes once a card is folded (LYR-629)', () => {
  it('stays when the card starts in view and the page is still long enough', () => {
    expect(foldedScroll(500, 400, 1200, 700)).toBe(400);
  });

  it('goes up to a card that starts above the screen', () => {
    expect(foldedScroll(500, 900, 2000, 700)).toBe(500 - START_OFFSET);
  });

  it('shows what is above the cards when the page got too short to scroll that far', () => {
    expect(foldedScroll(190, 180, 420, 700)).toBe(0);
    expect(foldedScroll(500, 480, 1000, 700)).toBe(300);
  });

  it('leaves blank room on top out of view, and never scrolls down', () => {
    expect(foldedScroll(190, 180, 420, 700, 40)).toBe(40);
    expect(foldedScroll(190, 20, 420, 700, 40)).toBe(20);
  });
});
