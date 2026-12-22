import { createStartupProgress, unfinishedStart } from '../src/utils/startupWatchdog';

declare const require: (path: string) => any;
declare const __dirname: string;
const read = (file: string): string => require('fs').readFileSync(require('path').join(__dirname, '..', file), 'utf8');

// LYR-232: after a crash on the Read screen while the app opened, the next start said the last one
// "stopped at update resume" and showed that in place of the real error
describe('a crash while the app opens', () => {
  const keeper = () => {
    const writes: { step: string; at: number; done: boolean }[] = [];
    const progress = createStartupProgress((p) => writes.push(p), () => 7);
    const last = () => JSON.stringify(writes[writes.length - 1]);
    return { progress, writes, last };
  };

  it('is no freeze: the next start skips nothing and says nothing', () => {
    const { progress, last } = keeper();
    progress.mark('opening screens');
    progress.mark('update resume');
    progress.crashed();
    expect(unfinishedStart(last())).toBeNull();
    expect(JSON.parse(last()).step).toBe('crashed at update resume');
  });

  it('writes nothing once the app had opened', () => {
    const { progress, writes } = keeper();
    progress.mark('first screen');
    progress.done();
    const count = writes.length;
    progress.crashed();
    expect(writes.length).toBe(count);
  });

  it('Try again starts counting again', () => {
    const { progress, last } = keeper();
    progress.mark('update resume');
    progress.crashed();
    progress.mark('saved review');
    expect(unfinishedStart(last())).toEqual({ step: 'saved review', at: 7, done: false });
  });

  it('thrown errors mark the start, the start\'s own notices (stuck, last start) do not', () => {
    const report = read('src/services/crashReport.ts');
    expect(report).toMatch(/setGlobalHandler\(\(error: unknown, isFatal\?: boolean\) => \{[\s\S]*?markStartupCrashed\(\);[\s\S]*?publish\(/);
    expect(report).toMatch(/export const reportCrash = \(report: CrashReport\) => publish\(report\);/);
    const guard = read('src/components/CrashGuard.tsx');
    expect(guard).toMatch(/componentDidCatch\([^)]*\) \{\s*(\/\/[^\n]*\n\s*)?markStartupCrashed\(\);/);
  });
});

// LYR-232: the Read header's cover size runs inside useAnimatedStyle, on the UI thread on Android
describe('Read header cover box', () => {
  it('is a worklet', () => {
    const src = read('src/utils/books/readerHeader.ts');
    const body = src.slice(src.indexOf('export function coverBox'));
    expect(body.slice(0, body.indexOf('const fullH'))).toContain("'worklet';");
  });

});
