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
