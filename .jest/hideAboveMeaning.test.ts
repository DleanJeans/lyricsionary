import { meaningAbove } from '../src/utils/meaningDisplay';

const entry = { contexts: [{ context: "depuis tout s'écroule", definition: '(itself)' }], definitions: [] } as any;

describe('meaningAbove with a hidden context meaning', () => {
  it('shows the meaning by default', () => {
    expect(meaningAbove(entry, entry.contexts[0])).toBe('(itself)');
  });
  it('shows nothing above the lyrics when the context hides it', () => {
    expect(meaningAbove(entry, { ...entry.contexts[0], hideAbove: true })).toBe('');
    expect(meaningAbove(entry, { ...entry.contexts[0], hideAbove: true }, 'fitting')).toBe('');
  });
  it('keeps the saved definition for quizzes', () => {
    const ctx = { ...entry.contexts[0], hideAbove: true };
    expect(ctx.definition).toBe('(itself)');
  });
});

import { pickWordContext } from '../src/utils/meaningDisplay';
describe('pickWordContext keeps hideAbove', () => {
  const ctx: any = { context: 'Je m\'ai', songId: 's1', definition: 'itself', hideAbove: true };
  it('on an exact match', () => {
    expect(pickWordContext([ctx], 's1', 'Je m\'ai', 1)?.hideAbove).toBe(true);
  });
  it('on a looser match, e.g. another line of the song or another song', () => {
    expect(pickWordContext([ctx], 's1', 'other line', 2)?.hideAbove).toBe(true);
    expect(pickWordContext([ctx], 's2', 'other line', 1)?.hideAbove).toBe(true);
  });
});
