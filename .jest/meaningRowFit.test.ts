import { readFileSync } from 'fs';
import { join } from 'path';
import { describe, expect, it } from 'vitest';

const card = readFileSync(join(__dirname, '..', 'src/components/WordSenseCard.tsx'), 'utf8');
const style = (name: string) => card.match(new RegExp(`\\n  ${name}: \\{([^}]*)\\}`))![1];

describe('the meaning offered back (LYR-547)', () => {
  it('stays on the meaning\'s line', () => {
    expect(style('contextRow')).not.toContain('flexWrap');
  });

  it('is just its arrow when its words don\'t fit beside the meaning', () => {
    expect(card).toMatch(/meaningNeeds <= meaningRoom \? <Text style=\{styles\.takeBackText\}>/);
    expect(card).toContain('onLayout={(e) => setMeaningNeeds(e.nativeEvent.layout.width)}');
    expect(card).toContain('accessibilityLabel={`Keep "${offered.definition}"');
  });
});
