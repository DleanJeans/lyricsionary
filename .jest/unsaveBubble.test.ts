import { readFileSync } from 'fs';
import { join } from 'path';

const read = (p: string) => readFileSync(join(__dirname, '..', p), 'utf8');

// LYR-465: on web, Unsave word is confirmed in a bubble over the Word Editor, not a page-wide dialog
describe('Unsave word bubble', () => {
  const screen = read('src/screens/WordLookupScreen.tsx');

  it('shows the dialog in the app only', () => {
    expect(screen).toContain('visible={!isWebApp && showDeleteConfirm}');
    expect(screen).toContain('anchor={showDeleteConfirm ? unsaveAnchor : null}');
  });

  it('comes out of the button that was pressed: the trash icon or ⋮', () => {
    expect(screen).toContain('askUnsave(trashRef)');
    expect(screen).toContain('askUnsave(moreRef)');
    expect(screen).toContain('ref={moreRef}');
    expect(screen).toContain('ref={trashRef}');
  });

  it('is the shared popover, which a click outside closes', () => {
    const bubble = read('src/components/UnsaveBubble.tsx');
    expect(bubble).toContain('<Popover anchor={anchor} onClose={onCancel}>');
    expect(bubble).toContain('destructive');
  });
});
