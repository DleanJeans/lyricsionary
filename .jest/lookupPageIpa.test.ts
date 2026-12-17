import { lookupPageIpa } from '../src/utils/lookupPageIpa';

const api = { ipa: ['/ˈhaʊ̯s/'], audio: [] };

describe('lookupPageIpa', () => {
  it('uses the IPA the WebView read off the page on the phone', () => {
    expect(lookupPageIpa({ scraped: ['/a/'], pageShown: true, api, isWeb: false })).toEqual(['/a/']);
    expect(lookupPageIpa({ scraped: [], pageShown: true, api, isWeb: false })).toEqual([]);
    expect(lookupPageIpa({ scraped: ['/a/'], pageShown: false, api, isWeb: false })).toEqual([]);
  });

  it("uses the Wiktionary API's IPA on web, where the iframe can't be read", () => {
    expect(lookupPageIpa({ scraped: [], pageShown: true, api, isWeb: true })).toEqual(['/ˈhaʊ̯s/']);
    expect(lookupPageIpa({ scraped: [], pageShown: false, api, isWeb: true })).toEqual(['/ˈhaʊ̯s/']);
  });

  it('keeps IPA pasted from Google on web ahead of the API one', () => {
    expect(lookupPageIpa({ scraped: ['/g/'], pageShown: true, api, isWeb: true })).toEqual(['/g/']);
  });

  it('leaves a guess put together from other words to the derived IPA', () => {
    const derived = { ipa: ['/faŋ/'], audio: [], derivedFrom: ['fangen'] };
    expect(lookupPageIpa({ scraped: [], pageShown: true, api: derived, isWeb: true })).toEqual([]);
  });
});
