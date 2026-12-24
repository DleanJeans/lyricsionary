import { readFileSync } from 'fs';
import { join } from 'path';
import { draggedHeight, releasedHeight, visibleHeight , keyboardCover } from '../src/utils/sheetDrag';

const sheet = readFileSync(join(__dirname, '..', 'src/components/WordSheet.tsx'), 'utf8');

describe('Dragging a sheet by its handle (LYR-272)', () => {
  // Display settings on an 800px tall phone
  const settings = { resting: 280, biggest: 400, natural: 900, canClose: true, velocityY: 0 };

  it('follows the finger 1:1, up to its biggest and down to nothing', () => {
    expect(draggedHeight(280, -50, 400)).toBe(330);
    expect(draggedHeight(280, 50, 400)).toBe(230);
    expect(draggedHeight(280, -300, 400)).toBe(400);
    expect(draggedHeight(280, 500, 400)).toBe(0);
  });

  it('never shows more than its content needs', () => {
    expect(visibleHeight(400, 900)).toBe(400);
    expect(visibleHeight(400, 150)).toBe(150);
  });

  it('stays at the height it was dragged to', () => {
    expect(releasedHeight({ ...settings, start: 280, height: 345 })).toBe(345);
    expect(releasedHeight({ ...settings, start: 400, height: 310 })).toBe(310);
  });

  it('goes back to resting when dragged a little below it, and closes when dragged further', () => {
    expect(releasedHeight({ ...settings, start: 280, height: 260 })).toBe(280);
    expect(releasedHeight({ ...settings, start: 280, height: 230 })).toBeNull();
    expect(releasedHeight({ ...settings, start: 280, height: 230, canClose: false })).toBe(280);
  });

  it('a swipe goes all the way: up to its biggest, down to resting, and down from resting to closed', () => {
    expect(releasedHeight({ ...settings, start: 280, height: 300, velocityY: -1500 })).toBe(400);
    expect(releasedHeight({ ...settings, start: 400, height: 380, velocityY: 1500 })).toBe(280);
    expect(releasedHeight({ ...settings, start: 280, height: 270, velocityY: 1500 })).toBeNull();
  });

  it('a card shorter than resting closes only when dragged down from its own height', () => {
    const card = { resting: 360, biggest: 640, natural: 200, canClose: true, velocityY: 0 };
    expect(releasedHeight({ ...card, start: 200, height: 190 })).toBe(360);
    expect(releasedHeight({ ...card, start: 200, height: 150 })).toBeNull();
  });

  it('a drag only moves the sheet on the UI thread: no height is animated and no state is set per frame', () => {
    expect(sheet).not.toContain('PanResponder');
    expect(sheet).not.toContain('maxHeight');
    expect(sheet).toContain('transform: [{ translateY: -visible.value * slidIn.value }]');
    const onUpdate = sheet.match(/\.onUpdate\(\(e\) => \{([\s\S]*?)\}\)/)![1];
    expect(onUpdate).not.toContain('scheduleOnRN');
  });
});

describe('the sheet over the keyboard (LYR-335)', () => {
  it("is lifted by what the keyboard covers of its room, and not at all when it covers none", () => {
    expect(keyboardCover(700, 450)).toBe(250);
    expect(keyboardCover(400, 450)).toBe(0);
  });
});
