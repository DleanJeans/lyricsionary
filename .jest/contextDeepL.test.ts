declare const require: (path: string) => any;
declare const __dirname: string;
const fs = require('fs');
const path = require('path');
const read = (p: string) => fs.readFileSync(path.join(__dirname, '../src', p), 'utf8');

describe('Context card DeepL button (LYR-224)', () => {
  const card = read('components/WordSenseCard.tsx');
  const list = read('components/WordSenseList.tsx');
  const lookup = read('screens/WordLookupScreen.tsx');

  it('offers Translate in DeepL only without a translation, and Delete translation with one', () => {
    expect(card).toMatch(/onTranslate && !translation && context\.trim\(\)/);
    expect(card).toMatch(/translation && onDeleteTranslation/);
  });

  it('keeps the DeepL translation on the context and lets only those be deleted', () => {
    expect(list).toMatch(/onUpdateWordSense\(index, 'translatedBy', 'deepl'\)/);
    expect(list).toMatch(/block\.translatedBy === 'deepl' \?/);
    expect(lookup).toMatch(/translatedBy: b\.translation && b\.translatedBy/);
    expect(lookup).toMatch(/translatedBy: c\.translatedBy/);
  });
});
