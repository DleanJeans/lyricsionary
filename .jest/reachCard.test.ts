import { describe, expect, it } from 'vitest';
import { shownStep } from '../src/utils/levelReview';
import type { NextLevel } from '../src/utils/levelReview';

const german = { language: 'german' } as NextLevel;
const french = { language: 'french' } as NextLevel;
const closed = { open: false };

// LYR-651: Review setup left an empty space for the Reach card before there was one
describe('Reach card place', () => {
  it('takes no room while the first step is worked out', () => {
    expect(shownStep(closed, undefined, true, true)).toEqual(closed);
  });

  it('opens once there is a step', () => {
    expect(shownStep(closed, german, false, true)).toEqual({ next: german, open: true });
  });

  it('stays open while the steps are worked out again, then shows the new one', () => {
    const open = { next: german, open: true };
    expect(shownStep(open, undefined, true, true)).toEqual(open);
    expect(shownStep(open, french, false, true)).toEqual({ next: french, open: true });
  });

  it('closes, still showing its card, when there is none or no skill is ticked', () => {
    const open = { next: german, open: true };
    expect(shownStep(open, undefined, false, true)).toEqual({ next: german, open: false });
    expect(shownStep(open, german, true, false)).toEqual({ next: german, open: false });
  });
});
