import { clearAutoSaved, ignoreAndDropAutoSaved, markAutoSaved } from '../src/utils/autoSavedWord';

describe('ignoreAndDropAutoSaved', () => {
  beforeEach(() => clearAutoSaved());

  it('deletes the entry a selection just autosaved when the word is ignored', async () => {
    markAutoSaved('Hello', 'English');
    const ignore = jest.fn();
    const remove = jest.fn();
    await ignoreAndDropAutoSaved('hello', 'English', { id: 'a', contexts: [{}] }, ignore, remove);
    expect(ignore).toHaveBeenCalled();
    expect(remove).toHaveBeenCalledWith('a');
  });

  it('keeps a word saved earlier', async () => {
    const remove = jest.fn();
    await ignoreAndDropAutoSaved('hello', 'English', { id: 'a', contexts: [{}] }, jest.fn(), remove);
    expect(remove).not.toHaveBeenCalled();
  });

  it('keeps an autosaved word that already has more contexts', async () => {
    markAutoSaved('hello', 'English');
    const remove = jest.fn();
    await ignoreAndDropAutoSaved('hello', 'English', { id: 'a', contexts: [{}, {}] }, jest.fn(), remove);
    expect(remove).not.toHaveBeenCalled();
  });

  it('keeps a different word', async () => {
    markAutoSaved('hello', 'English');
    const remove = jest.fn();
    await ignoreAndDropAutoSaved('world', 'English', { id: 'b', contexts: [{}] }, jest.fn(), remove);
    expect(remove).not.toHaveBeenCalled();
  });
});
