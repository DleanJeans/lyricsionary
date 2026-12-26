import { readFileSync } from 'fs';
import { join } from 'path';

// LYR-211: Say the line (and Dictation) share the wide right panel with Word Details, which wins while open
const source = readFileSync(join(__dirname, '../src/screens/LearnScreen.tsx'), 'utf8');

describe('line panels over Word Details', () => {
  it('Say the line closes Word Details', () => {
    const open = source.slice(source.indexOf('const openSayLine ='), source.indexOf('setSayLineIndex(lineIndex);'));
    expect(open).toContain('useEmbeddedLookup.getState().close()');
  });

  it('Dictation closes Word Details', () => {
    const start = source.indexOf('onDictation={inQuiz');
    const open = source.slice(start, source.indexOf('setDictation({ lineIndex', start));
    expect(open).toContain('useEmbeddedLookup.getState().close()');
  });
});
