import { readFileSync } from 'fs';
import { releaseDictation } from '../src/utils/osDictation';

describe('dictation is let go before the next quiz', () => {
  it('takes the cursor out of the box', () => {
    const blur = vi.fn();
    releaseDictation({ blur });
    expect(blur).toHaveBeenCalledTimes(1);
    expect(() => releaseDictation(null)).not.toThrow();
  });

  it('does so when the Dictation box goes away', () => {
    const box = readFileSync('src/components/DictationBox.tsx', 'utf8');
    expect(box).toMatch(/useLayoutEffect\(\(\) => \{\s*const el = inputRef\.current;\s*return \(\) => releaseDictation\(el\);/);
  });

  it('stops the mic once the quiz is answered', () => {
    const speak = readFileSync('src/components/SpeakWord.tsx', 'utf8');
    expect(speak).toMatch(/if \(done\) stopListening\.current\?\.\(\);\s*\}, \[done\]\);/);
  });
});
