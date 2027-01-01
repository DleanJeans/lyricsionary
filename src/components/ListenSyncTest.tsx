import * as Clipboard from 'expo-clipboard';
import React, { useEffect, useRef, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { Colors, Radius } from '../constants/theme';
import type { SpotifyLyricsSync } from '../hooks/useSpotifyLyricsSync';
import { canPlayCapturedAudio, listeningBlockerHere, listenToPhoneAudio, listenToSong, phoneAudioBlockerHere, playCapturedAudio } from '../services/listenSync';
import { getPlayback, pauseMusic, resumeMusic } from '../services/music';
import { speechLocale } from '../services/speechRecognition';
import { isFoundTrack } from '../services/spotify';
import { getSyncedLyrics, saveSyncedLyrics } from '../services/syncedLyrics';
import type { Song } from '../types';
import { keepScreenOn } from '../utils/keepAwake';
import {
  compareTimings,
  createWordCollector,
  formatSongTime,
  LISTENED_TAG,
  timeLines,
  toLrc,
  type Accuracy,
  type ListenedLine,
} from '../utils/listenSync';
import type { MusicPlayback } from '../utils/musicSources';
import { isSameTrack, matchSyncedLines, parseLrc, playbackProgressAt } from '../utils/syncedLyrics';
import Chip from './Chip';
import Dialog, { DialogButtons } from './Dialog';
import { Text } from './Text';

const POLL_MS = 1000;
/** Seconds of a playing song with no captured sound before saying the player keeps it to itself */
const SILENT_SECONDS = 8;

interface Result {
  timed: ListenedLine[] | null;
  accuracy: Accuracy | null;
  real: (number | null)[];
  report: string;
}

const seconds = (ms: number) => `${(Math.abs(ms) / 1000).toFixed(1)} s`;

export function accuracyText(accuracy: Accuracy): string {
  const lean = Math.abs(accuracy.leanMs) < 500 ? '' : ` It tends to run ${seconds(accuracy.leanMs)} ${accuracy.leanMs > 0 ? 'late' : 'early'}.`;
  return `Against the real synced lyrics, a typical line is off by ${seconds(accuracy.medianMs)}, and ${Math.round(accuracy.close * 100)}% are within 3 s.${lean}`;
}

interface Props {
  song: Song;
  /** The original lines as Learn shows them */
  lines: string[];
  language: string;
  sync: SpotifyLyricsSync;
  onClose: () => void;
}

/**
 * The trial of syncing a song by listening to it (LYR-663): the song plays on the speaker, the phone
 * listens, and each line gets the time its words were caught, or an estimate.
 */
export default function ListenSyncTest({ song, lines, language, sync, onClose }: Props) {
  const micBlocker = useRef(listeningBlockerHere()).current;
  const phoneBlocker = useRef(phoneAudioBlockerHere()).current;
  // Only Android lets an app hear what the phone plays, so an iPhone has the microphone alone
  const [fromPhone, setFromPhone] = useState(Platform.OS === 'android');
  const blocker = fromPhone ? phoneBlocker : micBlocker;
  const [silent, setSilent] = useState(0);
  const [listening, setListening] = useState(false);
  const [heardText, setHeardText] = useState('');
  const [wordCount, setWordCount] = useState(0);
  const [position, setPosition] = useState(0);
  const [fromPlayer, setFromPlayer] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [done, setDone] = useState<'saved' | 'copied' | null>(null);
  const finishRef = useRef<() => void>(() => {});
  const stopRef = useRef<() => void>(() => {});
  const [playing, setPlaying] = useState(false);
  const [noRecording, setNoRecording] = useState(false);
  const stopPlayingRef = useRef<(() => void) | null>(null);
  useEffect(
    () => () => {
      stopRef.current();
      stopPlayingRef.current?.();
    },
    [],
  );

  const start = () => {
    stopRef.current();
    stopPlayingRef.current?.();
    setNoRecording(false);
    setError(null);
    setResult(null);
    setDone(null);
    setHeardText('');
    setWordCount(0);
    setPosition(0);
    setFromPlayer(false);
    setSilent(0);

    const collector = createWordCollector();
    let startedAt = Date.now();
    let loudest = 0;
    let replayed = false;
    let playback: MusicPlayback | null = null;
    let matched = false;
    let durationMs: number | undefined;
    // Where the song is: the player says, or else time since Start
    const songMs = () => (playback ? playbackProgressAt(playback, Date.now()) : Date.now() - startedAt);

    const isThisSong = (p: MusicPlayback) =>
      isSameTrack(song.songName, song.artistName ?? '', p.trackName, p.artists) || isFoundTrack(song.songName, song.artistName ?? '', p.trackUri);

    let live = true;
    const poll = setInterval(() => {
      void getPlayback()
        .then((next) => {
          if (!live) return;
          if (next && isThisSong(next)) {
            // The in-app video pauses while Android asks for the capture permission, and can miss the first Play
            if (!matched && !replayed && sync.source.id === 'youtube' && !next.isPlaying && Date.now() - startedAt > 2000) {
              replayed = true;
              void resumeMusic().catch(() => {});
            }
            // Played again from the top, or on repeat: the run is over
            if (matched && playback && next.progressMs < playbackProgressAt(playback, Date.now()) - 30000) return finishRef.current();
            if (!matched && !next.isPlaying) return;
            playback = next;
            matched = true;
            durationMs = next.durationMs || durationMs;
            setFromPlayer(true);
          } else if (matched && next?.trackName) finishRef.current();
        })
        .catch(() => {});
      setPosition(songMs());
    }, POLL_MS);

    // The song goes on from where it is; only one that isn't on is started
    const playFromHere = async () => {
      const now = await getPlayback().catch(() => null);
      if (!now || !isThisSong(now)) return void sync.playSong();
      playback = now;
      matched = true;
      durationMs = now.durationMs || durationMs;
      setFromPlayer(true);
      if (!now.isPlaying) await resumeMusic().catch(() => {});
    };

    const release = keepScreenOn();
    const listen = fromPhone ? listenToPhoneAudio : listenToSong;
    const stopListening = listen(speechLocale(language), lines, {
      // The song starts once listening does: phone audio asks for a permission first
      onReady: () => {
        startedAt = Date.now();
        void playFromHere();
      },
      onLevel: (peak) => {
        loudest = Math.max(loudest, peak);
        if (playback?.isPlaying) setSilent((n) => (peak > 0 ? 0 : n + 1));
      },
      onResult: (transcript, isFinal) => {
        // Nothing is being sung while the player is paused
        if (playback && !playback.isPlaying) return;
        collector.add(transcript, isFinal, songMs());
        setHeardText(transcript);
        setWordCount(collector.words().length);
      },
      onSessionEnd: () => collector.close(),
      onFail: (message) => {
        setError(message);
        finishRef.current();
      },
    });

    const halt = () => {
      if (!live) return;
      live = false;
      clearInterval(poll);
      release();
      stopListening();
    };
    stopRef.current = halt;
    finishRef.current = () => {
      if (!live) return;
      halt();
      setListening(false);
      collector.close();
      const words = collector.words();
      void getSyncedLyrics(song, durationMs).then((lrc) => {
        const real = lrc && !lrc.startsWith(LISTENED_TAG) ? matchSyncedLines(lines, parseLrc(lrc)) : [];
        const timed = timeLines(lines, words, durationMs);
        const accuracy = timed && real.length ? compareTimings(timed.map((t) => t.timeMs), real) : null;
        const report = [
          `Listening test: ${song.songName} - ${song.artistName ?? ''} (${speechLocale(language)}, ${matched ? 'player position' : 'stopwatch'}, ${fromPhone ? `phone audio, loudest ${loudest.toFixed(2)}` : 'microphone'})`,
          accuracy ? accuracyText(accuracy) : 'No real synced lyrics to compare with.',
          ...lines.map((line, i) => {
            const t = timed?.[i];
            const at = t?.timeMs == null ? '-' : `${(t.timeMs / 1000).toFixed(1)}${t.heard ? ' heard' : ' est'}`;
            const truth = real[i] == null ? '' : ` (real ${(real[i]! / 1000).toFixed(1)})`;
            return `${i + 1}. ${at}${truth} ${line}`;
          }),
          `Heard: ${words.map((w) => `${w.word}@${(w.timeMs / 1000).toFixed(1)}`).join(' ')}`,
        ].join('\n');
        setResult({ timed, accuracy, real, report });
      });
    };

    setListening(true);
  };

  const save = async () => {
    if (!result?.timed) return;
    await saveSyncedLyrics(song.id, `${LISTENED_TAG}\n${toLrc(lines, result.timed)}`);
    setDone('saved');
  };

  const playRecording = async () => {
    if (playing) return stopPlayingRef.current?.();
    setNoRecording(false);
    await pauseMusic().catch(() => {});
    const stop = playCapturedAudio((played) => {
      setPlaying(false);
      setNoRecording(!played);
    });
    if (!stop) return;
    stopPlayingRef.current = stop;
    setPlaying(true);
  };
  const recordingButton = fromPhone && canPlayCapturedAudio() && (
    <>
      <View style={styles.choices}>
        <Chip label={playing ? 'Stop the recording' : 'Play the recording'} on={playing} onPress={() => void playRecording()} />
      </View>
      {noRecording && <Text style={styles.note}>Nothing was recorded.</Text>}
    </>
  );

  const sung = result?.timed?.filter((t) => t.timeMs !== null) ?? [];
  const canSave = !!result?.timed && !result.real.some((t) => t !== null);

  const footer = listening ? (
    <DialogButtons onCancel={onClose} confirmText="Stop and show results" onConfirm={() => finishRef.current()} />
  ) : result ? (
    <DialogButtons
      onCancel={onClose}
      cancelText="Close"
      altText={done === 'copied' ? 'Copied' : 'Copy report'}
      onAlt={() => void Clipboard.setStringAsync(result.report).then(() => setDone('copied'))}
      confirmText={canSave ? (done === 'saved' ? 'Saved' : 'Use these timings') : 'Listen again'}
      disabled={done === 'saved'}
      onConfirm={canSave ? () => void save() : start}
    />
  ) : (
    <DialogButtons onCancel={onClose} confirmText="Start" onConfirm={start} disabled={!!blocker} />
  );

  return (
    <Dialog visible title="Sync by listening (test)" icon="mic-outline" onClose={onClose} closeOnOutsideTap={false} scroll footer={footer}>
      {(blocker || error) && <Text style={styles.error}>{blocker ?? error}</Text>}
      {listening ? (
        <>
          <Text style={styles.big}>Listening at {formatSongTime(position)}</Text>
          {!fromPlayer && <Text style={styles.note}>The player hasn't said where the song is, so time counts from Start. Play the song from the beginning.</Text>}
          {silent >= SILENT_SECONDS && <Text style={styles.error}>No sound is coming through. What's playing may not let its sound be captured.</Text>}
          <Text style={styles.note}>Words caught: {wordCount}</Text>
          <Text style={styles.heard}>{heardText || 'Nothing yet'}</Text>
        </>
      ) : result ? (
        <>
          {recordingButton}
          {!result.timed ? (
          <Text style={styles.note}>Nothing it caught ({wordCount} words) fits these lyrics, so there are no timings.</Text>
        ) : (
          <>
            <Text style={styles.big}>
              Heard {sung.filter((t) => t.heard).length} of {sung.length} lines
            </Text>
            <Text style={styles.note}>{result.accuracy ? accuracyText(result.accuracy) : 'The rest are estimated. There are no real synced lyrics to check against.'}</Text>
            {result.timed.map((t, i) =>
              t.timeMs === null ? null : (
                <View key={i} style={styles.row}>
                  <Text style={styles.time}>{formatSongTime(t.timeMs)}</Text>
                  <Text style={[styles.line, !t.heard && styles.estimated]}>{lines[i]}</Text>
                  <Text style={[styles.tag, t.heard && styles.tagHeard]}>{t.heard ? 'Heard' : 'Estimated'}</Text>
                </View>
              ),
            )}
          </>
          )}
        </>
      ) : (
        <>
          {Platform.OS === 'android' && (
            <View style={styles.choices}>
              <Chip label="Phone audio" on={fromPhone} onPress={() => { setFromPhone(true); setError(null); }} />
              <Chip label="Microphone" on={!fromPhone} onPress={() => { setFromPhone(false); setError(null); }} />
            </View>
          )}
          <Text style={styles.note}>
            {fromPhone
              ? 'The app reads the sound the phone is playing, so earbuds are fine. The song goes on from where it is. Android asks to record the screen; only the sound is used.'
              : 'The song goes on from where it is and the phone listens. Use the speaker, not headphones, in a quiet room.'}
          </Text>
          <Text style={styles.note}>Let it play through, then see how much it caught. Nothing changes unless you keep the timings.</Text>
        </>
      )}
    </Dialog>
  );
}

const styles = StyleSheet.create({
  big: { fontSize: 18, fontWeight: '800', color: Colors.text, marginBottom: 6 },
  note: { fontSize: 14, lineHeight: 20, color: Colors.textSecondary, marginBottom: 10 },
  error: { fontSize: 14, lineHeight: 20, color: Colors.text, marginBottom: 10, padding: 10, borderRadius: Radius.card, borderWidth: 1, borderColor: Colors.border },
  heard: { fontSize: 16, lineHeight: 22, color: Colors.text },
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, paddingVertical: 5 },
  time: { fontSize: 13, color: Colors.textMuted, minWidth: 36 },
  line: { flex: 1, fontSize: 14, lineHeight: 19, color: Colors.text },
  estimated: { color: Colors.textSecondary },
  tag: { fontSize: 12, color: Colors.textMuted },
  tagHeard: { color: Colors.primaryLight, fontWeight: '700' },
});
