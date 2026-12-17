import {
  hostLookupWhile,
  openWordDetails,
  setWordLookupScreen,
  useEmbeddedLookup,
} from '../src/navigation/embeddedLookup';

declare const require: (id: string) => any;
const { readdirSync, readFileSync, statSync } = require('fs');
const { join, sep } = require('path');

const showWordLookupScreen = vi.fn();
setWordLookupScreen(showWordLookupScreen);

// LYR-123: on wide web, Word Details opens in the right panel from everywhere, never full screen. It
// regressed each time a new button opened Look Up with code of its own (LYR-112, LYR-123).
describe('openWordDetails', () => {
  beforeEach(() => {
    useEmbeddedLookup.setState({
      hosted: null,
      params: null,
    });
    showWordLookupScreen.mockClear();
  });

  it("opens in the panel of whichever screen hosts one, whatever the caller's source", () => {
    hostLookupWhile('Learn', true);
    const navigate = vi.fn();
    const beforeScreen = vi.fn();
    // The review quiz in Learn passes source 'Words'
    expect(
      openWordDetails(
        {
          word: 'sans',
          source: 'Words',
        },
        {
          navigation: {
            navigate,
          },
          beforeScreen,
        },
      ),
    ).toBe('panel');
    expect(useEmbeddedLookup.getState().params?.word).toBe('sans');
    expect(navigate).not.toHaveBeenCalled();
    expect(beforeScreen).not.toHaveBeenCalled();
    expect(showWordLookupScreen).not.toHaveBeenCalled();
  });

  it('opens in Review history’s panel too', () => {
    hostLookupWhile('ReviewHistory', true);
    expect(
      openWordDetails({
        word: 'avoir',
        source: 'Words',
      }),
    ).toBe('panel');
    expect(showWordLookupScreen).not.toHaveBeenCalled();
  });

  it('opens a screen when no screen shows a panel (phone), stepping aside first', () => {
    const order: string[] = [];
    showWordLookupScreen.mockImplementation(() => void order.push('screen'));
    expect(
      openWordDetails(
        {
          word: 'sans',
          source: 'Words',
        },
        {
          beforeScreen: () => order.push('aside'),
        },
      ),
    ).toBe('screen');
    expect(order).toEqual([
      'aside',
      'screen',
    ]);
  });

  it("uses the caller's navigation for the screen when given", () => {
    const navigate = vi.fn();
    openWordDetails(
      {
        word: 'sans',
        source: 'Learn',
      },
      {
        navigation: {
          navigate,
        },
      },
    );
    expect(navigate).toHaveBeenCalledWith('WordLookup', {
      word: 'sans',
      source: 'Learn',
    });
    expect(showWordLookupScreen).not.toHaveBeenCalled();
  });
});

describe('nothing opens Word Details full screen except openWordDetails', () => {
  const files = (dir: string): string[] =>
    readdirSync(dir).flatMap((name: string) => {
      const path = join(dir, name);
      return statSync(path).isDirectory()
        ? files(path)
        : /\.tsx?$/.test(name)
          ? [
              path,
            ]
          : [];
    });
  const sources = files('src').map((path) => ({
    path: path.split(sep).join('/'),
    text: readFileSync(path, 'utf8') as string,
  }));
  const offenders = (pattern: RegExp, allowed: string[]) =>
    sources.filter((f) => pattern.test(f.text) && !allowed.includes(f.path)).map((f) => f.path);

  it('has no hand-written navigation to the WordLookup screen', () => {
    // WordLookupScreen's own: the panel's navigation, and going back to the page a line's word came from
    expect(
      offenders(/navigate\(\s*['"]WordLookup['"]/, [
        'src/navigation/embeddedLookup.ts',
        'src/navigation/navigationRef.ts',
        'src/screens/WordLookupScreen.tsx',
      ]),
    ).toEqual([]);
    expect(
      offenders(/screen:\s*['"]WordLookup['"]/, [
        'src/navigation/navigationRef.ts',
      ]),
    ).toEqual([]);
    expect(
      offenders(/showWordLookupScreen\b/, [
        'src/navigation/navigationRef.ts',
      ]),
    ).toEqual([]);
  });

  it('has no hand-written check of which screen hosts the panel', () => {
    // e.g. `hosted === 'Learn'`, which left Look Up full screen in every other host
    expect(
      offenders(/hosted\s*[!=]==\s*['"]/, [
        'src/navigation/embeddedLookup.ts',
      ]),
    ).toEqual([]);
  });

  it('every screen with a right panel hosts it while wide, so openWordDetails finds it', () => {
    const hosts = sources.filter((f) => f.text.includes('<WordLookupScreen embedded />'));
    expect(hosts.length).toBeGreaterThan(0);
    expect(hosts.filter((f) => !/hostLookupWhile\(/.test(f.text)).map((f) => f.path)).toEqual([]);
  });

  it('the review quiz Look up opens through openWordDetails', () => {
    const review = sources.find((f) => f.path === 'src/components/ReviewSession.tsx')!.text;
    expect(review).toMatch(/openWordDetails\(params/);
  });
});
