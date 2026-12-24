import { readFileSync } from 'fs';
import { join } from 'path';

const src = (file: string) => readFileSync(join(__dirname, '..', 'src', file), 'utf8');

describe('Book mode word tap (LYR-213)', () => {
  it('Word Details goes back to the reader, not Learn, for a word tapped in a book', () => {
    const lookup = src('screens/WordLookupScreen.tsx');
    const backs = lookup.match(/opened\.source === 'Learn' && opened\.bookId\) \{\s*navigation\.navigate\('Read', \{ bookId: opened\.bookId \}\)/g) ?? [];
    // the header's Back, which hardware back runs too (.jest/wordDetailsAndroidBack.test.ts)
    expect(backs).toHaveLength(1);
  });

  it('the narrow reader shows the word sheet and only opens Word Details from its Look up button', () => {
    const read = src('screens/ReadScreen.tsx');
    expect(read).toContain('<WordSheet');
    expect(read).toContain('if (!isWide) {');
    expect(src('components/NewWordCard.tsx')).toContain('...book,');
    expect(src('components/WordCard.tsx')).toContain('...book,');
  });
});

describe('Book contexts in Look Up (LYR-213)', () => {
  it('a book context shows the book and author in the card header, and the reader reuses the Learn word card', () => {
    expect(src('components/WordSenseList.tsx')).toContain('book?.author');
    expect(src('screens/ReadScreen.tsx')).toContain('<TappedWordCard');
    expect(src('screens/LearnScreen.tsx')).toContain('<TappedWordCard');
  });
});

describe('Header marquee and icon (LYR-213)', () => {
  it('a book context shows a book icon, and the marquee slides on the native driver', () => {
    expect(src('components/WordSenseCard.tsx')).toContain("fromBook ? 'book'");
    const marquee = src('components/MarqueeRow.tsx');
    expect(marquee).toContain('useNativeDriver: true');
    expect(marquee).not.toContain('useNativeDriver: false');
    expect(marquee).toContain('onContentSizeChange');
  });
});

describe('Chapter under a book context (LYR-213)', () => {
  it('the card shows the chapter title under the sentence', () => {
    expect(src('components/WordSenseCard.tsx')).toContain('chapterTitle');
    expect(src('components/WordSenseList.tsx')).toContain('chapterOf(book, block)');
  });
});

describe('Word card skill bars (LYR-213)', () => {
  it('the word card opens the same skill bars as Word Details, not the % buttons', () => {
    const card = src('components/WordCard.tsx');
    expect(card).toContain('<WordSkillBars');
    expect(card).not.toContain('<MasteryLevelSelector');
    expect(src('components/WordSkills.tsx')).toContain('<WordSkillBars entry={entry}');
  });
});

describe('Book drag to select a phrase (LYR-222)', () => {
  it('a drag across words gives the phrase and which time it comes up', async () => {
    const { bookDraggedPhrase } = await import('../src/utils/books/dragPhrase');
    const text = 'He gave up, then gave up again';
    const words = ['He', ' ', 'gave', ' ', 'up,', ' ', 'then', ' ', 'gave', ' ', 'up', ' ', 'again'];
    const ends: number[] = [];
    let at = 0;
    words.forEach((w, i) => { at += w.length; ends[i] = at; });
    const first = bookDraggedPhrase(text, words, ends, 2, 4);
    expect(first?.word).toBe('gave up');
    expect(first?.occurrence).toBe(1);
    expect(bookDraggedPhrase(text, words, ends, 8, 10)?.occurrence).toBe(2);
  });

  it('the reader wraps each paragraph in the drag gesture and passes dragRange to the list', () => {
    const read = src('screens/ReadScreen.tsx');
    // Every paragraph is drawn through draggable(), also beside a version (LYR-217)
    expect(read).toContain('<GestureDetector gesture={paragraphDrag(p, ');
    expect(read.match(/draggable\(p, </g)?.length).toBeGreaterThanOrEqual(4);
    // The dragged row is drawn again as the drag moves (LYR-305: the list's cells follow dragRange, the row its own part)
    expect(read).toMatch(/const cellsKey = useMemo\(\(\) => \(\{\}\), \[[^\]]*dragRange/);
    expect(read).toContain('readRowSig(row, paragraphs, { selected, dragRange');
  });
});
