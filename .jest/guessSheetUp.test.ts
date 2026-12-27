import { readFileSync } from 'fs';
import { join } from 'path';

const src = (path: string) => readFileSync(join(__dirname, '..', 'src', path), 'utf8');

describe('the word card while it asks to guess a meaning (LYR-537)', () => {
  it('is pulled all the way up in songs and books', () => {
    expect(src('screens/LearnScreen.tsx')).toContain('pulledUp={guess.pending && !dictationPanel && !sayLinePanel && !gapPanel}');
    expect(src('screens/ReadScreen.tsx')).toContain('pulledUp={guess.pending}');
  });

  it('goes to its biggest when the guess starts, also on the first and the next word', () => {
    const sheet = src('components/WordSheet.tsx');
    expect(sheet).toContain('const opensAt = pulledUp ? biggest : restingHeight;');
    expect(sheet).toContain('if (pulledUp) settleTo(biggest);');
    expect(sheet.match(/settleTo\(opensAt\)/g)).toHaveLength(2);
  });
});

describe('Skip on the phone\'s guess (LYR-537)', () => {
  it('leaves the quiz without answering it', () => {
    const hook = src('hooks/useMeaningGuess.ts');
    expect(hook).toContain('skipped !== tap');
    expect(hook).toContain('const skip = () => setSkipped(tap);');
    expect(src('components/MeaningGuess.tsx')).toContain('const skipQuiz = onOpenEditor ?? onSkip;');
  });

  it('is given to the card in songs, where the meaning quiz stays off too, and in books', () => {
    const learn = src('screens/LearnScreen.tsx');
    expect(learn).toMatch(/onSkip=\{isWide \? undefined : \(\) => \{[^}]*\n\s*setAnsweredMeanings[^\n]*\n\s*guess\.skip\(\);/);
    const read = src('screens/ReadScreen.tsx');
    expect(read).toMatch(/onSkip=\{isWide \? undefined : \(\) => \{\n\s*guess\.skip\(\);/);
    // Skip opens Look Up, where the meaning is
    for (const screen of [learn, read]) expect(screen).toMatch(/guess\.skip\(\);\n[^\n]*\n\s*openWordDetails\(\{/);
  });
});

describe('Skip beside Pick from 4 (LYR-537)', () => {
  it('shares its row, short, with the quiz and while the word is looked up', () => {
    const quiz = src('components/MeaningGuess.tsx');
    expect(quiz).toContain('{skipQuiz && <SkipButton onPress={skipQuiz} short />}');
    expect(quiz).toContain('<SkipButton onPress={onSkip} short />');
    expect(quiz).toContain('{skipQuiz && (picking || !canPick) && (');
  });

  it('makes way, animated, while an answer is typed, though not for a filled-in word', () => {
    const quiz = src('components/MeaningGuess.tsx');
    expect(quiz).toContain('const answering = !!typed.trim() && typed !== meaningPrefill(entry);');
    expect(quiz).toContain('<Collapse open={!answering}>');
    expect(quiz).toContain('<Collapse open={picking || !answering}>');
    // Centred when its row is taller than its text
    expect(quiz).toContain("alignContent: 'center'");
  });
});

describe('the guess turning into its result (LYR-537)', () => {
  it('glides: the phone sheet, the result and the reader popover', () => {
    expect(src('components/WordSheet.tsx')).toContain('natural.value = shown.current ? withTiming(naturalRef.current');
    expect(src('components/MeaningGuess.tsx')).toContain('entering={fadeAfter}');
    expect(src('components/WordDetailsPopover.tsx')).toContain('resizing && styles.resizing');
  });
});

describe('the sheet over the reader\'s header (LYR-537)', () => {
  const zIndexes = (path: string) => [...src(path).matchAll(/zIndex: (\d+)/g)].map((m) => +m[1]);

  it('draws above the header and the corner buttons, which have their own zIndex', () => {
    const sheet = Math.max(...zIndexes('components/WordSheet.tsx'));
    expect(src('screens/ReadScreen.tsx')).toContain('header: { gap: 8, marginBottom: 12, zIndex: 10 }');
    expect(sheet).toBeGreaterThan(20);
    // Write mode still covers it in Learn
    expect(+src('screens/LearnScreen.tsx').match(/writePane: \{[^}]*zIndex: (\d+)/)![1]).toBeGreaterThan(sheet);
  });
});

describe('the guess\'s pieces moving into its result (LYR-537)', () => {
  const quiz = src('components/MeaningGuess.tsx');
  const flight = src('components/GuessFlight.tsx');

  it('notes where they are before every answer, typed or picked', () => {
    expect(quiz).toContain('await captureAnswer(boxRef.current, typedRef.current);');
    expect(quiz).toContain('await captureAnswer(optionRefs.current[picked], optionRefs.current[picked]);');
  });

  it('moves the box, the word, the button and the Meaning row', () => {
    expect(quiz).toContain('piece="box"');
    expect(quiz).toContain("piece={isNamed || typedShown ? 'word' : undefined}");
    expect(quiz).toContain('<Morph piece="button"');
    expect(src('components/WordCard.tsx')).toContain('<Morph piece="button"');
    expect(src('components/WordQuiz.tsx')).toContain("piece={flight && skill === 'meaning' ? 'meaning' : undefined}");
    expect(src('components/WordQuiz.tsx')).toContain("piece={flight && skill === 'meaning' ? 'bar' : undefined}");
  });

  it('shakes and strikes a wrong word, and puts another right word in the box as typed (LYR-570)', () => {
    expect(quiz).toContain('<Struck style={styles.struck}>{result.given}</Struck>');
    expect(quiz).toContain('const typedShown = right && !!result.given && !isNamed;');
    expect(quiz).toContain('{typedShown ? result.given : shownGuess(');
    expect(flight).toContain('<Fly piece="word" shake');
  });

  it('stays put with reduced motion, and Check is as thin as Look up', () => {
    expect(flight).toContain('!reduced');
    expect(quiz).toContain("checkText: { color: Colors.white, fontWeight: '600'");
  });
});
