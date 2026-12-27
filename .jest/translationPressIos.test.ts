export {};
declare const require: (path: string) => any;
declare const __dirname: string;
const { readFileSync } = require('fs');
const { join } = require('path');

const source = readFileSync(join(__dirname, '../src/components/SelectableTranslation.tsx'), 'utf8');

describe('picking the meaning in the translation on the iPhone (LYR-523)', () => {
  it('presses each word like a button, to pick it or to add or drop it', () => {
    expect(source).toContain("const PRESS_WORDS = Platform.OS === 'ios';");
    expect(source).toContain('PRESS_WORDS ? Pressable : View');
    expect(source).toContain('onPress: () => commit(index, index), onLongPress: () => toggle(index), delayLongPress: HOLD_MS');
  });

  it('leaves only the drags to the gesture handler there, so a tap is not counted twice', () => {
    expect(source).toContain('gesture={PRESS_WORDS ? pan : Gesture.Race(pan, hold, tap)}');
  });
});
