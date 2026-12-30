import { readFileSync } from 'node:fs';
import { changelogFromLog, parseSubject } from '../scripts/changelog';
import { changelogRows } from '../src/utils/changelog';
import { hasNewBundle } from '../src/utils/webUpdate';
import { isOwner } from '../src/utils/owner';
import { planeUrl } from '../src/utils/planeLink';

describe('changelog from commit messages (LYR-644)', () => {
  it('reads the screen and description', () => {
    expect(parseSubject('LYR-638: [Review result] — Look up scrolls with the quiz')).toEqual({ codes: ['LYR-638'], area: 'Review result', text: 'Look up scrolls with the quiz' });
    expect(parseSubject('LYR-631: Quick quiz — song icon (build-apk)')).toEqual({ codes: ['LYR-631'], area: 'Quick quiz', text: 'Song icon' });
    expect(parseSubject('LYR-389: Export button — show the spinner Co-Authored-By: x <a@b.c>')?.text).toBe('Show the spinner');
  });

  it('takes several keys, and a key at the end', () => {
    expect(parseSubject('LYR-642•643: [Words] — three columns')?.codes).toEqual(['LYR-642', 'LYR-643']);
    expect(parseSubject('LYR-610 LYR-636: New profile — ask languages')?.codes).toEqual(['LYR-610', 'LYR-636']);
    expect(parseSubject('Fix the sidebar (LYR-12)')).toEqual({ codes: ['LYR-12'], area: '', text: 'Fix the sidebar' });
  });

  it('leaves out test-only changes and commits without a ticket', () => {
    expect(parseSubject('LYR-610: Android emulator test — start from the setup')).toBeNull();
    expect(parseSubject('Update the docs')).toBeNull();
  });

  it('lists each ticket once, at its latest change, under its day', () => {
    const at = (day: number) => new Date(2026, 11, day, 12).getTime() / 1000;
    const entries = changelogFromLog([`${at(30)}\tLYR-2: Words — newer`, `${at(29)}\tLYR-1: Read — one`, `${at(28)}\tLYR-2: Words — older`].join('\n'));
    expect(entries.map((e) => e.code)).toEqual(['LYR-2', 'LYR-1']);
    expect(entries[0].changes.map((c) => c.text)).toEqual(['Newer', 'Older']);
    const rows = changelogRows(entries, at(30) * 1000);
    expect(rows.map((r) => ('day' in r ? r.day : r.entry.code))).toEqual(['Today', 'LYR-2', 'Yesterday', 'LYR-1']);
  });

  it('is linked after the "No updates" message', () => {
    const source = readFileSync('src/components/VersionInfo.tsx', 'utf8');
    expect(source).toContain("bubble?.kind === 'noUpdates'");
    expect(source).toContain('>Changelog</Text>');
  });
});

// Without this, Check updates on web always reloaded, and the bubble with the Changelog link never showed
describe('web update check', () => {
  it('ignores scripts the running page added from other sites', () => {
    const deployed = '<script src="/_expo/static/js/web/index-1.js" defer></script>';
    expect(hasNewBundle(`<script src="https://accounts.google.com/gsi/client"></script>${deployed}`, deployed)).toBe(false);
    expect(hasNewBundle(deployed, deployed.replace('index-1', 'index-2'))).toBe(true);
  });
});

describe('ticket codes and Plane links (LYR-644)', () => {
  it('are for the owner only', () => {
    expect(isOwner('dleanjeans@gmail.com')).toBe(true);
    expect(isOwner('DLeanJeans@Gmail.com')).toBe(true);
    expect(isOwner('someone@gmail.com')).toBe(false);
    expect(isOwner(null)).toBe(false);
    const source = readFileSync('src/screens/ChangelogScreen.tsx', 'utf8');
    expect(source).toContain('if (!owner) return <View');
  });

  it('open the ticket by its id, or by its code when the id is missing', () => {
    expect(planeUrl('LYR-644')).toMatch(/issues\/2ee9e89c-0b06-4997-b7a8-96cda06d8d39$/);
    expect(planeUrl('LYR-99999')).toMatch(/issues\/\?workItem=LYR-99999$/);
  });

  it("don't repeat a shared commit's card without the codes", () => {
    const changes = [{ area: 'Words', text: 'Three columns' }];
    const entries = [{ code: 'LYR-642', at: 0, changes }, { code: 'LYR-643', at: 0, changes }];
    expect(changelogRows(entries, 0, false)).toHaveLength(2);
    expect(changelogRows(entries, 0)).toHaveLength(3);
  });
});
