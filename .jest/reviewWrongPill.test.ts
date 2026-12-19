import { readFileSync } from 'fs';

// LYR-167: Wrong once leaves the songs | Top #n split pill and gets a pill of its own on Don't count's line
import { formatEventDay, wrongNoteOf } from '../src/utils/wordHistory';

describe('Review word card Wrong once pill', () => {
  const review = readFileSync('src/components/ReviewSession.tsx', 'utf8');
  const standing = readFileSync('src/components/WordStanding.tsx', 'utf8');

  it('keeps the wrong answers out of the split pill', () => {
    expect(standing).toMatch(/const wrongNote = segmented \? null : wrongNoteOf\(entry\);/);
    expect(standing).not.toMatch(/key="wrong"/);
  });

  it('draws Wrong once as its own outlined pill', () => {
    expect(standing).toMatch(/export function WrongPill/);
    expect(standing).toMatch(/style=\{\[styles\.item, styles\.pill, styles\.wrongPill\]\}/);
    expect(standing).toMatch(/wrongPill: \{[^}]*borderColor: SEGMENT_LINE/);
  });

  it('puts it on Don\'t count\'s line, left of it, after the split pill', () => {
    expect(review).toMatch(/wrong=\{<WrongPill entry=\{current\} \/>\}/);
    expect(review).toMatch(/<View style=\{styles\.sideLine\}>\s*\{wrong\}\s*\{verdict\?\.side \? <View style=\{styles\.factsSide\}>/);
    // The line fills what the split pill leaves, so Don't count stays on the right with or without Wrong once
    expect(review).toMatch(/sideLine: \{ flexGrow: 1, flexDirection: 'row'/);
    expect(review).toMatch(/factsSide: \{ marginLeft: 'auto' \}/);
  });

  it('words the note as before', () => {
    const now = new Date(2026, 11, 19, 12).getTime();
    const yesterday = now - 24 * 3600 * 1000;
    expect(wrongNoteOf({ quiz: undefined }, now)).toBeNull();
    expect(wrongNoteOf({ quiz: { wrong: 0 } } as never, now)).toBeNull();
    expect(wrongNoteOf({ quiz: { wrong: 1, lastWrongAt: yesterday } } as never, now)).toBe(`Wrong once · ${formatEventDay(yesterday, now).toLowerCase()}`);
    expect(wrongNoteOf({ quiz: { wrong: 3 } } as never, now)).toBe('Wrong 3 times');
  });
});
