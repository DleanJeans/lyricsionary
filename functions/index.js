'use strict';
// The word-audio server (LYR-649). It signs its calls to Google as the Firebase project itself, so there is
// no API key anywhere. Setup and deploying: docs/cloud-voice.md
const { onRequest } = require('firebase-functions/v2/https');
const logger = require('firebase-functions/logger');
const { initializeApp, applicationDefault } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');
const { getStorage } = require('firebase-admin/storage');
const { createSpeak } = require('./lib/speak');

const credential = applicationDefault();
initializeApp({ credential, storageBucket: 'lyricsionary.firebasestorage.app' });

async function google(path, body) {
  const { access_token } = await credential.getAccessToken();
  const response = await fetch(`https://texttospeech.googleapis.com/v1/${path}`, {
    method: body ? 'POST' : 'GET',
    headers: { Authorization: `Bearer ${access_token}`, 'Content-Type': 'application/json' },
    ...(body && { body: JSON.stringify(body) }),
  });
  if (!response.ok) throw new Error(`Text-to-Speech ${response.status}: ${await response.text()}`);
  return response.json();
}

const speak = createSpeak({
  clips: {
    async load(path) {
      try {
        const [audio] = await getStorage().bucket().file(path).download();
        return audio;
      } catch (error) {
        if (error.code === 404) return undefined;
        throw error;
      }
    },
    save: (path, audio) => getStorage().bucket().file(path).save(audio, { contentType: 'audio/mpeg', resumable: false }),
  },
  // No app can read or write this: firestore.rules opens only each user's own records
  reserve(month, characters, limit) {
    const db = getFirestore();
    const ref = db.doc(`ttsUsage/${month}`);
    return db.runTransaction(async (transaction) => {
      const used = (await transaction.get(ref)).get('characters') ?? 0;
      if (used + characters > limit) return false;
      transaction.set(ref, { characters: used + characters });
      return true;
    });
  },
  listVoices: async () => (await google('voices')).voices ?? [],
  synthesize: async (text, voice) =>
    Buffer.from((await google('text:synthesize', { input: { text }, voice, audioConfig: { audioEncoding: 'MP3' } })).audioContent, 'base64'),
});

// us-central1: Cloud Storage's free allowance is only in a few US regions. maxInstances caps what a flood could cost
exports.speak = onRequest({ region: 'us-central1', invoker: 'public', cors: true, maxInstances: 3, memory: '256MiB', timeoutSeconds: 30 }, async (req, res) => {
  try {
    const { status, audio } = await speak(req.query);
    if (!audio) return void res.status(status).end();
    res.set('Cache-Control', 'public, max-age=31536000, immutable').type('audio/mpeg').send(audio);
  } catch (error) {
    logger.error(error);
    res.status(500).end();
  }
});
