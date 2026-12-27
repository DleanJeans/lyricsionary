import { languageSections, placeDropdown } from '../src/utils/dropdownPlace';

// LYR-540
describe('language dropdown', () => {
  const screen = { width: 390, height: 800 };

  it('opens under its anchor when there is room', () => {
    expect(placeDropdown({ x: 30, y: 200, width: 320, height: 48 }, screen, 800, 320, 'left')).toEqual({ left: 30, width: 320, maxHeight: 360, top: 252 });
  });
  it('opens upward near the bottom', () => {
    const place = placeDropdown({ x: 30, y: 700, width: 320, height: 48 }, screen, 800, 320, 'left');
    expect(place.bottom).toBe(104);
    expect(place.top).toBeUndefined();
  });
  it('stays above the keyboard, also when its anchor is under it', () => {
    const place = placeDropdown({ x: 30, y: 600, width: 320, height: 48 }, screen, 500, 320, 'left');
    expect(place.bottom).toBe(304);
    expect(place.maxHeight).toBe(360);
  });
  it('lines up with the right edge of a pill and stays on the screen', () => {
    expect(placeDropdown({ x: 600, y: 100, width: 100, height: 36 }, { width: 1000, height: 800 }, 800, 280, 'right').left).toBe(420);
    expect(placeDropdown({ x: 20, y: 100, width: 100, height: 36 }, screen, 800, 280, 'right').left).toBe(8);
  });
  it('lists the likely languages first, each once', () => {
    const all = [{ name: 'English' }, { name: 'French' }, { name: 'Vietnamese' }];
    const { top, rest } = languageSections(all, [undefined, 'Vietnamese', 'Vietnamese', 'English', 'Klingon']);
    expect(top.map((l) => l.name)).toEqual(['Vietnamese', 'English']);
    expect(rest.map((l) => l.name)).toEqual(['French']);
  });
});
