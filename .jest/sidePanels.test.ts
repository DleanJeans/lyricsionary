import fs from 'fs';
import path from 'path';

const src = path.join(__dirname, '../src');
const files = (dir: string): string[] =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? files(full) : /\.tsx$/.test(entry.name) ? [full] : [];
  });
const read = (file: string) => fs.readFileSync(file, 'utf8');
const usesSidePanel = (code: string) => /from '(\.\.\/components|\.)\/SidePanel'/.test(code);

// LYR-459: everything that shows at the side slides in and out, through components/SidePanel
describe('side panels', () => {
  const code = files(src).map((file) => [path.relative(src, file), read(file)] as const);

  it('every screen that hosts the Word Editor at its side draws it with SidePanel, or hands it to a part that does', () => {
    const hosts = code.filter(([, c]) => c.includes('hostLookupWhile('));
    expect(hosts.length).toBeGreaterThan(3);
    const handsOn = (c: string) => /<(HostedReviewPane|WriteMode)\b/.test(c);
    expect(hosts.filter(([, c]) => !usesSidePanel(c) && !handsOn(c)).map(([f]) => f)).toEqual([]);
    for (const part of ['components/HostedReviewPane.tsx', 'components/WriteMode.tsx']) {
      expect(usesSidePanel(read(path.join(src, part)))).toBe(true);
    }
  });

  it('no file styles a panel with a side border without SidePanel', () => {
    const offenders = code.filter(([, c]) => /\b\w*[Pp]anel\w*:\s*\{[^}]*border(Left|Right)Width/.test(c) && !usesSidePanel(c));
    expect(offenders.map(([f]) => f)).toEqual([]);
  });
});
