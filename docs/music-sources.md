# Music sources (LYR-164)

One source plays the songs on a device, picked in the sidebar's Songs tab ("Play songs with"): Spotify,
Phone's player (Android) or YouTube. The choice is per device: not synced, not in backups.

- Screens and quizzes call `src/services/music.ts`, never a source directly. What each source can do (queue, repeat,
  playlists, lines by ear) is in `src/utils/musicSources.ts`; a control the source lacks is hidden, not greyed out.
- "Can play now" is `musicReady(state)`: signed in to Spotify, notification access for the phone, always for YouTube.
- `useSpotifyLyricsSync`, `SpotifyBar`, `SpotifyMenu` and `SpotifyNowPlaying` serve every source; the names are from when there was only one.

## Follow Spotify (LYR-612)
- A switch beside Autoplay and Song mode (`FOLLOW_PLAYER_KEY`, off at first, per device); "Follow the player" with the phone's
  player, hidden with YouTube. While on, Learn opens each saved song as the player moves to it (`useFollowPlayer`,
  `followTrack`), and offers to get the lyrics of a track that isn't saved.
- Only another track opens a song, so one picked by hand stays. It waits while a word, Dictate, Say line, search or a
  quiz is open.

## Phone's player
- `modules/phone-player` (local Expo module, Kotlin) reads and controls the playing music app through Android's media
  sessions. Android allows that to apps with notification access, so it reuses the listener of `plugins/withNotificationListener.js`.
- Only music apps are looked at: the known ones, and apps that call themselves audio apps.
- An APK from before the module gets the code over the air but not the module: the source then says "Needs the newest app version".
- Another song: the open app is asked to search for it (`playFromSearch`). Not every app accepts that. Only when the user pressed
  Play is a music app brought to the front instead.

## YouTube
- YouTube's embedded player only (`YouTubeFrame`). Its [rules](https://developers.google.com/youtube/terms/required-minimum-functionality):
  in view while playing, at least 200x200 px, nothing drawn over it, no background play, and the app names itself (`APP_ORIGIN`).
- The video is picked once and saved on the song (`song.youtube`: ID, title, lyrics timing), so it syncs.
- Not used for listening quizzes and dictation. Song mode plays it in Learn's quizzes, with the video in view.
- Finding videos in the app needs the YouTube Data API, 100 searches a day for all users together. To turn it on: enable
  [YouTube Data API v3](https://console.cloud.google.com/apis/library/youtube.googleapis.com?project=lyricsionary) for the Firebase project,
  and if its [web key](https://console.cloud.google.com/apis/credentials?project=lyricsionary) lists allowed APIs, add it there. No code change is needed. Until then the
  Pick a video dialog offers "Search on YouTube" and a field for the link.
