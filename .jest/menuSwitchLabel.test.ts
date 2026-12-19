declare const require: (id: string) => any;
const { readFileSync } = require('fs');
const { join } = require('path');

// Words language menu: "Leave out of Review and level" was cut to "Leave out of R..." beside its switch.
// A MenuSwitch label must wrap to show its full text, never be clipped to one line.
describe('MenuSwitch label', () => {
  it('wraps instead of cutting off with an ellipsis', () => {
    const src: string = readFileSync(join(__dirname, '../src/components/Dropdown.tsx'), 'utf8');
    const body = src.slice(src.indexOf('export function MenuSwitch'), src.indexOf('export function MenuHeader'));
    const label = body.match(/<Text[^>]*>\{label\}<\/Text>/)?.[0];
    expect(label).toBeTruthy();
    expect(label).not.toMatch(/numberOfLines/);
  });
});

// LYR-151: a language left out of Review and level shows an eye-off icon after its name in the
// Words language menu, the same icon as the "Leave out" switch, never the words "(excluded)".
describe('Words language menu', () => {
  it('marks a left-out language with the eye-off icon, not "(excluded)" text', () => {
    const src: string = readFileSync(join(__dirname, '../src/screens/WordsScreen.tsx'), 'utf8');
    expect(src).not.toMatch(/\(excluded\)/);
    expect(src).toMatch(/labelIcon=\{isLanguageExcluded\(excludedLanguages, language\) \? 'eye-off-outline'/);
    expect(src).toMatch(/icon="eye-off-outline"\s+label="Leave out of Review and level"/);
  });
});

// LYR-151: with a label icon the name must keep its width (itemLabel's flex: 1 gave it none on web)
describe('MenuItem label with an icon', () => {
  it('does not use the flex: 1 itemLabel style', () => {
    const src: string = readFileSync(join(__dirname, '../src/components/Dropdown.tsx'), 'utf8');
    const row = src.slice(src.indexOf('<View style={styles.labelRow}>'), src.indexOf('</View>', src.indexOf('<View style={styles.labelRow}>')));
    expect(row).toMatch(/styles\.rowLabel/);
    expect(row).not.toMatch(/itemLabel/);
  });
});
