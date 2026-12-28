import { readFileSync } from 'fs';
import { join } from 'path';

const os = { OS: 'ios' };
vi.mock('react-native', () => ({ Platform: os }));

const load = () => import('../src/utils/modalClose');
const source = (path: string) => readFileSync(join(__dirname, '../src', path), 'utf8');

// LYR-528, LYR-529: iOS drops what's asked for while a Modal is closing
describe('waiting for a Modal to close', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.resetModules();
    os.OS = 'ios';
  });
  afterEach(() => vi.useRealTimers());

  it('runs after the turn when no Modal is closing', async () => {
    const { afterModalsClose } = await load();
    const run = vi.fn();
    afterModalsClose(run);
    vi.advanceTimersByTime(0);
    expect(run).toHaveBeenCalledOnce();
  });

  it('waits for every Modal closing, including one that starts closing right after the ask', async () => {
    const { afterModalsClose, modalClosing, modalClosed } = await load();
    const [sheet, dropdown] = [{}, {}];
    const run = vi.fn();
    afterModalsClose(run);
    modalClosing(sheet);
    modalClosing(dropdown);
    vi.advanceTimersByTime(0);
    modalClosed(sheet);
    expect(run).not.toHaveBeenCalled();
    modalClosed(dropdown);
    expect(run).toHaveBeenCalledOnce();
  });

  it('gives up on a Modal that never says it is gone', async () => {
    const { afterModalsClose, modalClosing, CLOSE_GIVE_UP_MS } = await load();
    const run = vi.fn();
    modalClosing({});
    afterModalsClose(run);
    vi.advanceTimersByTime(CLOSE_GIVE_UP_MS);
    expect(run).toHaveBeenCalledOnce();
  });

  it('can be called off', async () => {
    const { whenNoModalCloses, modalClosing, modalClosed } = await load();
    const modal = {};
    const run = vi.fn();
    modalClosing(modal);
    whenNoModalCloses(run)();
    modalClosed(modal);
    expect(run).not.toHaveBeenCalled();
  });

  it('never waits on Android or web, where a file picker must open in the tap itself', async () => {
    const { afterModalsClose, modalClosing } = await load();
    for (const platform of ['android', 'web']) {
      os.OS = platform;
      modalClosing({});
      const run = vi.fn();
      afterModalsClose(run);
      expect(run).toHaveBeenCalledOnce();
    }
  });

  it('is used by the file picker, the menus that leave their screen, and the snippet dialog', () => {
    expect(source('services/bookText.ts')).toMatch(/await modalsClosed\(\);[\s\S]*File\.pickFileAsync/);
    expect(source('components/AddMenu.tsx')).toContain('afterModalsClose(() => navigation.navigate(name, params))');
    // LYR-530: the song picker is inside the open dialog, not beside it
    expect(source('components/SnippetDialog.tsx')).toMatch(/<SongPickDialog[\s\S]*<\/Dialog>/);
  });
});
