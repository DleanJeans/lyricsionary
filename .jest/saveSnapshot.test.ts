import { saveSnapshotKey, type SaveFormState } from '../src/utils/saveSnapshot';

const form: SaveFormState = {
  language: 'French', pronunciation: '/a/', pronunciationPT: '', note: 'hi ',
  senses: [{ context: 'Bonjour', definition: 'hello' }, { context: '', definition: '' }],
};

describe('saveSnapshotKey', () => {
  it('stays the same for the same form, ignoring empty cards, order and note padding', () => {
    const same = { ...form, note: 'hi', senses: [{ context: '' }, { context: 'Bonjour', definition: 'hello' }] };
    expect(saveSnapshotKey(same)).toBe(saveSnapshotKey(form));
  });

  it('changes when the pronunciation, note, language or a card changes', () => {
    const key = saveSnapshotKey(form);
    expect(saveSnapshotKey({ ...form, pronunciation: '/b/' })).not.toBe(key);
    expect(saveSnapshotKey({ ...form, note: 'x' })).not.toBe(key);
    expect(saveSnapshotKey({ ...form, language: 'Spanish' })).not.toBe(key);
    expect(saveSnapshotKey({ ...form, senses: [{ context: 'Bonjour', definition: 'hi' }] })).not.toBe(key);
  });
});
