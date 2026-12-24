import { readFileSync } from 'fs';
import { join } from 'path';

describe('Book paragraph outline (LYR-249)', () => {
  it('the tappable paragraph row takes no tab stop and draws no browser outline', () => {
    const read = readFileSync(join(__dirname, '..', 'src/screens/ReadScreen.tsx'), 'utf8');
    expect(read).toContain('<Pressable onPress={() => pageTapRef.current()} accessible={false} tabIndex={-1} style={styles.pageTap}>');
    expect(read).toContain("pageTap: { outlineStyle: 'none' }");
  });
});
