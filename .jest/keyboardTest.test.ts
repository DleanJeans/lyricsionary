import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// Temporary with KeyboardTestPanel (LYR-574)
const read = (path: string) => readFileSync(path, 'utf8');

describe('keyboard test boxes', () => {
  const panel = read('src/components/KeyboardTestPanel.tsx');

  it('are on Settings > Dev, on phones only', () => {
    const pane = read('src/screens/SettingsScreen.tsx').split("<Pane shown={tab === 'dev'}>")[1].split('</Pane>')[0];
    expect(pane).toContain("Platform.OS !== 'web' && (");
    expect(pane).toContain('<KeyboardTestPanel />');
  });

  it('show each phone only its own boxes', () => {
    expect(panel).toContain('!test.only || test.only === Platform.OS');
    expect(panel).toContain("keyboardType: 'ascii-capable'");
  });

  it('try the quiz as it is, and visible password among the others', () => {
    expect(panel).toContain("props: { autoCorrect: false } }");
    expect(panel).toContain("keyboardType: 'visible-password'");
    expect(panel).toContain("keyboardType: 'email-address'");
  });
});
