import { readFileSync } from 'fs';
import { join } from 'path';

// The word card unsaves from a trash icon beside Ignore and Close, not a full-width button
describe('WordCard Unsave icon', () => {
  const src = readFileSync(join(__dirname, '../src/components/WordCard.tsx'), 'utf8');
  const tools = src.slice(src.indexOf('const toolsEl'), src.indexOf('const swipeDelete'));
  it('sits in the header tools, before Ignore and Close', () => {
    const unsave = tools.indexOf('onRemove(item)');
    expect(unsave).toBeGreaterThan(-1);
    expect(unsave).toBeLessThan(tools.indexOf('onIgnore(item)'));
    expect(tools.indexOf('onIgnore(item)')).toBeLessThan(tools.indexOf('onPress={onClose}'));
    expect(tools).toContain('name="trash-outline"');
  });
  it('has no full-width Unsave button left', () => {
    expect(src).not.toContain('DeleteWordButton');
  });
});
