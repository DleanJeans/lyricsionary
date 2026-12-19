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
