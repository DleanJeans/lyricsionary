import fs from 'fs';
import path from 'path';
import { describe, expect, it } from 'vitest';

const src = fs.readFileSync(path.join(__dirname, '../src/components/MusicSourcePicker.tsx'), 'utf8');

describe('Play songs with cards (LYR-650)', () => {
  it('draws what the picked source needs inside its card', () => {
    expect(src).toMatch(/<View key=\{id\} style=\{\[styles\.source,[\s\S]*<SpotifyConnect \/>[\s\S]*<PhoneDetail \/>[\s\S]*<\/View>\s*\)\}\s*<\/View>/);
  });

  it('keeps it beside the radio row, so Disconnect does not pick the card', () => {
    expect(src).toMatch(/accessibilityRole="radio"[\s\S]*<\/TouchableOpacity>\s*\{on && \(\s*<View style=\{styles\.state\}>/);
  });
});
