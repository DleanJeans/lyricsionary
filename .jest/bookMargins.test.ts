import { FRAME_BLEED, framedPage, marginMax, PAGE_MARGIN_DEFAULTS, pageMarginStyles } from '../src/utils/books/margins';
import { lineDisplaySettings, readBookSettings } from '../src/utils/books/readSettings';
import { FRAME_PADDING_DEFAULT, FRAME_PADDING_MAX } from '../src/utils/framePadding';

// Page width and margins in Book Display Settings (LYR-264)

const page = { isWide: true, columnWidth: 820, panelOnRight: false, bottomInset: 0 };
const learn = { fontSize: 16, showEmoji: true, showMeaning: true, showIpa: true, showIpaBrackets: true, wideWordSpacing: false, annotationGap: 0, highlightNewWords: true, quietKnownWords: false, showMasteryLevelColors: true, autoPlayAudio: false };

describe('page margins', () => {
  it('leaves the page as it was with the defaults', () => {
    expect(pageMarginStyles(PAGE_MARGIN_DEFAULTS, page)).toEqual({
      sides: { marginLeft: 0, marginRight: 0 },
      content: { maxWidth: 820, paddingTop: 0, paddingBottom: 80 },
    });
  });

  it('leaves the frame of a selected word room past the text, which stays where it was (LYR-463)', () => {
    for (const settings of [PAGE_MARGIN_DEFAULTS, { ...PAGE_MARGIN_DEFAULTS, pageWidth: 'full' as const, marginLeft: 0 }]) {
      const margins = pageMarginStyles(settings, page);
      const framed = framedPage(margins);
      expect(framed.sides.marginLeft + framed.content.paddingHorizontal).toBe(margins.sides.marginLeft);
      expect(framed.sides.marginRight + framed.content.paddingHorizontal).toBe(margins.sides.marginRight);
      const width = margins.content.maxWidth;
      expect(framed.content.maxWidth).toBe(width === '100%' ? width : width + 2 * FRAME_BLEED);
    }
  });

  it('takes the text to both edges with Full width and no side margins', () => {
    const out = pageMarginStyles({ ...PAGE_MARGIN_DEFAULTS, pageWidth: 'full', marginLeft: 0, marginRight: 0 }, page);
    expect(out.sides).toEqual({ marginLeft: -16, marginRight: -16 });
    expect(out.content.maxWidth).toBe('100%');
  });

  it('keeps side margins small on a phone and clears the navigation bar at the bottom', () => {
    const out = pageMarginStyles({ ...PAGE_MARGIN_DEFAULTS, marginBottom: 0, marginLeft: 200 }, { ...page, isWide: false, bottomInset: 48 });
    expect(out.sides.marginLeft).toBe(marginMax('marginLeft', false) - 16);
    expect(out.content.paddingBottom).toBe(48);
  });

  it('evens the sides while a panel covers the right half', () => {
    const out = pageMarginStyles({ ...PAGE_MARGIN_DEFAULTS, marginLeft: 100, marginRight: 0 }, { ...page, panelOnRight: true });
    expect(out.sides).toEqual({ marginLeft: 84, marginRight: 84 });
  });

  it('reads saved margins back within their limits', () => {
    const out = readBookSettings(JSON.stringify({ pageWidth: 'huge', marginTop: -5, marginBottom: 999, marginLeft: 40 }), learn);
    expect(out).toMatchObject({ pageWidth: 'column', marginTop: 0, marginBottom: 240, marginLeft: 40, marginRight: 16 });
  });
});

describe('selection padding (LYR-463)', () => {
  const read = (saved: object, from: object = learn) => readBookSettings(JSON.stringify(saved), from as typeof learn & { framePadding: number }).framePadding;
  const withPadding = { ...learn, framePadding: FRAME_PADDING_DEFAULT };

  it('is saved per book reader, kept within its range, and starts from Learn\'s', () => {
    expect(read({ framePadding: 2 }, withPadding)).toBe(2);
    expect(read({ framePadding: 99 }, withPadding)).toBe(FRAME_PADDING_MAX);
    expect(read({}, { ...learn, framePadding: 7 })).toBe(7);
  });

  it('follows the line a context card shows', () => {
    expect(lineDisplaySettings(true, { framePadding: 1 } as any, { framePadding: 6 } as any).framePadding).toBe(6);
  });

  it('never reaches past the room the book page leaves the frame', () => {
    expect(FRAME_BLEED).toBeGreaterThanOrEqual(FRAME_PADDING_MAX);
  });
});
