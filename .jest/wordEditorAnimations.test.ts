import { describe, expect, it } from 'vitest';
import fs from 'fs';
import path from 'path';
import { pullUpBetween, raisedLayers } from '../src/utils/pullUp';
import { tabSlideRange } from '../src/utils/tabSlide';

const read = (file: string) => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
const learn = { key: 'l', name: 'Learn' };
const words = { key: 'w', name: 'Words' };
const editor = { key: 'e', name: 'WordLookup' };

// LYR-544: the Word Editor is pulled up and let down, and its tabs slide
describe('Word Editor animations', () => {
  it('moves only the Word Editor, over the screen it covers or uncovers', () => {
    expect(pullUpBetween(learn, editor)).toEqual({ editor: 'e', under: 'l', up: true });
    expect(pullUpBetween(editor, words)).toEqual({ editor: 'e', under: 'w', up: false });
    expect(pullUpBetween(learn, words)).toBeNull();
    expect(pullUpBetween(editor, editor)).toBeNull();
    expect(raisedLayers({ editor: 'e', under: 'l', up: true })).toEqual({ l: 0, e: 1 });
  });

  it('slides a tab in from the side it is on, and the one left out the other way', () => {
    expect(tabSlideRange(0, 2, 2, 300)).toEqual([300, 0]);
    expect(tabSlideRange(0, 2, 0, 300)).toEqual([0, -300]);
    expect(tabSlideRange(2, 1, 1, 300)).toEqual([-300, 0]);
    expect(tabSlideRange(2, 1, 2, 300)).toEqual([0, 300]);
    expect(tabSlideRange(2, 1, 0, 300)).toEqual([0, 0]);
  });

  it('keeps the Word Editor the last tab, so it is drawn over the others on Android', () => {
    const names = [...read('src/navigation/AppNavigator.tsx').matchAll(/<Tab\.Screen[\s\S]*?name="(\w+)"/g)].map((m) => m[1]);
    expect(names[names.length - 1]).toBe('WordLookup');
  });

  it('has the bottom-tabs patch keep the screens drawn while one moves', () => {
    expect(read('patches/@react-navigation__bottom-tabs@7.15.9.patch')).toContain('useRaisedScreens');
  });
});
