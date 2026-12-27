import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// Temporary with KeyboardTestPanel (LYR-574)
const read = (path: string) => readFileSync(path, 'utf8');

describe('keyboard test boxes', () => {
  const panel = read('src/components/KeyboardTestPanel.tsx');

  it('are on Settings > Dev, on Android only', () => {
    const pane = read('src/screens/SettingsScreen.tsx').split("<Pane shown={tab === 'dev'}>")[1].split('</Pane>')[0];
    expect(pane).toContain("Platform.OS === 'android' && (");
    expect(pane).toContain('<KeyboardTestPanel />');
  });

  it('try the quiz as it is, and visible password among the others', () => {
    expect(panel).toContain("props: { autoCorrect: false } }");
    expect(panel).toContain("keyboardType: 'visible-password'");
    expect(panel).toContain("keyboardType: 'email-address'");
  });
});
