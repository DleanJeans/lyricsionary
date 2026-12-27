import fs from 'fs';
import path from 'path';

const card = fs.readFileSync(path.join(__dirname, '../src/components/WordSenseCard.tsx'), 'utf8');

// LYR-565: the Context field of a card that's not from a song keeps its text off the box's edge
describe('Context field', () => {
  it('has the same room at its left as the meaning field under it', () => {
    const style = (name: string) => card.match(new RegExp(`\\n  ${name}: \\{[^}]*\\}`))?.[0] ?? '';
    expect(style('fieldInput')).toContain('paddingHorizontal: 12');
    expect(style('contextDefinitionField')).toContain('paddingLeft: 12');
  });
});
