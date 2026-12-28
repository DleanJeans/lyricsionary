import { existsSync, readFileSync } from 'fs';
import { join } from 'path';

const src = join(__dirname, '../src');
const read = (file: string) => readFileSync(join(src, file), 'utf8');

// LYR-588
describe('picking a language', () => {
  it('has no language select dialog any more', () => {
    expect(existsSync(join(src, 'components/LanguagePicker.tsx'))).toBe(false);
    for (const file of ['components/LanguageSelect.tsx', 'components/MultiLanguageSelect.tsx']) {
      expect(read(file)).toContain('<LanguageDropdown');
      expect(read(file)).not.toContain('<Dialog');
    }
  });

  it("ends the list over Android's system buttons", () => {
    expect(read('components/LanguageDropdown.tsx')).toContain('height - insets.bottom');
  });

  it('tells the dropdown when it was opened from inside a Modal, where no status bar is to be added', () => {
    for (const file of ['components/Dialog.tsx', 'components/ActionSheet.tsx', 'components/ReviewSession.tsx']) {
      expect(read(file)).toContain('<InModal.Provider value>');
    }
    expect(read('components/LanguageDropdown.tsx')).toContain("Platform.OS === 'android' && !inModal");
  });
});
