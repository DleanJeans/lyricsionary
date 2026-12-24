import { readFileSync } from 'fs';
import { join } from 'path';

const src = readFileSync(join(__dirname, '../src/components/ReviewLevelProgress.tsx'), 'utf8');

describe('Review done level progress', () => {
  it('puts the language average (level pill + bar) on the language line, with no separate Average row', () => {
    expect(src).not.toMatch(/<SkillRow row=\{g\.average\}/);
    expect(src).not.toContain("'Average'");
    const lang = src.slice(src.indexOf('function LanguageRow'), src.indexOf('export default'));
    expect(lang).toContain('<CefrPill');
    expect(lang).toContain('<GainBar row={gain.average}');
    expect(lang).toContain('signedWords(gain.words)');
  });

  it('shows the full language name: no fixed width, no truncation or shrinking', () => {
    const lang = src.slice(src.indexOf('function LanguageRow'), src.indexOf('export default'));
    expect(lang).not.toContain('adjustsFontSizeToFit');
    const line = lang.split('\n').find((l) => l.includes('styles.languageName')) ?? '';
    expect(line).not.toContain('numberOfLines');
    expect(src).toMatch(/languageName: \{ flexShrink: 0, minWidth: 80,/);
  });
});
