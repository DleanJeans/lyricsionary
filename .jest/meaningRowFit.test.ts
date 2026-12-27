import { readFileSync } from 'fs';
import { join } from 'path';
import { describe, expect, it } from 'vitest';

const card = readFileSync(join(__dirname, '..', 'src/components/WordSenseCard.tsx'), 'utf8');
const style = (name: string) => card.match(new RegExp(`\\n  ${name}: \\{([^}]*)\\}`))![1];

describe('the meaning offered back (LYR-547)', () => {
  it('wraps under the meaning instead of squeezing it', () => {
    expect(style('contextRow')).toContain("flexWrap: 'wrap'");
    // `flex: 1` would size these from nothing, leaving the offered meaning beside a wrapped one
    for (const name of ['meaningRow', 'contextDefinitionField']) {
      expect(style(name)).toContain('flexGrow: 1');
      expect(style(name)).toContain('flexShrink: 1');
      expect(style(name)).not.toMatch(/\bflex: /);
    }
  });

  it('keeps the emoji on the meaning\'s line', () => {
    expect(style('meaningRow')).not.toContain('flexWrap');
    expect(card).toMatch(/styles\.meaningRow\}>[\s\S]*styles\.emojiButton[\s\S]*styles\.contextDefinitionField[\s\S]*\{offered \?/);
  });
});
