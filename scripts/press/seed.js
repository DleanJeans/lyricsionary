// Made-up data for scripts/press-buttons.js: a few songs, saved words with answers over the last days (so streaks,
// reviews and history have something to show), a snippet and a book. Nobody's real data: this runs in public CI.
const DAY = 864e5;

function seed(now = Date.now()) {
  const songs = [
    ['french', 'French', 'Chanson du matin', ['le soleil brille sur la ville', 'je marche seul dans la rue', 'la nuit tombe doucement', 'mon coeur chante encore']],
    ['german', 'German', 'Lied der Nacht', ['der Mond scheint über dem Haus', 'ich gehe allein durch die Stadt', 'die Sterne leuchten heute', 'mein Herz singt noch']],
    ['italian', 'Italian', 'Canzone del mare', ['il mare respira piano', 'cammino solo sulla sabbia', 'la luna guarda la barca', 'il mio cuore canta ancora']],
  ].map(([id, language, name, lines], i) => ({
    id: `song-${id}`,
    songName: name,
    artistName: 'Test Artist',
    originalLyrics: lines.join('\n'),
    originalLanguages: [language],
    translations: [{ language: 'English', lyrics: lines.map((_, l) => `test translation line ${l + 1}`).join('\n') }],
    createdAt: now - (i + 3) * DAY,
    updatedAt: now - (i + 3) * DAY,
    lastOpenedAt: now - i * 3600e3,
    openCount: 2,
  }));

  const words = songs.flatMap((song) => {
    const lines = song.originalLyrics.split('\n');
    return lines.map((line, i) => {
      const word = line.split(' ')[i % 2 ? 2 : 1];
      const history = [0, 1, 2, 3].map((back) => ({ at: now - back * DAY - (i + 1) * 60e3, kind: 'meaning', correct: i % 3 !== 0, type: 'meaning' }));
      return {
        id: `${song.id}-${i}`,
        word,
        language: song.originalLanguages[0],
        pronunciation: '/test/',
        contexts: [{ context: line, definition: `meaning ${i + 1}`, songId: song.id, songName: song.songName, fromSong: true }],
        lastLookedUp: now - DAY,
        savedAt: now - 5 * DAY,
        lookupCount: 1,
        masteryLevel: 'new',
        history: history.reverse(),
      };
    });
  });

  const bookText = {
    bookId: 'book-test',
    chapters: ['Chapitre un', 'Chapitre deux'].map((title) => ({
      title,
      paragraphs: [['Le soleil brille sur la ville.', 'Je marche seul dans la rue.'], ['La nuit tombe doucement.']],
    })),
  };
  const book = {
    id: 'book-test',
    title: 'Livre de test',
    author: 'Test Author',
    languages: ['French'],
    format: 'epub',
    fileHash: 'test',
    chapters: bookText.chapters.map((c) => ({ title: c.title, paragraphs: c.paragraphs.length })),
    wordCount: 32,
    importedAt: now - 2 * DAY,
    lastOpenedAt: now - 2 * DAY,
    position: { chapter: 0, paragraph: 0 },
  };
  const snippet = { id: 'snip-test', text: 'La lune regarde la mer.', language: 'French', createdAt: now - DAY, updatedAt: now - DAY };

  return {
    storage: {
      '@lyricsionary_songs': JSON.stringify(songs),
      '@lyricsionary_words': JSON.stringify(words),
      '@lyricsionary_books': JSON.stringify([book]),
      '@lyricsionary_snippets': JSON.stringify([snippet]),
    },
    bookText,
  };
}

module.exports = { seed };
