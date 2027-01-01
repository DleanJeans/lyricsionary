import { readdirSync, readFileSync, statSync } from 'fs';
import { join } from 'path';

const src = join(__dirname, '../src');
const files = (dir: string): string[] =>
  readdirSync(dir).flatMap((f) => {
    const path = join(dir, f);
    return statSync(path).isDirectory() ? files(path) : /\.tsx$/.test(f) ? [path] : [];
  });
const sources = files(src).map((path) => ({ name: path.slice(src.length + 1), text: readFileSync(path, 'utf8') }));
const filesWith = (pattern: RegExp) => sources.filter((f) => pattern.test(f.text)).map((f) => f.name).sort();

// LYR-347: a new screen uses the shared piece instead of drawing its own
describe('shared UI pieces', () => {
  it('draws popups with Dialog, ActionSheet or Popover, apart from the few with a layout of their own', () => {
    expect(filesWith(/<AppModal\b/).filter((f) => f !== 'components/AppModal.tsx')).toEqual([
      'components/ActionSheet.tsx',
      // The alphabet course is a full screen over Review's setup (LYR-611)
      'components/AlphabetModal.tsx',
      'components/CefrLevel.tsx',
      'components/Dialog.tsx',
      'components/Dropdown.tsx',
      'components/LanguageDropdown.tsx',
      'components/LevelUpHost.tsx',
      'components/Popover.tsx',
      'components/ReviewSession.tsx',
      'components/VocabTest.tsx',
      'components/WordFrequency.tsx',
      'screens/LearnScreen.tsx',
    ]);
  });

  it('opens every Modal through AppModal, which waits on iOS for one still closing (LYR-529)', () => {
    expect(filesWith(/import [^;]*\bModal\b[^;]*from 'react-native'/)).toEqual(['components/AppModal.tsx']);
  });

  it('draws settings switches with SwitchRow; menus, tables and the streak row have their own', () => {
    expect(filesWith(/<Switch\b/)).toEqual([
      'components/Dropdown.tsx',
      'components/SidebarStreaks.tsx',
      'components/SwitchRow.tsx',
      'components/VocabTest.tsx',
    ]);
  });

  it('has one slider track, back header, note box, line panel and chip', () => {
    expect(filesWith(/accessibilityRole="adjustable"/)).toEqual(['components/DayRangeBar.tsx', 'components/SeekProgress.tsx', 'components/SliderTrack.tsx']);
    expect(filesWith(/name="chevron-back" size=\{24\}/)).toEqual(['components/BackHeader.tsx']);
    expect(filesWith(/<NoteEditor/)).toEqual(['components/LineNote.tsx', 'components/QuickNote.tsx']);
    expect(filesWith(/<LinePanel/)).toEqual(['components/Dictation.tsx', 'components/SayLine.tsx']);
    expect(filesWith(/function (Filter)?Chip\(\{ label/)).toEqual(['components/Chip.tsx']);
  });
});
