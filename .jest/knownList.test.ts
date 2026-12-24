import { addToKnownList, isBareKnownWord, makeKnownListChecker, removeFromKnownList } from '../src/utils/knownList';
import { carryFromLevel } from '../src/utils/skills';
import type { WordEntry } from '../src/types';

const word = (changes: Partial<WordEntry> = {}): WordEntry => ({
  id: 'a', word: 'maison', language: 'French', pronunciation: '', contexts: [], lastLookedUp: 0,
  masteryLevel: 'Known', skillCarry: carryFromLevel('Known'), ...changes,
});

describe('known lists', () => {
  it('adds each word once, lowercase with straight apostrophes, and checks any case or language name', () => {
    const lists = addToKnownList(addToKnownList({}, 'fr', ['Maison', 'j’']), 'French', ['maison', 'chat']);
    expect(lists).toEqual({ french: ['maison', "j'", 'chat'] });
    const isListed = makeKnownListChecker(lists);
    expect(isListed('MAISON', 'fr')).toBe(true);
    expect(isListed("J'", 'French')).toBe(true);
    expect(isListed('chien', 'French')).toBe(false);
  });

  it('removes words and drops an emptied language', () => {
    expect(removeFromKnownList({ french: ['maison'] }, 'fr', ['Maison'])).toEqual({});
  });

  it('takes only 100% words with nothing of their own', () => {
    expect(isBareKnownWord(word(), [])).toBe(true);
    expect(isBareKnownWord(word({ pronunciation: '/mɛ.zɔ̃/' }), [])).toBe(false);
    expect(isBareKnownWord(word({ contexts: [{ context: 'la maison', songId: 's' }] }), [])).toBe(false);
    expect(isBareKnownWord(word({ definitions: [{ text: 'house' }] }), [])).toBe(false);
    expect(isBareKnownWord(word({ masteryLevel: 'Recalled', skillCarry: carryFromLevel('Recalled') }), [])).toBe(false);
    expect(isBareKnownWord(word(), [word({ id: 'b', baseId: 'a' })])).toBe(false);
  });
});
