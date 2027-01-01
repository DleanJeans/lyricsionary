# Writes made-up songs straight into the app's storage (AsyncStorage's manifest; small values sit inline)
import json, sys, time, os
now = int(time.time() * 1000)
song = {'id': 'song-1', 'songName': 'Testlied', 'artistName': 'Die Beispiele', 'originalLyrics': 'Der Hund rennt\nLe chien court',
        'originalLanguages': ['German', 'French'], 'translations': [], 'createdAt': now, 'updatedAt': now}
data = {'@lyricsionary_songs': json.dumps([song]), '@lyricsionary_app_mode': 'books'}
os.makedirs(sys.argv[1], exist_ok=True)
with open(os.path.join(sys.argv[1], 'manifest.json'), 'w') as f:
    json.dump(data, f)
