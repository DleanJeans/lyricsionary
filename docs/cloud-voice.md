# Word audio (LYR-649)

Words with no Wiktionary recording (or one that will not play) are said by Google Cloud Text-to-Speech (WaveNet, else Standard), through the Cloud Function `speak` in `functions/`. Each clip is saved in Cloud Storage under `tts/` and reused for everyone. When the server can't give a clip, the app uses the device's voice. Book listening and the Russian letters always use the device's voice.

## Limits
- 100 characters a request, 3,500,000 new characters a month (`functions/lib/speak.js`), under the 4,000,000 free for WaveNet and for Standard. Counted in Firestore at `ttsUsage/<month>`.
- At most 3 server instances.

## One-time setup (project owner)
1. [Upgrade the Firebase project to Blaze](https://console.firebase.google.com/project/lyricsionary/usage/details) (needs a card).
2. [Enable Cloud Text-to-Speech](https://console.cloud.google.com/apis/library/texttospeech.googleapis.com?project=lyricsionary).
3. [Set up Storage](https://console.firebase.google.com/project/lyricsionary/storage) in `us-central1`, production mode (no app can read it directly).
4. [Add a budget alert](https://console.cloud.google.com/billing/budgets?project=lyricsionary), e.g. $1. It emails, it doesn't stop spending; the monthly limit above does that.
5. Deploy from the repo:
   ```
   (cd functions && npm install) && npx firebase-tools login && npx firebase-tools deploy --only functions
   ```

Deploy again after any change in `functions/`: pushes to main don't deploy it.
