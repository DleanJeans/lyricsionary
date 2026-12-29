import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const phone = vi.hoisted(() => ({ on: undefined as undefined | ((event: { capturing: boolean }) => void), has: true }));
vi.mock('expo', () => ({
  requireOptionalNativeModule: () => (phone.has ? { addListener: (_: string, listener: typeof phone.on) => (phone.on = listener) } : null),
}));
vi.mock('react-native', () => ({ Platform: { OS: 'ios' } }));

import { rowsToKeep } from '../src/utils/books/pageOpen';

const root = join(__dirname, '..');
const read = (file: string) => readFileSync(join(root, file), 'utf8');
const native = 'modules/full-page-screenshot';

describe('full page screenshots on iPhone (LYR-628)', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.useFakeTimers();
    phone.on = undefined;
    phone.has = true;
  });
  afterEach(() => vi.useRealTimers());

  it('lists draw more only while the phone makes one', async () => {
    const { useFullPage } = await import('../src/services/fullPage');
    expect(useFullPage.getState().on).toBe(false);
    phone.on!({ capturing: true });
    expect(useFullPage.getState().on).toBe(true);
    phone.on!({ capturing: false });
    expect(useFullPage.getState().on).toBe(false);
  });

  it('lists stop by themselves when the phone never says it is done', async () => {
    const { useFullPage } = await import('../src/services/fullPage');
    phone.on!({ capturing: true });
    vi.advanceTimersByTime(10_000);
    expect(useFullPage.getState().on).toBe(false);
  });

  it('an app built before the module takes the update as it was', async () => {
    phone.has = false;
    const { useFullPage } = await import('../src/services/fullPage');
    expect(phone.on).toBeUndefined();
    expect(useFullPage.getState().on).toBe(false);
  });

  it('the reader keeps rows further away in full for it', () => {
    const heights = Array.from({ length: 100 }, () => 100);
    const drawn = { first: 0, last: 99 };
    const usual = rowsToKeep({ first: 0, last: Infinity }, heights, drawn, 0, 4000, 200);
    expect(usual.first).toBeGreaterThan(0);
    expect(usual.last).toBeLessThan(99);
    const more = rowsToKeep(usual, heights, drawn, 0, 4000, 200, 20);
    expect(more.first).toBe(0);
    expect(more.last).toBeGreaterThan(90);
  });

  it('every long list of a screen listens, or says why not', () => {
    const files = (dir: string): string[] => readdirSync(join(root, dir)).flatMap((name) => (statSync(join(root, dir, name)).isDirectory() ? files(`${dir}/${name}`) : [`${dir}/${name}`]));
    const plain = files('src').filter((file) => file.endsWith('.tsx') && /<FlatList(<T>)?[\s\n](?!\w*>)/.test(read(file)));
    expect(plain.sort()).toEqual([
      'src/components/LanguageDropdown.tsx', // a short menu
      'src/components/PageList.tsx',
      'src/components/SpotifyPlaylists.tsx', // a dialog
      'src/screens/ReadScreen.tsx', // the other version beside the page, which is the one captured
    ]);
  });

  it('the native part and the app agree on names, and it is for iPhone only', () => {
    const config = JSON.parse(read(`${native}/expo-module.config.json`));
    expect(config).toEqual({ platforms: ['apple'], apple: { modules: ['FullPageScreenshotModule'] } });
    const module = read(`${native}/ios/FullPageScreenshotModule.swift`);
    expect(module).toContain('class FullPageScreenshotModule: Module');
    expect(module).toContain('Name("FullPageScreenshot")');
    expect(module).toContain('Events("onCapture")');
    expect(module).toContain('sendEvent("onCapture", ["capturing": capturing])');
  });

  it('never scrolls or resizes the page, which the reader would take for reading', () => {
    expect(read(`${native}/ios/FullPageService.swift`)).not.toMatch(/setContentOffset|contentOffset\s*=|contentOffset\.\w\s*=[^=]|\.frame\s*=[^=]|contentInset\s*=/);
  });
});
