import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Platform, StyleSheet, ToastAndroid, View } from 'react-native';
import BusyTouchable from './BusyTouchable';
import { Colors, Radius } from '../constants/theme';
import { getWiktionaryPronunciation, type WiktionaryAudio } from '../utils/wiktionary';
import { useStore } from '../store/useStore';
import AudioPlayer, { type AudioPlayerHandle } from './AudioPlayer';
import { Text } from './Text';
import Dropdown, { MenuItem } from './Dropdown';
import { cleanAudioLabel, mainAudioFirst, shortAudioLabels } from '../utils/audioLabels';
import { isSpeechUrl, parseSpeechUrl, speechLang, withSpeechFallback } from '../utils/speechFallback';
import { speak } from '../services/textToSpeech';
import { cloudClipPlayed, cloudClipUrl, isCloudClipUrl } from '../services/cloudVoice';
import { useCanSpeak } from '../hooks/useCanSpeak';
import { useReplayKeys } from '../hooks/useReplayKeys';
import type { ReplayPlace } from '../utils/replayKeys';
import KeyHint from './KeyHint';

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
  /** Just an icon that plays the first (starred) recording, e.g. under Word Details' word (LYR-332) */
  iconOnly?: boolean;
  /** Shows the star and flag buttons for a saved word; off in Learn's word cards, which still play the starred one first */
  tools?: boolean;
  /**
   * The word or phrase a voice says when there's no recording (or it won't play), in its language.
   * Pass it once the recordings have loaded, so the voice button doesn't flash up first. A saved word
   * whose recordings were fetched uses its own.
   */
  speechText?: string;
  speechLanguage?: string;
  /** A listening quiz's sound: on web, Space plays the first recording again (LYR-648) */
  replayKeys?: ReplayPlace;
  /** Nothing answered yet and no Check step: Enter plays it again too */
  enterReplays?: boolean;
  /** The key named on the play button, Space unless the answer is typed */
  keyHint?: 'Space' | 'Enter';
}

/** Buttons that play the word's Wiktionary pronunciation recordings, labeled by accent */
const VOICE_TIP = 'Text-to-speech';
const showVoiceTip = () => {
  if (Platform.OS === 'android') ToastAndroid.show(VOICE_TIP, ToastAndroid.SHORT);
};

export default function PronunciationAudio({ audio: audioProp, compact: compactProp = false, autoPlay = false, onAutoPlayDone, onReplay, onReplayEnd, short = false, collapsed = false, wordId, big = false, iconOnly = false, tools: toolsProp = true, speechText, speechLanguage, replayKeys, enterReplays = false, keyHint = 'Space' }: Props) {
  const tools = toolsProp && !iconOnly;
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
  const recordings = mainAudioFirst(savedAudio, mainUrl);
  // No recording: one button the device's voice says the word on, marked as a voice
  const voiceText = speechText ?? (word?.audio ? word.word : undefined);
  const headword = word?.word ?? speechText;
  const voiceLanguage = speechLanguage ?? word?.language;
  const voiceOk = useCanSpeak(voiceText ? voiceLanguage : undefined);
  const audio = useMemo(() => withSpeechFallback(recordings, voiceText, voiceLanguage, voiceOk), [recordings, voiceText, voiceLanguage, voiceOk]);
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
    if (recordings.length <= 1) void reload();
  };
  const playerRef = useRef<AudioPlayerHandle>(null);
  const [playingUrl, setPlayingUrl] = useState<string | null>(null);
  const autoDoneRef = useRef(onAutoPlayDone);
  autoDoneRef.current = onAutoPlayDone;
  const replayEndRef = useRef(onReplayEnd);
  replayEndRef.current = onReplayEnd;
  // A tapped recording still playing, so its end (or unmount) is reported once
  const replayingRef = useRef<string | null>(null);
  // Stops the voice this row started, without reporting its end
  const stopVoiceRef = useRef<(() => void) | null>(null);
  // The server's clip being played in a voice's place, and what to say if it won't
  const clipRef = useRef<{ clip: string; url: string; text: string; lang: string } | null>(null);
  useEffect(
    () => () => {
      stopVoiceRef.current?.();
      if (replayingRef.current) replayEndRef.current?.();
    },
    [],
  );

  useEffect(() => setPlayingUrl(null), [audio]);
  const shortLabels = short ? shortAudioLabels(audio.map((item) => item.label), headword) : [];

  // Once per first recording shown
  const firstUrl = audio[0]?.url;
  useEffect(() => {
    if (!autoPlay || !firstUrl) return;
    setPlayingUrl(firstUrl);
    start(firstUrl);
    // A recording that never reports its end must not hold the song back for ever
    const timer = setTimeout(() => autoDoneRef.current?.(), 15000);
    return () => clearTimeout(timer);
  }, [autoPlay, firstUrl]);

  // A recording ended (or a voice finished saying it)
  function finished(url: string) {
    setPlayingUrl((current) => (current === url ? null : current));
    if (replayingRef.current === url) {
      replayingRef.current = null;
      replayEndRef.current?.();
    }
    if (autoPlay && url === firstUrl) autoDoneRef.current?.();
  }

  // A voice's words: the server's clip (LYR-649), or the device's voice where there is none
  function say(text: string, lang: string, url: string) {
    stopVoiceRef.current?.();
    stopVoiceRef.current = null;
    const clip = cloudClipUrl(text, lang);
    if (clip && playerRef.current) {
      clipRef.current = { clip, url, text, lang };
      playerRef.current.play(clip);
    } else deviceSay(text, lang, url);
  }

  function deviceSay(text: string, lang: string, url: string) {
    stopVoiceRef.current = speak(text, lang, () => {
      stopVoiceRef.current = null;
      finished(url);
    });
  }

  function start(url: string) {
    stopVoiceRef.current?.();
    stopVoiceRef.current = null;
    clipRef.current = null;
    const spoken = parseSpeechUrl(url);
    if (spoken) say(spoken.text, spoken.lang, url);
    else playerRef.current?.play(url);
  }

  const rootRef = useRef<View>(null);
  useReplayKeys(rootRef, replayKeys, () => {
    if (audio[0]) play(audio[0].url);
  }, enterReplays);

  // Nothing to play, and no Fetch audio button either
  if (audio.length === 0 && (!word || !tools)) return null;

  const play = (url: string) => {
    if (onReplay) {
      replayingRef.current = url;
      onReplay();
    }
    setPlayingUrl(url);
    start(url);
  };

  const compact = compactProp || iconOnly || (big && audio.length > 0);
  const row = (
    <View ref={big && audio.length > 0 ? undefined : rootRef} style={[styles.row, compact && styles.rowCompact, big && styles.rowBig, iconOnly && styles.rowIconOnly]}>
      {(fixing || starring ? recordings : iconOnly || (collapsed && !expanded) ? audio.slice(0, big && iconOnly ? 0 : 1) : audio).map((item, index) => {
        const playing = playingUrl === item.url;
        const isMain = item.url === mainUrl;
        const voice = isSpeechUrl(item.url);
        const icon = fixing ? 'close-circle' : starring ? (isMain ? 'star' : 'star-outline') : playing ? 'volume-high' : isMain ? 'star' : 'volume-medium-outline';
        const iconColor = playing ? Colors.white : isMain || starring ? Colors.warning : compact ? Colors.primaryLight : Colors.primary;
        const button = (
          <BusyTouchable spinnerColor={Colors.primaryLight}
            key={item.url}
            onLongPress={voice && !fixing && !starring ? showVoiceTip : undefined}
            style={[styles.button, compact && styles.buttonCompact, isMain && styles.buttonMain, starring && styles.buttonStarring, playing && styles.buttonPlaying, iconOnly && styles.buttonIconOnly]}
            onPress={fixing && word ? () => void remove(item, index) : starring && word ? () => star(item.url) : () => play(item.url)}
            accessibilityRole="button"
            accessibilityLabel={
              starring
                ? `${isMain ? 'Stop autoplaying' : 'Autoplay'} ${cleanAudioLabel(item.label, headword) || 'this recording'}${isMain ? '' : ' first'}`
                : voice
                  ? 'Play computer voice (no recording)'
                  : `Play pronunciation${cleanAudioLabel(item.label, headword) ? ` (${cleanAudioLabel(item.label, headword)})` : ''}${isMain ? ', plays first' : ''}`
            }
          >
            <Ionicons name={icon} size={iconOnly ? 18 : compact ? 14 : 16} color={iconColor} />
            {/* A computer voice, not a recording of a person */}
            {voice && <MaterialCommunityIcons name="robot-happy-outline" size={compact ? 13 : 15} color={playing ? Colors.white : Colors.textSecondary} />}
            {iconOnly || (voice && short) ? null : short ? (
              shortLabels[index] ? (
                <Text style={[styles.buttonText, compact && styles.buttonTextCompact, playing && styles.buttonTextPlaying]}>
                  {shortLabels[index]}
                </Text>
              ) : null
            ) : (
              <Text
                style={[styles.buttonText, compact && styles.buttonTextCompact, playing && styles.buttonTextPlaying]}
              >
                {cleanAudioLabel(item.label, headword) || (audio.length > 1 ? `Audio ${index + 1}` : 'Audio')}
              </Text>
            )}
            {replayKeys && !big && index === 0 && !fixing && !starring ? <KeyHint label={keyHint} /> : null}
          </BusyTouchable>
        );
        // Web: a hover tooltip on a layout-neutral div; Android: a toast on long press
        return voice && Platform.OS === 'web' ? React.createElement('div', { key: item.url, title: VOICE_TIP, style: { display: 'contents' } }, button) : button;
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
      {(recordings.length === 0 || fixing) && word && tools && (
        <BusyTouchable spinnerColor={Colors.primaryLight}
          style={[styles.button, compact && styles.buttonCompact, styles.moreButton]}
          onPress={() => void reload()}
          disabled={reloading}
          accessibilityRole="button"
          accessibilityLabel="Fetch the recordings from Wiktionary again"
        >
          {reloading ? <ActivityIndicator size="small" color={Colors.primaryLight} /> : <Ionicons name="refresh" size={14} color={Colors.primaryLight} />}
          {recordings.length === 0 && (
            <Text style={[styles.buttonText, compact && styles.buttonTextCompact]}>{none ? 'No audio found, retry' : 'Fetch audio'}</Text>
          )}
        </BusyTouchable>
      )}
      {/* Choosing the recording to autoplay or flagging a wrong one: done with the button that ends the mode */}
      {tools && word && (starring || fixing) && (
        <BusyTouchable spinnerColor={Colors.primaryLight}
          style={[styles.button, compact && styles.buttonCompact, styles.moreButton, starring && styles.starOn]}
          onPress={() => (starring ? setStarring(false) : setFixing(false))}
          hitSlop={6}
          accessibilityRole="button"
          accessibilityLabel={starring ? 'Done choosing the recording to autoplay' : 'Done fixing recordings'}
        >
          <Ionicons name={starring ? 'star' : 'checkmark'} size={14} color={starring ? Colors.background : Colors.primaryLight} />
        </BusyTouchable>
      )}
      {/* Both start from one ⋮ menu, so the row keeps to one line where it can (LYR-201) */}
      {tools && word && recordings.length > 0 && !starring && !fixing && (
        <Dropdown
          icon="ellipsis-vertical"
          plain
          iconColor={Colors.primaryLight}
          buttonStyle={[styles.button, compact && styles.buttonCompact, styles.moreButton, styles.menuButton]}
          accessibilityLabel="More for these recordings"
        >
          {(close) => (
            <>
              {recordings.length > 1 && (
                <MenuItem kind="action" checked={false} icon="star-outline" iconColor={Colors.warning} label="Choose which plays first" onPress={() => { close(); setStarring(true); }} />
              )}
              <MenuItem kind="action" checked={false} icon="flag-outline" iconColor={Colors.primaryLight} label="Wrong audio? Remove one" onPress={() => { close(); setFixing(true); }} />
            </>
          )}
        </Dropdown>
      )}
      {collapsed && !iconOnly && !fixing && !starring && audio.length > 1 && (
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
        onFinished={(url, failed) => {
          if (isCloudClipUrl(url)) {
            cloudClipPlayed(url, !failed);
            const playing = clipRef.current;
            if (playing?.clip !== url) return;
            clipRef.current = null;
            if (failed) deviceSay(playing.text, playing.lang, playing.url);
            else finished(playing.url);
            return;
          }
          // A recording that won't play (blocked, gone from Commons) is said by the voice instead
          if (failed && voiceOk && voiceText && voiceLanguage && playingUrl === url) say(voiceText, speechLang(voiceLanguage), url);
          else finished(url);
        }}
      />
    </View>
  );
  if (!big || audio.length === 0) return row;
  const bigPlaying = playingUrl !== null;
  return (
    <View ref={rootRef} style={styles.bigWrap}>
      <BusyTouchable spinnerColor={Colors.primaryLight}
        style={[styles.bigButton, bigPlaying && styles.buttonPlaying]}
        onPress={() => play(audio[0].url)}
        accessibilityRole="button"
        accessibilityLabel="Play the word"
      >
        <Ionicons name={bigPlaying ? 'volume-high' : 'volume-medium-outline'} size={38} color={bigPlaying ? Colors.white : Colors.primaryLight} />
        {replayKeys ? <KeyHint label={keyHint} /> : null}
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
  // One button, which never needs a second line; a wrapping row takes the whole width on Android
  rowIconOnly: { flexWrap: 'nowrap' },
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
    borderRadius: Radius.button,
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
  buttonIconOnly: { paddingLeft: 9, paddingRight: 9, paddingVertical: 4, borderWidth: 0 },
  moreButton: {
    paddingLeft: 6,
    paddingRight: 6,
  },
  // The ⋮ takes the pills' height, not the plain dropdown button's
  menuButton: { height: 'auto', alignSelf: 'stretch' },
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
