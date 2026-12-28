declare const require: (id: string) => any;
declare const __dirname: string;
const { readFileSync } = require('fs');
const { join } = require('path');

// LYR-324: closing a dropdown cleared its anchor, so the menu jumped to the top-left corner
// while the Modal was still fading out. Closing must only hide it, keeping its place.
describe('Dropdown close', () => {
  const src: string = readFileSync(join(__dirname, '../src/components/Dropdown.tsx'), 'utf8');

  it('hides the menu without clearing where it sits', () => {
    expect(src).toContain('const close = () => setShown(false);');
    expect(src).toContain('<AppModal visible={shown}');
    expect(src).not.toContain('setAnchor(null)');
  });
});
