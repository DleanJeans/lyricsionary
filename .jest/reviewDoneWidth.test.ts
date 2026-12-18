import { readFileSync } from 'fs';

// LYR-133: Review done was wider than a phone screen (clipped on both sides) because its root sat in a
// centered parent and sized to its content. It must stretch to the parent's width instead.
describe('ReviewDoneView width', () => {
  it('stretches its root to the parent width', () => {
    const src = readFileSync('src/components/ReviewDoneView.tsx', 'utf8');
    expect(src).toMatch(/summary: \{ alignSelf: 'stretch'/);
  });
});
