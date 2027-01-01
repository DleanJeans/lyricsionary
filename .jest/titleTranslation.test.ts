import { deduplicateLines, finishPastedTranslation, takeTitle } from '../src/utils/deeplTranslation';

describe('the song title sent to DeepL with the lyrics', () => {
  it('parts the title from the lyrics, repeated lines restored', () => {
    // The title is also the chorus, so it's sent once
    const { deduplicated, lineMap } = deduplicateLines('Erzähl mir nichts\nIch will nichts\n\nErzähl mir nichts');
    expect(deduplicated).toBe('Erzähl mir nichts\nIch will nichts\n');
    const translation = finishPastedTranslation(['Tell me nothing\nI want nothing'], lineMap);
    expect(takeTitle(translation, 'first')).toEqual({ title: 'Tell me nothing', lyrics: 'I want nothing\n\nTell me nothing' });
  });

  it('gives only a title when only the title was sent', () => {
    expect(takeTitle('Tell me nothing', 'only')).toEqual({ title: 'Tell me nothing' });
  });

  it('leaves lyrics sent without a title as they are', () => {
    expect(takeTitle('one\ntwo', null)).toEqual({ lyrics: 'one\ntwo' });
  });
});
