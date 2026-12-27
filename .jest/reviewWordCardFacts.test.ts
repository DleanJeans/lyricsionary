import { readFileSync } from 'fs';

// LYR-163: the songs and Top #n pills move into Review's word card, left of Don't count, as one pill split by lines
describe('Review word card facts pill', () => {
  const review = readFileSync('src/components/ReviewSession.tsx', 'utf8');
  const standing = readFileSync('src/components/WordStanding.tsx', 'utf8');

  it('draws the facts inside the word card, before Don\'t count, and not under the answer', () => {
    expect(review).toMatch(/facts=\{<WordFacts entry=\{current\} onLookUpWord=\{onCloseReview\} guardOpen=\{guardPeek\} segmented \/>\}/);
    expect(review).toMatch(/\{facts \? <View style=\{styles\.factsBox\}>\{facts\}<\/View> : null\}\s*\{wrong \|\| verdict\?\.side \?/);
    expect(review).toMatch(/\n\s*hideFacts\n/);
    const quiz = readFileSync('src/components/WordQuiz.tsx', 'utf8');
    expect(quiz).toMatch(/\{!hideFacts && \(\s*<Reveal delay=\{REVEAL\.facts\}>\s*<WordFacts/);
  });

  it('puts the segments in one bordered pill with a line between each two', () => {
    expect(standing).toMatch(/<View style=\{\[styles\.pill, styles\.segmented/);
    expect(standing).toMatch(/parts\.flatMap\(\(part, i\) => \(i \? \[<View key=\{`line-\$\{i\}`\} style=\{styles\.segmentLine\} \/>, part\] : \[part\]\)\)/);
    // The songs segment drops its own border
    expect(standing).toMatch(/<WordFrequencyPill entry=\{entry\} onLookUpWord=\{onLookUpWord\} guardOpen=\{guardOpen\} pill segment=\{segmented\} \/>/);
    expect(readFileSync('src/components/WordFrequency.tsx', 'utf8')).toMatch(/pill && segment && styles\.segment/);
  });

  it('leaves no line before Top #n when the word has no songs segment', () => {
    expect(standing).toMatch(/before=\{hasSentences \? <WordFrequencyPill/);
  });
});

describe('Review word card facts pill contrast', () => {
  it('draws its outline and lines lighter than the card-coloured border', async () => {
    const src = readFileSync('src/components/WordStanding.tsx', 'utf8');
    expect(src).toMatch(/segmented: \{[^}]*borderColor: SEGMENT_LINE/);
    expect(src).toMatch(/segmentLine: \{[^}]*backgroundColor: SEGMENT_LINE/);
    expect(src).toMatch(/SEGMENT_LINE = 'rgba\(255, 255, 255, 0\.22\)'/);
  });
});

describe('Facts pills while the words are still counted', () => {
  it('say Loading instead of being empty, in the split pill and the separate ones', () => {
    const src = readFileSync('src/components/WordStanding.tsx', 'utf8');
    expect(src.match(/>Loading<\/Text>/g)).toHaveLength(3);
    expect(src).not.toMatch(/<Text style=\{[^}]*\}[^>]*> <\/Text>/);
  });
});
