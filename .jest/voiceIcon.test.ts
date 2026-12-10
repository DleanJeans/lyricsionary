// @ts-nocheck
import { readFileSync } from 'fs';
import { join } from 'path';

// The marker on a computer-voice audio button is a robot (LYR-50), not a CPU chip
describe('computer voice icon', () => {
  it('shows the robot icon next to voice buttons', () => {
    const source = readFileSync(join(__dirname, '../src/components/PronunciationAudio.tsx'), 'utf8');
    expect(source).toContain('robot-happy-outline');
    expect(source).not.toContain('hardware-chip-outline');
  });

  it('uses a glyph that exists in the icon set', () => {
    const glyphs = jest.requireActual('@expo/vector-icons/build/vendor/react-native-vector-icons/glyphmaps/MaterialCommunityIcons.json');
    expect(glyphs['robot-happy-outline']).toBeDefined();
  });
});

describe('computer voice tooltip', () => {
  it('names the button Text-to-speech on hover (web) and long press (Android)', () => {
    const source = readFileSync(join(__dirname, '../src/components/PronunciationAudio.tsx'), 'utf8');
    expect(source).toContain("const VOICE_TIP = 'Text-to-speech'");
    expect(source).toContain('title: VOICE_TIP');
    expect(source).toContain('ToastAndroid.show(VOICE_TIP');
  });
});
