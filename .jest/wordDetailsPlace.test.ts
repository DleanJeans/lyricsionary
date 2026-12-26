import AsyncStorage from '@react-native-async-storage/async-storage';
import { readFileSync } from 'fs';
import { join } from 'path';
import { readBookSettings, WORD_DETAILS_PLACES } from '../src/utils/books/readSettings';
import {
  POPOVER_GAP,
  POPOVER_MARGIN,
  POPOVER_MAX_HEIGHT,
  POPOVER_WIDTH,
  popoverPlace,
  wordDetailsPlaceIn,
} from '../src/utils/books/wordDetailsPlace';

vi.mock('@react-native-async-storage/async-storage', async () => ({
  default: (await vi.importActual<any>('@react-native-async-storage/async-storage/jest/async-storage-mock')).default,
}));

const learn = {
  fontSize: 18,
  showEmoji: true,
  showMeaning: true,
  showIpa: false,
  showIpaBrackets: true,
  wideWordSpacing: false,
  annotationGap: 1.5,
  highlightNewWords: false,
  quietKnownWords: true,
  showMasteryLevelColors: true,
  autoPlayAudio: false,
};

// LYR-247: where Word Details opens in Book on web: right side, popover or left
describe('Word Details place setting', () => {
  it('offers Left, Popover and Right side, in that order', () => {
    expect(WORD_DETAILS_PLACES.map((p) => p.label)).toEqual([
      'Left',
      'Popover',
      'Right side',
    ]);
  });

  it('starts on the right, as before, and keeps a saved choice', () => {
    expect(readBookSettings(null, learn).wordDetailsPlace).toBe('right');
    expect(
      readBookSettings(
        JSON.stringify({
          wordDetailsPlace: 'popover',
        }),
        learn,
      ).wordDetailsPlace,
    ).toBe('popover');
    expect(
      readBookSettings(
        JSON.stringify({
          wordDetailsPlace: 'left',
        }),
        learn,
      ).wordDetailsPlace,
    ).toBe('left');
    expect(
      readBookSettings(
        JSON.stringify({
          wordDetailsPlace: 'top',
        }),
        learn,
      ).wordDetailsPlace,
    ).toBe('right');
  });

  it('counts only on wide web screens', () => {
    expect(
      wordDetailsPlaceIn({
        place: 'popover',
        isWide: true,
        isWeb: true,
      }),
    ).toBe('popover');
    expect(
      wordDetailsPlaceIn({
        place: 'left',
        isWide: true,
        isWeb: false,
      }),
    ).toBe('right');
    expect(
      wordDetailsPlaceIn({
        place: 'left',
        isWide: false,
        isWeb: true,
      }),
    ).toBe('right');
  });
});

describe('popoverPlace', () => {
  const area = {
    width: 900,
    height: 700,
  };

  it('opens under a word near the top, pointing at it', () => {
    const word = {
      x: 300,
      y: 40,
      width: 80,
      height: 30,
    };
    const p = popoverPlace(word, area)!;
    expect(p.below).toBe(true);
    expect(p.top).toBe(40 + 30 + POPOVER_GAP);
    expect(p.height).toBe(Math.min(POPOVER_MAX_HEIGHT, 700 - 70 - POPOVER_GAP - POPOVER_MARGIN));
    expect(p.width).toBe(POPOVER_WIDTH);
    expect(p.left + p.arrowX).toBe(340);
  });

  it('opens above a word near the bottom', () => {
    const p = popoverPlace(
      {
        x: 300,
        y: 600,
        width: 80,
        height: 30,
      },
      area,
    )!;
    expect(p.below).toBe(false);
    expect(p.top + p.height).toBe(600 - POPOVER_GAP);
    expect(p.top).toBeGreaterThanOrEqual(0);
  });

  it('stays inside the page at its edges', () => {
    const left = popoverPlace(
      {
        x: 2,
        y: 40,
        width: 40,
        height: 30,
      },
      area,
    )!;
    expect(left.left).toBe(POPOVER_MARGIN);
    const right = popoverPlace(
      {
        x: 860,
        y: 40,
        width: 40,
        height: 30,
      },
      area,
    )!;
    expect(right.left + right.width).toBe(900 - POPOVER_MARGIN);
    expect(right.arrowX).toBeLessThanOrEqual(right.width - 20);
  });

  it('closes once its word scrolls out of view', () => {
    expect(
      popoverPlace(
        {
          x: 300,
          y: -60,
          width: 80,
          height: 30,
        },
        area,
      ),
    ).toBeNull();
    expect(
      popoverPlace(
        {
          x: 300,
          y: 720,
          width: 80,
          height: 30,
        },
        area,
      ),
    ).toBeNull();
  });
});

describe('Word Details on the left', () => {
  it('hides the sidebar on the Read screen while it is open there, without saving it', async () => {
    const { tabBarHiddenFor, useReadingFocus } = await import('../src/store/useReadingFocus');
    expect(tabBarHiddenFor('Read', false, true)).toBe(true);
    expect(tabBarHiddenFor('Words', false, true)).toBe(false);
    const setItem = vi.spyOn(AsyncStorage, 'setItem');
    useReadingFocus.getState().setLookupOnLeft(true);
    expect(useReadingFocus.getState().lookupOnLeft).toBe(true);
    useReadingFocus.getState().setLookupOnLeft(false);
    expect(setItem).not.toHaveBeenCalled();
  });
});

describe('Read screen wiring', () => {
  const read = readFileSync(join(__dirname, '../src/screens/ReadScreen.tsx'), 'utf8');

  it('drops the version title while Word Details or Book settings takes its column', () => {
    expect(read).toMatch(
      /replacesVersion \? <View style=\{styles\.pairColumn\} \/> : <Text style=\{\[styles\.besideLabel, styles\.pairColumn\]\}>\{`\$\{besideFlag\} \$\{beside\.title\}`\}/,
    );
  });

  it('keeps the right panel and the version column for the right side only', () => {
    expect(read).toContain("panelOpen: isWide && (settingsOpen || (!!lookupParams && place === 'right'))");
    expect(read).toContain("isWide && (settingsOpen || (!!lookupParams && place === 'right')),");
  });

  it('gives the sidebar room back while Word Details is on the left', () => {
    expect(read).toContain('sidebarHidden={uiHidden || leftOpen}');
  });

  it('wraps rows the same before and after the popover opens, so the clicked word survives (LYR-292)', () => {
    expect(read).toContain("    tapToHideMenus || place === 'popover' ? (");
    // Nor does pick mode change the wrapping (LYR-330); a tap away from a word does nothing in it
    expect(read).toMatch(/const pageTap = \(\) => \{\n    if \(picks\.isActive\(\)\) return;/);
  });
});
