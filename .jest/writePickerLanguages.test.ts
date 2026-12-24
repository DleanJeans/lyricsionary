import { describe, expect, it } from 'vitest';
import { writePickerLanguages } from '../src/utils/writeCompare';

describe('writePickerLanguages', () => {
  it('lists every language with a saved sentence', () => {
    const entries = [{ from: 'English', to: 'French' }, { from: 'Vietnamese', to: 'German' }];
    expect(writePickerLanguages(entries, 'English', 'German')).toEqual(['English', 'German', 'French', 'Vietnamese']);
  });

  it("names the song's language and drops repeats", () => {
    expect(writePickerLanguages([{ from: 'English', to: 'es' }], 'English', 'German', 'es')).toEqual(['English', 'German', 'Spanish']);
  });
});
