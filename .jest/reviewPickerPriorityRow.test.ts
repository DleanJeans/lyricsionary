declare const require: (path: string) => any;
declare const __dirname: string;
const { readFileSync } = require('fs');
const { join } = require('path');

const source = readFileSync(join(__dirname, '../src/components/ReviewSession.tsx'), 'utf8');

describe('Review picker: Prioritize most and Recently saved share one row (LYR-202)', () => {
  const row = source.match(/priorityRowCard: \{[^}]*\}/)![0];

  it('the row never wraps', () => {
    expect(row).toMatch(/flexDirection: 'row'/);
    expect(row).not.toMatch(/flexWrap/);
  });

  it('both switches are compact so they fit a phone', () => {
    const block = source.slice(source.indexOf('PRIORITIZE_LABEL}</Text>'), source.indexOf('Start review</Text>'));
    expect(block.match(/\bcompact\b/g)).toHaveLength(2);
  });

  it('the groups may shrink instead of wrapping', () => {
    expect(source).toMatch(/priorityGroup: \{[^}]*flexShrink: 1/);
  });
});
