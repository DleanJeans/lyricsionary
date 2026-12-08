import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import BusyTouchable from './BusyTouchable';
import { Colors } from '../constants/theme';
import { getWiktionaryPronunciation, type WiktionaryAudio } from '../utils/wiktionary';
import { useStore } from '../store/useStore';
import AudioPlayer, { type AudioPlayerHandle } from './AudioPlayer';
import { Text } from './Text';
import { mainAudioFirst, shortAudioLabels } from '../utils/audioLabels';

interface Props {
  audio: WiktionaryAudio[];
  /** Small pills that sit inline, e.g. next to the IPA */
  compact?: boolean;
  /** Plays the first recording when it shows, e.g. for a listening quiz */
  autoPlay?: boolean;
  /** Called once when the auto-played recording ends (or fails to play) */
  onAutoPlayDone?: () => void;
  /** A recording played by tap (not the auto-play) starts, and its end (or the buttons going away) */
  onReplay?: () => void;
  onReplayEnd?: () => void;
  /** Short accent codes, e.g. "AT" for Austria, always short so the row keeps one height */
  short?: boolean;
  /** Only the first recording, with a button that shows the others */
  collapsed?: boolean;
  /** A saved word whose recordings can be fixed here: wrong ones removed, or all fetched again from Wiktionary */
  wordId?: string;
  /** Wide web listening quizzes: a big play button for the first recording, the recordings as small chips under it */
  big?: boolean;
  /** Shows the star and flag buttons for a saved word; off in Learn's word cards, which still play the starred one first */
  tools?: boolean;
}

/** Buttons that play the word's Wiktionary pronunciation recordings, labeled by accent */
export default function PronunciationAudio({ audio: audioProp, compact: compactProp = false, autoPlay = false, onAutoPlayDone, onReplay, onReplayEnd, short = false, collapsed = false, wordId, big = false, tools = true }: Props) {
  const [expanded, setExpanded] = useState(false);
  const word = useStore((s) => (wordId ? s.words.find((w) => w.id === wordId) : undefined));
  const setWordAudio = useStore((s) => s.setWordAudio);
  const removeWordAudio = useStore((s) => s.removeWordAudio);
  const restoreWordAudio = useStore((s) => s.restoreWordAudio);
  const setWordMainAudio = useStore((s) => s.setWordMainAudio);
  // The saved recordings, so a fix shows at once even where the word was passed in as a snapshot
  const savedAudio = tools ? (word?.audio ?? audioProp) : word?.audio?.length ? word.audio : audioProp;
  // The starred recording goes first, so it's the one that autoplays (and the one a collapsed row shows)
  const mainUrl = word?.mainAudio && savedAudio.some((a) => a.url === word.mainAudio) ? word.mainAudio : undefined;
  const audio = mainAudioFirst(savedAudio, mainUrl);
  // Recordings shown from a fetch (Look Up, word cards) but not saved on the word yet: save them, so the
  // Listening skill and the listening quizzes see them too
  const wordId2 = word?.id;
  const hasSaved = !!word?.audio?.length;
  useEffect(() => {
    if (wordId2 && !hasSaved && audioProp.length > 0) void setWordAudio(wordId2, audioProp);
  }, [wordId2, hasSaved, audioProp, setWordAudio]);
  const [fixing, setFixing] = useState(false);
  // Star mode: tapping a recording makes it the main one (tapping the main one again clears it)
  const [starring, setStarring] = useState(false);
  const star = (url: string) => {
    if (!word) return;
    void setWordMainAudio(word.id, url === mainUrl ? undefined : url);
    setStarring(false);
  };
  const [reloading, setReloading] = useState(false);
  // Set when a fetch came back without any (more) recordings
  const [none, setNone] = useState(false);
  // The last recording flagged, so it can be put back
  const [removed, setRemoved] = useState<{ item: WiktionaryAudio; index: number } | null>(null);
  const reload = async () => {
    if (!word) return;
    setReloading(true);
    setNone(false);
    try {
      const result = await getWiktionaryPronunciation(word.word, word.language);
      if (result) {
        await setWordAudio(word.id, result.audio);
        // Recordings flagged as wrong don't count
        setNone(result.audio.every((a) => word.removedAudio?.includes(a.url)));
      } else {
        setNone(true);
      }
    } catch {
      setNone(true);
    } finally {
      setReloading(false);
    }
  };
  const remove = async (item: WiktionaryAudio, index: number) => {
    if (!word) return;
    // Wiktionary's order, so Undo puts it back where it was
    const at = savedAudio.findIndex((a) => a.url === item.url);
    setRemoved({ item, index: at >= 0 ? at : index });
    await removeWordAudio(word.id, item.url);
    // Look for the next recording right away, so the word isn't left without one
    if (audio.length <= 1) void reload();
  };
  const playerRef = useRef<AudioPlayerHandle>(null);
  const [playingUrl, setPlayingUrl] = useState<string | null>(null);
  const autoDoneRef = useRef(onAutoPlayDone);
  autoDoneRef.current = onAutoPlayDone;
  const replayEndRef = useRef(onReplayEnd);
  replayEndRef.current = onReplayEnd;
  // A tapped recording still playing, so its end (or unmount) is reported once
  const replayingRef = useRef<string | null>(null);
  useEffect(
    () => () => {
      if (replayingRef.current) replayEndRef.current?.();
    },
    [],
  );

  useEffect(() => setPlayingUrl(null), [audio]);
  const shortLabels = short ? shortAudioLabels(audio.map((item) => item.label)) : [];

  // Once per first recording shown
  const firstUrl = audio[0]?.url;
  useEffect(() => {
    if (!autoPlay || !firstUrl) return;
    setPlayingUrl(firstUrl);
    playerRef.current?.play(firstUrl);
    // A recording that never reports its end must not hold the song back for ever
    const timer = setTimeout(() => autoDoneRef.current?.(), 15000);
    return () => clearTimeout(timer);
  }, [autoPlay, firstUrl]);

  if (audio.length === 0 && !word) return null;

  const play = (url: string) => {
    if (onReplay) {
      replayingRef.current = url;
      onReplay();
    }
    setPlayingUrl(url);
    playerRef.current?.play(url);
  };

  const compact = compactProp || (big && audio.length > 0);
  const row = (
    <View style={[styles.row, compact && styles.rowCompact, big && styles.rowBig]}>
      {(collapsed && !expanded && !fixing && !starring ? audio.slice(0, 1) : audio).map((item, index) => {
        const playing = playingUrl === item.url;
        const isMain = item.url === mainUrl;
        const icon = fixing ? 'close-circle' : starring ? (isMain ? 'star' : 'star-outline') : playing ? 'volume-high' : isMain ? 'star' : 'volume-medium-outline';
        const iconColor = playing ? Colors.white : isMain || starring ? Colors.warning : compact ? Colors.primaryLight : Colors.primary;
        return (
          <BusyTouchable spinnerColor={Colors.primaryLight}
            key={item.url}
            style={[styles.button, compact && styles.buttonCompact, isMain && styles.buttonMain, starring && styles.buttonStarring, playing && styles.buttonPlaying]}
            onPress={fixing && word ? () => void remove(item, index) : starring && word ? () => star(item.url) : () => play(item.url)}
            accessibilityRole="button"
            accessibilityLabel={
              starring
                ? `${isMain ? 'Stop autoplaying' : 'Autoplay'} ${item.label || 'this recording'}${isMain ? '' : ' first'}`
                : `Play pronunciation${item.label ? ` (${item.label})` : ''}${isMain ? ', plays first' : ''}`
            }
          >
            <Ionicons name={icon} size={compact ? 14 : 16} color={iconColor} />
            {short ? (
              shortLabels[index] ? (
                <Text style={[styles.buttonText, compact && styles.buttonTextCompact, playing && styles.buttonTextPlaying]}>
                  {shortLabels[index]}
                </Text>
              ) : null
            ) : (
              <Text
                style={[styles.buttonText, compact && styles.buttonTextCompact, playing && styles.buttonTextPlaying]}
              >
                {item.label || (audio.length > 1 ? `Audio ${index + 1}` : 'Audio')}
              </Text>
            )}
          </BusyTouchable>
        );
      })}
      {fixing && word && removed && (
        <BusyTouchable spinnerColor={Colors.primaryLight}
          style={[styles.button, compact && styles.buttonCompact, styles.moreButton]}
          onPress={() => {
            void restoreWordAudio(word.id, removed.item, removed.index);
            setRemoved(null);
            setNone(false);
          }}
          accessibilityRole="button"
          accessibilityLabel="Undo removing the recording"
        >
          <Ionicons name="arrow-undo" size={14} color={Colors.primaryLight} />
          <Text style={[styles.buttonText, compact && styles.buttonTextCompact]}>Undo</Text>
        </BusyTouchable>
      )}
      {(audio.length === 0 || fixing) && word && tools && (
        <BusyTouchable spinnerColor={Colors.primaryLight}
          style={[styles.button, compact && styles.buttonCompact, styles.moreButton]}
          onPress={() => void reload()}
          disabled={reloading}
          accessibilityRole="button"
          accessibilityLabel="Fetch the recordings from Wiktionary again"
        >
          {reloading ? <ActivityIndicator size="small" color={Colors.primaryLight} /> : <Ionicons name="refresh" size={14} color={Colors.primaryLight} />}
          {audio.length === 0 && (
            <Text style={[styles.buttonText, compact && styles.buttonTextCompact]}>{none ? 'No audio found, retry' : 'Fetch audio'}</Text>
          )}
        </BusyTouchable>
      )}
      {tools && word && audio.length > 1 && !fixing && (
        <BusyTouchable spinnerColor={Colors.primaryLight}
          style={[styles.button, compact && styles.buttonCompact, styles.moreButton, starring && styles.starOn]}
          onPress={() => setStarring((on) => !on)}
          hitSlop={6}
          accessibilityRole="button"
          accessibilityLabel={starring ? 'Done choosing the recording to autoplay' : 'Choose the recording to autoplay'}
        >
          <Ionicons name={starring ? 'star' : 'star-outline'} size={14} color={starring ? Colors.background : Colors.primaryLight} />
        </BusyTouchable>
      )}
      {tools && word && audio.length > 0 && !starring && (
        <BusyTouchable spinnerColor={Colors.primaryLight}
          style={[styles.button, compact && styles.buttonCompact, styles.moreButton]}
          onPress={() => setFixing((on) => !on)}
          hitSlop={6}
          accessibilityRole="button"
          accessibilityLabel={fixing ? 'Done fixing recordings' : 'Wrong audio? Remove a recording'}
        >
          <Ionicons name={fixing ? 'checkmark' : 'flag-outline'} size={14} color={Colors.primaryLight} />
        </BusyTouchable>
      )}
      {collapsed && !fixing && !starring && audio.length > 1 && (
        <BusyTouchable spinnerColor={Colors.primaryLight}
          style={[styles.button, compact && styles.buttonCompact, styles.moreButton]}
          onPress={() => setExpanded((open) => !open)}
          hitSlop={6}
          accessibilityRole="button"
          accessibilityLabel={expanded ? 'Show fewer recordings' : `Show ${audio.length - 1} more recordings`}
        >
          <Ionicons name={expanded ? 'chevron-back' : 'chevron-down'} size={14} color={Colors.primaryLight} />
        </BusyTouchable>
      )}
      <AudioPlayer
        ref={playerRef}
        onFinished={(url) => {
          setPlayingUrl((current) => (current === url ? null : current));
          if (replayingRef.current === url) {
            replayingRef.current = null;
            replayEndRef.current?.();
          }
          if (autoPlay && url === firstUrl) autoDoneRef.current?.();
        }}
      />
    </View>
  );
  if (!big || audio.length === 0) return row;
  const bigPlaying = playingUrl !== null;
  return (
    <View style={styles.bigWrap}>
      <BusyTouchable spinnerColor={Colors.primaryLight}
        style={[styles.bigButton, bigPlaying && styles.buttonPlaying]}
        onPress={() => play(audio[0].url)}
        accessibilityRole="button"
        accessibilityLabel="Play the word"
      >
        <Ionicons name={bigPlaying ? 'volume-high' : 'volume-medium-outline'} size={38} color={bigPlaying ? Colors.white : Colors.primaryLight} />
      </BusyTouchable>
      {row}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 8,
  },
  rowBig: {
    justifyContent: 'center',
  },
  bigWrap: {
    alignItems: 'center',
    gap: 14,
    marginTop: 8,
  },
  bigButton: {
    width: 84,
    height: 84,
    borderRadius: 42,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: Colors.primary,
    backgroundColor: 'rgba(108, 92, 231, 0.18)',
  },
  rowCompact: {
    gap: 6,
    marginTop: 0,
  },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: Colors.surface,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  buttonCompact: {
    gap: 4,
    backgroundColor: 'rgba(108, 92, 231, 0.15)',
    borderRadius: 999,
    paddingLeft: 7,
    paddingRight: 9,
    paddingVertical: 3,
    borderWidth: 0,
  },
  moreButton: {
    paddingLeft: 6,
    paddingRight: 6,
  },
  buttonMain: {
    borderWidth: 1,
    borderColor: Colors.warning,
  },
  buttonStarring: {
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: Colors.primary,
    backgroundColor: 'transparent',
  },
  starOn: {
    backgroundColor: Colors.warning,
    borderColor: Colors.warning,
  },
  buttonPlaying: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  buttonText: {
    color: Colors.text,
    fontSize: 14,
  },
  buttonTextCompact: {
    color: Colors.primaryLight,
    fontSize: 12,
  },
  buttonTextPlaying: {
    color: Colors.white,
  },
});
