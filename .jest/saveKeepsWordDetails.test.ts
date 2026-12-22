declare const require: (id: string) => any;
const { readFileSync } = require('fs');

// LYR-254: Save word leaves Word Details open, as a full screen as well as in the side panel
describe('Save word', () => {
  it('does not navigate away from Word Details', () => {
    const screen: string = readFileSync('src/screens/WordLookupScreen.tsx', 'utf8');
    const start = screen.indexOf('const handleSave = async');
    const end = screen.indexOf('const backToPage =');
    expect(start).toBeGreaterThan(-1);
    expect(end).toBeGreaterThan(start);
    const save = screen.slice(start, end);
    expect(save).not.toMatch(/navigation\.|goBack\(|handleCancel\(|\.close\(|\.dismiss\(/);
  });
});
