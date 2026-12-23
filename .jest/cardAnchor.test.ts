import fs from 'fs';
import { anchorScroll, findAnchorBlock } from '../src/utils/cardAnchor';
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

  it('is aimed both by a tapped line word and by going back', () => {
    const screen = fs.readFileSync('src/screens/WordLookupScreen.tsx', 'utf8');
    expect(screen.match(/openOnto\(/g)).toHaveLength(2);
    expect(screen).toContain('{...cardAnchor.scrollProps}');
  });
});

describe('Word Details opens at the looked-up line\'s card (LYR-268)', () => {
  it('passes the line and each opening to the card anchor', () => {
    const screen = fs.readFileSync('src/screens/WordLookupScreen.tsx', 'utf8');
    expect(screen).toContain('scrollContentRef, startLine, opens');
    expect(screen).toContain('lyricsLine ? { context: lyricsLine, songId, bookId, occurrence: routeOccurrence } : undefined');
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
