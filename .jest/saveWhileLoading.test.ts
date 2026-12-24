import { readFileSync } from 'fs';
import { awaitsTapContext, tapChanges } from '../src/utils/autoSavedWord';

describe('a skill set on the new word card while its meaning loads', () => {
  it('keeps the lookup going only for a word saved with no line yet', () => {
    expect(awaitsTapContext({ contexts: [] }, false)).toBe(true);
    expect(awaitsTapContext({ contexts: [{}] }, false)).toBe(false);
    expect(awaitsTapContext({ contexts: [] }, true)).toBe(false);
    expect(awaitsTapContext(undefined, false)).toBe(false);
  });

  it('adds the line, meaning, IPA and recordings, keeping what the word already has', () => {
    const context = { context: 'Les scientifiques parlent', definition: 'scientists' };
    expect(tapChanges({ word: 'scientifiques', pronunciation: '' }, { word: 'scientifiques', context, ipa: '/sjɑ̃/', audio: ['a'] }))
      .toEqual({ contexts: [context], pronunciation: '/sjɑ̃/', audio: ['a'] });
    expect(tapChanges({ word: 'Les', pronunciation: '/le/', audio: [] }, { word: 'les', context, ipa: '/x/', audio: ['a'] }))
      .toEqual({ contexts: [context], word: 'les' });
  });

  it('is what the tap lookup does, not cancelling it', () => {
    const hook = readFileSync('src/hooks/useTapAutoSave.ts', 'utf8');
    expect(hook).toContain('job.savedFromCard = true;');
    expect(hook).toContain('tapChanges(entry,');
  });
});
