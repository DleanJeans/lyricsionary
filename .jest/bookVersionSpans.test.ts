import { readFileSync } from 'node:fs';

// The app's Text gives every Text its own font size (14 when none), so a span inside a version's paragraph must be
// React Native's own Text, or the hovered or marked sentence shrinks and the paragraph reflows
describe("spans inside a book version's text", () => {
  const source = readFileSync('src/screens/ReadScreen.tsx', 'utf8');

  it('come from react-native, which inherits the paragraph font', () => {
    expect(source).toMatch(/Text as SpanText,.*from 'react-native'/);
    for (const style of ['besideHovered', 'besideMeaning']) {
      expect(source).toMatch(new RegExp(`<SpanText[^\\n]*styles\\.${style}\\b`));
      expect(source).not.toMatch(new RegExp(`<Text[^\\n]*styles\\.${style}\\b`));
    }
    expect(source).not.toMatch(/<Text style=\{styles\.resultMatch\}>/);
  });

  it('lights the hovered sentence by its text colour only, with no background', () => {
    expect(source).toMatch(/besideHovered: \{ color: Colors\.text \}/);
  });

  it('marks the selected word meaning in purple text, with no background', () => {
    expect(source).toMatch(/besideMeaning: \{ color: Colors\.primaryLight \}/);
  });
});
