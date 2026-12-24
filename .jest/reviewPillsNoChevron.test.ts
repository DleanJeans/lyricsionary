export {};
declare const require: (path: string) => any;
declare const __dirname: string;
const { readFileSync } = require('fs');
const { join } = require('path');

const read = (file: string) => readFileSync(join(__dirname, '../src/components', file), 'utf8');

describe('review answer pills (songs and sentences, Top #n)', () => {
  it('the Top #n pill has no chevron', () => {
    expect(read('WordStanding.tsx')).not.toMatch(/chevron-forward/);
  });

  it('the songs-and-sentences chevron shows only outside the pill', () => {
    const source = read('WordFrequency.tsx');
    expect(source).toMatch(/\{!pill && <Ionicons name="chevron-forward"/);
    expect(source.match(/chevron-forward/g)).toHaveLength(1);
  });
});
