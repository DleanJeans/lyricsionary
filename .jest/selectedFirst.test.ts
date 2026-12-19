import { selectedFirst } from '../src/utils/selectedFirst';

describe('selectedFirst', () => {
  const langs = [{ name: 'English' }, { name: 'French' }, { name: 'German' }, { name: 'Korean' }];
  it('puts selected languages on top, keeping order', () => {
    expect(selectedFirst(langs, ['Korean', 'French']).map((l) => l.name)).toEqual(['French', 'Korean', 'English', 'German']);
  });
  it('leaves the list alone when nothing is selected', () => {
    expect(selectedFirst(langs, [])).toEqual(langs);
  });
});
