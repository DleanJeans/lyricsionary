import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, PanResponder, StyleSheet, TouchableOpacity, View } from 'react-native';
import FoldAway, { useSwipe } from './FoldAway';
import { usePersistedState } from '../hooks/usePersistedState';
import { Colors } from '../constants/theme';
import type { SpotifyLyricsSync } from '../hooks/useSpotifyLyricsSync';
import { playingOn } from '../utils/musicSources';
import MusicSourceIcon, { useMusicAccent } from './MusicSourceIcon';
import { Text } from './Text';

const PROGRESS_TICK_MS = 250;

type BarMode = 'full' | 'icons';

function ControlButton({ icon, label, onPress, disabled }: { icon: keyof typeof Ionicons.glyphMap; label: string; onPress: () => void; disabled?: boolean }) {
  return (
    <TouchableOpacity
      style={[styles.control, disabled && styles.controlDisabled]}
      onPress={onPress}
      disabled={disabled}
      hitSlop={6}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      <Ionicons name={icon} size={20} color={Colors.text} />
    </TouchableOpacity>
  );
}

function LabeledButton({ icon, label, onPress, disabled }: { icon: keyof typeof Ionicons.glyphMap; label: string; onPress: () => void; disabled?: boolean }) {
  return (
    <TouchableOpacity style={[styles.labeled, disabled && styles.controlDisabled]} onPress={onPress} disabled={disabled} hitSlop={6} accessibilityRole="button" accessibilityLabel={label}>
      <Ionicons name={icon} size={20} color={Colors.text} />
      <Text style={styles.caption}>{label}</Text>
    </TouchableOpacity>
  );
}

function TogglePill({
  icon,
  label,
  on,
  onPress,
  accent,
  compact,
  badge,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  on?: boolean;
  onPress: () => void;
  accent?: boolean;
  /** Icon only, for the folded bar; the label stays as the accessibility label */
  compact?: boolean;
  badge?: string;
}) {
  const color = useMusicAccent();
  return (
    <TouchableOpacity
      style={[styles.pill, compact && styles.pillCompact, on && { backgroundColor: color, borderColor: color }, accent && styles.pillAccent]}
      onPress={onPress}
      hitSlop={4}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={on === undefined ? undefined : { selected: on }}
    >
      <Ionicons name={icon} size={14} color={on ? '#000' : Colors.text} />
      {compact ? (
        badge ? <Text style={[styles.pillText, on && { color: '#000' }]}>{badge}</Text> : null
      ) : (
        <Text style={[styles.pillText, on && { color: '#000' }]}>{label}</Text>
      )}
    </TouchableOpacity>
  );
}

/** A bar that glides to each new progress instead of jumping, and snaps when the line changes or goes back */
/**
 * The playing line's progress bar. It moves itself a few times a second (progressAt) rather than Learn
 * drawing everything again to move it.
 */
function LineProgress({ value: drawnValue, line, playing, progressAt }: { value: number; line: number | null; playing: boolean; progressAt?: (at: number) => number }) {
  const [tickValue, setTickValue] = useState(drawnValue);
  const progressAtRef = useRef(progressAt);
  progressAtRef.current = progressAt;
  useEffect(() => {
    setTickValue(drawnValue);
    if (!playing || !progressAtRef.current) return;
    const timer = setInterval(() => {
      const at = progressAtRef.current;
      if (at) setTickValue(at(Date.now()));
    }, PROGRESS_TICK_MS);
    return () => clearInterval(timer);
  }, [drawnValue, line, playing]);
  const accent = useMusicAccent();
  const value = progressAt ? tickValue : drawnValue;
  const anim = useRef(new Animated.Value(value)).current;
  const prev = useRef({ value, line });
  useEffect(() => {
    const before = prev.current;
    prev.current = { value, line };
    anim.stopAnimation();
    if (line !== before.line || value < before.value || !playing) {
      anim.setValue(value);
      return;
    }
    Animated.timing(anim, { toValue: value, duration: 450, easing: Easing.linear, useNativeDriver: false }).start();
  }, [value, line, playing, anim]);
  return (
    <View style={styles.track}>
      <Animated.View style={[styles.trackFill, { backgroundColor: accent, width: anim.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }) }]} />
    </View>
  );
}

/** The music controls above the lyrics in Learn: play the song, then replay, step and play by line */
function SpotifyBarBody({
  sync,
  selectedLineIndex,
  follow,
  onToggleFollow,
  onDictation,
  onSayLine,
  onHide,
  folded,
  children,
}: {
  sync: SpotifyLyricsSync;
  /** The line of the tapped word, to play from */
  selectedLineIndex: number | null;
  follow: boolean;
  onToggleFollow: () => void;
  /** Hides the line and plays it, to write it down */
  onDictation?: (lineIndex: number) => void;
  /** Opens Say the line for the selected line (LYR-211) */
  onSayLine?: (lineIndex: number) => void;
  /** The song's due words, to review from the bar while it plays */
  /** A second swipe up, on the already folded bar, slides the whole bar away */
  onHide: () => void;
  /** Shown as icons for now, whatever was picked, e.g. to leave room for the word card under a video */
  folded?: boolean;
  /** More under the controls, folded away with them */
  children?: React.ReactNode;
}) {
  const accent = useMusicAccent();
  const { source } = sync;
  // full: everything; icons: header, progress and the buttons as icons. Remembered across launches
  const [mode, setMode] = usePersistedState<BarMode>('@lyricsionary_spotify_bar_mode', 'full', (v): v is BarMode => v === 'full' || v === 'icons');
  const collapsed = folded || mode !== 'full';
  // 1 with the transport out, 0 folded away: it slides and fades with it
  const open = useRef(new Animated.Value(1)).current;
  const [controlsHeight, setControlsHeight] = React.useState<number | null>(null);
  useEffect(() => {
    Animated.timing(open, { toValue: collapsed ? 0 : 1, duration: 220, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
  }, [collapsed, open]);
  // Swipe up folds a step, again slides the bar away; swipe down unfolds a step
  const swipe = useSwipe(
    () => (mode === 'full' ? setMode('icons') : onHide()),
    () => setMode('full')
  );
  // Line, dictation and loop only work once this song plays
  const canPlaySelected = sync.isThisSong && selectedLineIndex !== null && sync.times[selectedLineIndex] != null;
  // Loops the tapped word's line, or else the one playing
  const lineToLoop = canPlaySelected ? selectedLineIndex : sync.isThisSong ? sync.currentLine : null;
  const looping = sync.loopLine !== null;
  // Only the error shows here; every other state (no synced lyrics, not playing) lives in the header's music menu
  const status = sync.error;
  return (
    <View style={styles.container}>
      {status ? (
        <>
          <Text style={styles.status}>
            {status}
          </Text>
          <TouchableOpacity onPress={sync.clearError} hitSlop={8} accessibilityRole="button" accessibilityLabel="Hide this">
            <Ionicons name="close" size={16} color={Colors.textMuted} />
          </TouchableOpacity>
        </>
      ) : null}
      {sync.timings === 'ready' && sync.isThisSong && (
        <View style={styles.full} {...swipe.panHandlers}>
          <View style={styles.headRow}>
            <TouchableOpacity
              style={styles.headTouch}
              onPress={() => setMode(mode === 'full' ? 'icons' : 'full')}
              hitSlop={6}
              accessibilityRole="button"
              accessibilityLabel={mode === 'full' ? 'Fold the music controls to icons' : 'Show the music controls'}
            >
              {source.id === 'spotify' ? <Ionicons name="musical-note" size={14} color={Colors.spotify} /> : <MusicSourceIcon source={source.id} size={16} />}
              <Text style={[styles.headText, { flex: 1 }]} numberOfLines={1}>
                {sync.currentLine !== null ? `Line ${sync.currentLine + 1} of ${sync.times.length}` : 'Between lines'}
              </Text>
              <Text style={styles.headState}>{looping ? `Looping ×${sync.loopCount}` : `${sync.isPlaying ? 'Playing' : 'Paused'}${source.id === 'phone' ? ` on ${playingOn(source, sync.appName)}` : ''}`}</Text>
              <Ionicons name={mode === 'full' ? 'chevron-up' : 'chevron-down'} size={16} color={Colors.textSecondary} />
            </TouchableOpacity>
            {collapsed && (
              <TouchableOpacity
                style={[styles.miniPlay, { backgroundColor: accent }]}
                onPress={() => void sync.togglePlay()}
                hitSlop={6}
                accessibilityRole="button"
                accessibilityLabel={sync.isPlaying ? 'Pause' : 'Play'}
              >
                <Ionicons name={sync.isPlaying ? 'pause' : 'play'} size={14} color="#000" />
              </TouchableOpacity>
            )}
          </View>
          <LineProgress value={sync.lineProgress} line={sync.currentLine} playing={sync.isPlaying} progressAt={sync.lineProgressAt} />
          <Animated.View
            style={{
              overflow: 'hidden',
              opacity: open,
              height: controlsHeight === null ? undefined : open.interpolate({ inputRange: [0, 1], outputRange: [0, controlsHeight] }),
            }}
            pointerEvents={collapsed ? 'none' : 'auto'}
          >
            <View
              style={[styles.controlsBody, controlsHeight !== null && styles.controlsMeasured]}
              onLayout={(e) => setControlsHeight(e.nativeEvent.layout.height)}
            >
          <View style={styles.transport}>
            <LabeledButton icon="play-skip-back" label="Prev line" onPress={() => void sync.stepLine(-1)} />
            <LabeledButton icon="refresh" label="Restart line" onPress={() => void sync.replayLine()} disabled={sync.currentLine === null} />
            <TouchableOpacity
              style={[styles.big, { backgroundColor: accent }]}
              onPress={() => void sync.togglePlay()}
              accessibilityRole="button"
              accessibilityLabel={sync.isPlaying ? 'Pause' : 'Play'}
            >
              <Ionicons name={sync.isPlaying ? 'pause' : 'play'} size={24} color="#000" />
            </TouchableOpacity>
            <LabeledButton icon="play-skip-forward" label="Next line" onPress={() => void sync.stepLine(1)} />
          </View>
            </View>
          </Animated.View>
          <View style={[styles.toggles, { paddingTop: 10 }]}>
            {(looping || lineToLoop !== null) && (
              <TogglePill
                compact={collapsed}
                icon="repeat"
                label={looping && sync.loopCount > 0 ? `Loop line · ${sync.loopCount}` : 'Loop line'}
                badge={looping && sync.loopCount > 0 ? String(sync.loopCount) : undefined}
                on={looping}
                onPress={() => sync.toggleLoop(lineToLoop)}
              />
            )}
            {source.repeat && <TogglePill compact={collapsed} icon="infinite" label="On repeat" on={sync.repeating} onPress={() => void sync.toggleRepeat()} />}
            <TogglePill compact={collapsed} icon={follow ? 'locate' : 'locate-outline'} label="Auto-scroll" on={follow} onPress={onToggleFollow} />
            {canPlaySelected && <TogglePill compact={collapsed} icon="play" label="Play line" onPress={() => void sync.seekToLine(selectedLineIndex!)} accent />}
            {canPlaySelected && onDictation && source.listening && <TogglePill compact={collapsed} icon="create-outline" label="Dictate" onPress={() => onDictation(selectedLineIndex!)} accent />}
            {canPlaySelected && onSayLine && <TogglePill compact={collapsed} icon="mic-outline" label="Say line" onPress={() => onSayLine(selectedLineIndex!)} accent />}
          </View>
          {!collapsed && children}
        </View>
      )}
    </View>
  );
}

export default function SpotifyBar({
  hidden,
  onHiddenChange,
  ...props
}: Omit<React.ComponentProps<typeof SpotifyBarBody>, 'onHide'> & { hidden: boolean; onHiddenChange: (hidden: boolean) => void }) {
  const away = hidden;
  return (
    <FoldAway collapsed={away}>
      <SpotifyBarBody {...props} onHide={() => onHiddenChange(true)} />
    </FoldAway>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: 16,
    marginTop: 8,
    marginBottom: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  status: {
    flex: 1,
    fontSize: 12,
    color: Colors.textSecondary,
  },
  controls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  // With the whole song's controls there's no status, so they share the row instead of running past its end
  controlsFull: {
    flex: 1,
    justifyContent: 'space-between',
    gap: 2,
  },
  control: {
    padding: 2,
  },
  full: { flex: 1, paddingVertical: 4 },
  controlsBody: { gap: 10, paddingTop: 10 },
  controlsMeasured: { position: 'absolute', left: 0, right: 0, top: 0 },
  headRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  headTouch: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6 },
  miniPlay: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  headText: { fontSize: 12, fontWeight: '700', color: Colors.text },
  headState: { fontSize: 12, color: Colors.textSecondary },
  track: { marginTop: 10, height: 4, borderRadius: 2, backgroundColor: Colors.surfaceLight, overflow: 'hidden' },
  trackFill: { height: 4 },
  transport: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 22 },
  labeled: { alignItems: 'center', gap: 2, minWidth: 56 },
  caption: { fontSize: 10, color: Colors.textSecondary },
  big: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  toggles: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999, borderWidth: 1, borderColor: Colors.border },
  pillCompact: { paddingHorizontal: 9, paddingVertical: 7, minWidth: 36, justifyContent: 'center' },
  pillAccent: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  pillText: { fontSize: 12, fontWeight: '700', color: Colors.text },
  repeatOn: { backgroundColor: Colors.spotify, borderRadius: 999 },
  controlDisabled: {
    opacity: 0.4,
  },
  queue: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  queueText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.text,
  },
  fromLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    backgroundColor: Colors.spotify,
  },
  loop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    paddingHorizontal: 4,
    paddingVertical: 2,
    borderRadius: 8,
  },
  loopOn: {
    backgroundColor: Colors.spotify,
  },
  loopCount: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.white,
  },
  fromLineText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.white,
  },
});
