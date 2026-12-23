import { readFileSync } from 'fs';
import { join } from 'path';

const src = (file: string) => readFileSync(join(__dirname, '..', 'src', file), 'utf8');

describe('Display settings sheets (LYR-258)', () => {
  it('the lyrics sheet reaches half the screen, the book one opens at half and pulls up to the chapter select', () => {
    expect(src('components/WordSheet.tsx')).toContain('SETTINGS_SHEET = { resting: 0.35, expandedTo: 0.5 }');
    expect(src('screens/LearnScreen.tsx')).toMatch(/display settings"\s+resting=\{SETTINGS_SHEET\.resting\}\s+expandedTo=\{SETTINGS_SHEET\.expandedTo\}/);
    expect(src('components/WordSheet.tsx')).toContain("BOOK_SETTINGS_SHEET = { resting: 0.5, expandedTo: 'full' }");
    expect(src('components/WordSheet.tsx')).toContain('parentHeight - topInset');
    expect(src('screens/ReadScreen.tsx')).toContain('topInset={uiHidden ? 0 : mainTop + headerTop + controlsEnd}');
  });

  it('only the handle drags the sheet; swiping the content just scrolls it', () => {
    const sheet = src('components/WordSheet.tsx');
    expect(sheet.match(/<GestureDetector/g)?.length).toBe(1);
    // The detector holds the handle's button and nothing of the content
    expect(sheet).toMatch(/<GestureDetector gesture=\{pan\}>\s*<View>\s*<TouchableOpacity[\s\S]*?<\/TouchableOpacity>\s*<\/View>\s*<\/GestureDetector>\s*<Animated\.ScrollView/);
    expect(sheet).not.toContain('scrollEnabled');
  });

  it('both panels share their parts', () => {
    for (const panel of ['BookSettingsPanel', 'LearnSettingsPanel']) {
      expect(src(`components/${panel}.tsx`)).toContain("from './SettingsControls'");
    }
  });
});
