import { getShortGlosses } from '../src/utils/wiktionary';

// LYR-677: verlügen suggested "to lie about someone or something" instead of its linked "lie"
describe('getShortGlosses with an unlinked object after the linked word', () => {
  const lie = '<a rel="mw:WikiLink" href="/wiki/lie" title="lie">lie</a>';

  it('suggests only the linked word', () => {
    expect(getShortGlosses(`<span class="usage-label-sense"></span> to ${lie} about someone or something`)).toEqual(['lie']);
    expect(getShortGlosses(`to ${lie} to someone about something.`)).toEqual(['lie']);
  });

  it('still leaves out a long explanation', () => {
    expect(getShortGlosses('used to <a>emphasize</a> another adverb of time')).toEqual([]);
  });
});
