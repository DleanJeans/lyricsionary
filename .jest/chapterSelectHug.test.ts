import fs from 'fs';
import path from 'path';

const code = fs.readFileSync(path.join(__dirname, '../src/components/ChapterSelectButton.tsx'), 'utf8');
const style = (name: string) => code.match(new RegExp(`^  ${name}: \\{(.*)\\},$`, 'm'))![1];

// LYR-479: on the phone `flex` sets the basis to 0 even beside flexBasis 'auto' (the web lets the longhand win), so a
// hugging button that also had `flex` shrank to its padding and wrapped the chapter's name a letter a line
describe('the hugging chapter select', () => {
  it('gets no `flex` from any style it is drawn with', () => {
    for (const name of ['button', 'buttonHug', 'text', 'textHug']) expect(style(name)).not.toMatch(/\bflex:/);
  });

  it('takes the filling style only when it does not hug', () => {
    expect(code).toContain('hug ? styles.buttonHug : styles.fill');
    expect(code).toContain('hug ? styles.textHug : styles.fill');
  });
});
