import { meaningQuiet } from '../src/utils/meaningDisplay';
import { meaningKey } from '../src/utils/wordMeanings';

const full = { easy: 10, hard: 10 };
const single: any = { language: 'de', skillCarry: { meaning: full }, contexts: [{ definition: 'to run' }] };
const two: any = {
  language: 'de',
  contexts: [{ definition: 'to run' }, { definition: 'to flow' }],
  senses: { [meaningKey('to run')!]: { carry: full }, [meaningKey('to flow')!]: {} },
};

describe('Quiet 100% Meaning (LYR-245)', () => {
  it('hides a one-meaning word only at 100% and with the setting on', () => {
    expect(meaningQuiet(single, true, 'to run')).toBe(true);
    expect(meaningQuiet(single, false, 'to run')).toBe(false);
    expect(meaningQuiet({ ...single, skillCarry: { meaning: { easy: 1 } } }, true, 'to run')).toBe(false);
    expect(meaningQuiet(undefined, true)).toBe(false);
  });
  it('goes by the meaning of this context, not another meaning at 100%', () => {
    expect(meaningQuiet(two, true, 'to run')).toBe(true);
    expect(meaningQuiet(two, true, 'to flow')).toBe(false);
    expect(meaningQuiet(two, true, undefined)).toBe(false);
  });
});
