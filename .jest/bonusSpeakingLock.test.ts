export {};
declare const require: (path: string) => any;
declare const __dirname: string;
const { readFileSync } = require('fs');
const { join } = require('path');

const read = (file: string) => readFileSync(join(__dirname, '../src', file), 'utf8');
const review = read('components/ReviewSession.tsx');
const row = read('components/SayItRow.tsx');

// LYR-576: while Bonus Speaking is open, nothing that shows the IPA opens on a tap
describe('Bonus Speaking lock', () => {
  it('counts a skipped bonus as no longer open, so the IPA shows again', () => {
    expect(review).toMatch(/const sayItOpen = !!sayIt && !sayIt\.said && !sayIt\.skipped;/);
    expect(read('utils/sayLine.ts')).toMatch(/skipped\?: boolean;/);
  });

  it('holds back the word, Look up, the line card, its open icon, the songs pill and held options', () => {
    expect(review).toMatch(/lookUpRef\.current = \(\) => guardPeek\(\(\) => onLookUp\(entry, line, songId, songName\)\)/);
    expect(review).toMatch(/onLookUp=\{\(\) => guardPeek\(/);
    expect(review).toMatch(/<WordFacts entry=\{current\} onLookUpWord=\{onCloseReview\} guardOpen=\{guardPeek\}/);
    expect(review).toMatch(/guardOpen=\{guardPeek\}\n\s+missedNote/);
    // The line card and its open-in-song icon both open the song only through the guard
    const answered = review.slice(review.indexOf('renderAnswered={(current, correct, verdict)'), review.indexOf('/** A whole line typed'));
    const songOpens = answered.match(/openSongAtLine\(/g) ?? [];
    const guarded = answered.match(/guardPeek\(\(\) => \{\s+onCloseReview\('song'\);\s+openSongAtLine\(/g) ?? [];
    expect(songOpens.length).toBe(2);
    expect(guarded.length).toBe(2);
    expect(read('components/WordFrequency.tsx')).toMatch(/guardOpen \? guardOpen\(\(\) => setOpen\(true\)\) : setOpen\(true\)/);
    expect(read('components/WordQuiz.tsx')).toMatch(/guardOpen \? guardOpen\(\(\) => openOption\(word, index\)\) : openOption\(word, index\)/);
  });

  it('opens what was tapped once the bonus is skipped', () => {
    expect(review).toMatch(/const skipBonus = \(\) => \{\s+setSayIt\(\(was\) => \(was \? \{ \.\.\.was, skipped: true \} : was\)\);\s+const open = heldOpen\.current;\s+heldOpen\.current = null;\s+open\?\.\(\);/);
    expect(row).toMatch(/Skip bonus and open/);
    expect(row).toMatch(/Bonus Speaking skipped/);
  });

  it('scrolls the say-it row into view when something locked is tapped', () => {
    expect(review).toMatch(/onLockedTap=\{\(\) => below\.current\?\.toBottomIfMore\(\)\}/);
    expect(review).toMatch(/setLockedTaps\(\(n\) => n \+ 1\);\s+onLockedTap\?\.\(\);/);
  });

  it('shakes the row sideways only, never stretching it', () => {
    expect(row).toMatch(/translateX: shift\.value/);
    expect(row).not.toMatch(/scale/);
  });
});
