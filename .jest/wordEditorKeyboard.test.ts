import fs from 'fs';
import path from 'path';

const editor = fs.readFileSync(path.join(__dirname, '../src/screens/WordLookupScreen.tsx'), 'utf8');

// LYR-562: on iPhone the keyboard covers Wiktionary | Google and Save changes instead of pushing them up
describe('Word Editor under the iOS keyboard', () => {
  it('only lifts the page while the browser is up', () => {
    expect(editor).toContain("behavior={Platform.OS === 'ios' && sheetUp ? 'padding' : undefined}");
  });

  it('every tab scrolls its field clear of the keyboard, and a drag closes it', () => {
    const tabs = editor.slice(editor.indexOf('<TabPane key={`word'), editor.indexOf('</PullUpSheet>'));
    const scrollViews = tabs.match(/<(ScrollView|CardPage)\b/g) ?? [];
    expect(scrollViews).toHaveLength(3);
    expect(tabs.match(/\{\.\.\.underKeyboard\}/g)).toHaveLength(scrollViews.length);
    expect(editor).toContain('automaticallyAdjustKeyboardInsets: true');
    expect(editor).toContain("keyboardDismissMode: Platform.OS === 'ios' ? 'on-drag' : 'none'");
  });

  it('hides Wiktionary | Google while typing in the page (LYR-604)', () => {
    expect(editor).toContain('const barHidden = sheetUp && keyboardUp;');
    expect(editor).toContain('barHidden && styles.sourceBarHidden');
    expect(editor).toContain("sourceBarHidden: { display: 'none' }");
  });
});
