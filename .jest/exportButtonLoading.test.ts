import { readFileSync } from 'node:fs';

// LYR-389: while exporting, the spinner sits in the Export button, not beside Paste
const source = readFileSync('src/components/DataTransfer.tsx', 'utf8');

describe('Export button loading', () => {
  it('swaps the Export icon for a spinner', () => {
    const button = source.slice(source.indexOf('onPress={exportToFile}'), source.indexOf('>Export</Text>'));
    expect(button).toContain('{exporting ? (');
    expect(button).toContain('<ActivityIndicator');
  });

  it('hides the spinner beside Paste while exporting', () => {
    expect(source).toContain('{busy && !exporting && (');
  });
});
