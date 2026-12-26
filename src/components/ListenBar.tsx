import React from 'react';
import { StyleSheet, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors, ui } from '../constants/theme';
import { useBookSettings } from '../store/useBookSettings';
import { LISTEN_PAUSES, LISTEN_RATES, nextRate, type BookListener } from '../utils/books/listen';
import type { NoVoice } from '../hooks/useBookListening';
import { DEVICE_VOICE, noVoiceHelp } from '../utils/books/listenVoice';
import Chip from './Chip';
import { dialogStyles } from './Dialog';
import SwitchRow from './SwitchRow';
import { Text } from './Text';

// Listen in Read (LYR-419): the player under the page, its settings, and the button left when the menus are hidden

function BarButton({ icon, label, onPress, size = 21 }: { icon: keyof typeof Ionicons.glyphMap; label: string; onPress: () => void; size?: number }) {
  return (
    <TouchableOpacity style={styles.key} onPress={onPress} accessibilityRole="button" accessibilityLabel={label}>
      <Ionicons name={icon} size={size} color={Colors.text} />
    </TouchableOpacity>
  );
}

export default function ListenBar({ listener, playing, index, total, onOptions, optionsRef }: { listener: BookListener; playing: boolean; index: number; total: number; onOptions: () => void; optionsRef: React.Ref<View> }) {
  const rate = useBookSettings((s) => s.listenRate);
  const setSettings = useBookSettings((s) => s.set);
  return (
    <View style={styles.bar} accessibilityLabel="Listening">
      <View style={styles.track}>
        <View style={[styles.fill, { width: `${total ? (index / total) * 100 : 0}%` }]} />
      </View>
      <View style={styles.status}>
        <Text style={styles.statusText}>{`Sentence ${index} of ${total}`}</Text>
        <Text style={styles.statusText}>{DEVICE_VOICE}</Text>
      </View>
      <View style={styles.keys}>
        <TouchableOpacity
          style={styles.key}
          onPress={() => {
            setSettings({ listenRate: nextRate(rate) });
            listener.changed();
          }}
          accessibilityRole="button"
          accessibilityLabel={`Speed ${rate}, press to change`}
        >
          <Text style={styles.rate}>{`${rate}×`}</Text>
        </TouchableOpacity>
        <BarButton icon="play-skip-back" label="Say the sentence again, twice for the one before" onPress={listener.back} />
        <TouchableOpacity style={[styles.key, styles.play]} onPress={listener.toggle} accessibilityRole="button" accessibilityLabel={playing ? 'Pause' : 'Play'}>
          <Ionicons name={playing ? 'pause' : 'play'} size={21} color={Colors.white} />
        </TouchableOpacity>
        <BarButton icon="play-skip-forward" label="Next sentence" onPress={listener.next} />
        <View ref={optionsRef} collapsable={false}>
          <BarButton icon="options-outline" label="Listening settings" onPress={onOptions} />
        </View>
        <BarButton icon="close" label="Stop listening" onPress={listener.stop} size={22} />
      </View>
    </View>
  );
}

/** In the corner while the menus are hidden, beside the timer */
export function ListenCorner({ listener, playing }: { listener: BookListener; playing: boolean }) {
  return (
    <TouchableOpacity style={styles.corner} onPress={listener.toggle} hitSlop={4} accessibilityRole="button" accessibilityLabel={playing ? 'Pause the voice' : 'Go on listening'}>
      <Ionicons name={playing ? 'pause' : 'play'} size={18} color={Colors.white} />
    </TouchableOpacity>
  );
}

/** Shown while the page is somewhere else than the voice */
export function BackToVoice({ onPress, bottom }: { onPress: () => void; bottom: number }) {
  return (
    <View style={styles.backRow} pointerEvents="box-none">
      <TouchableOpacity style={[styles.back, { bottom }]} onPress={onPress} accessibilityRole="button">
        <Ionicons name="headset-outline" size={16} color={Colors.white} />
        <Text style={styles.backText}>Back to the voice</Text>
      </TouchableOpacity>
    </View>
  );
}

/** A tapped word's button beside Look up, and Word Details': the voice starts at the word's sentence */
export function ListenFromHere({ onPress, style }: { onPress: () => void; style?: object }) {
  return (
    <TouchableOpacity style={[styles.fromHere, style]} onPress={onPress} accessibilityRole="button">
      <Ionicons name="headset-outline" size={16} color={Colors.primaryLight} />
      <Text style={ui.outlineText}>Listen from here</Text>
    </TouchableOpacity>
  );
}

/** What you change while listening: in a sheet on phones, a popover on wide layouts */
export function ListenSettings({ language, hasVersion, noVoice, onChanged, onClose, inSheet }: { language: string | undefined; hasVersion: boolean; noVoice: NoVoice; onChanged: () => void; onClose: () => void; inSheet?: boolean }) {
  const rate = useBookSettings((s) => s.listenRate);
  const pause = useBookSettings((s) => s.listenPause);
  const withVersion = useBookSettings((s) => s.listenVersion);
  const nextChapter = useBookSettings((s) => s.listenNextChapter);
  const setSettings = useBookSettings((s) => s.set);
  return (
    <View style={[styles.panel, inSheet && styles.panelInSheet]}>
      <View style={styles.titleRow}>
        <Text style={styles.title}>Listening</Text>
        <TouchableOpacity onPress={onClose} hitSlop={10} accessibilityRole="button" accessibilityLabel="Close">
          <Ionicons name="close" size={24} color={Colors.text} />
        </TouchableOpacity>
      </View>
      <View style={styles.group}>
        <Text style={dialogStyles.label}>{language ? `${language} voice` : 'Voice'}</Text>
        <Text style={noVoice ? styles.missing : styles.voice}>{noVoice ? noVoiceHelp(noVoice, language) : DEVICE_VOICE}</Text>
      </View>
      <View style={styles.group}>
        <Text style={dialogStyles.label}>Speed</Text>
        <View style={styles.wrap}>
          {LISTEN_RATES.map((r) => (
            <Chip
              key={r}
              label={`${r}×`}
              accessibilityLabel={`Speed ${r}`}
              on={rate === r}
              onPress={() => {
                setSettings({ listenRate: r });
                onChanged();
              }}
            />
          ))}
        </View>
      </View>
      <View style={styles.group}>
        <Text style={dialogStyles.label}>Pause after each sentence</Text>
        <View style={styles.wrap}>
          {LISTEN_PAUSES.map((s) => (
            <Chip key={s} label={s ? `${s}s` : 'None'} accessibilityLabel={s ? `Pause of ${s} seconds` : 'No pause'} on={pause === s} onPress={() => setSettings({ listenPause: s })} />
          ))}
        </View>
      </View>
      {hasVersion && (
        <View style={styles.group}>
          <Text style={dialogStyles.label}>With a version beside</Text>
          <View style={styles.wrap}>
            <Chip label="Book only" on={!withVersion} onPress={() => setSettings({ listenVersion: false })} />
            <Chip label="Then the translation" on={withVersion} onPress={() => setSettings({ listenVersion: true })} />
          </View>
        </View>
      )}
      <SwitchRow label="Go on to the next chapter" hint="Off stops at the chapter's end" value={nextChapter} onValueChange={(on) => setSettings({ listenNextChapter: on })} />
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    alignSelf: 'center',
    width: '100%',
    maxWidth: 440,
    marginTop: 8,
    marginBottom: 8,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surfaceLight,
    overflow: 'hidden',
  },
  track: { height: 3, backgroundColor: Colors.border },
  fill: { height: 3, backgroundColor: Colors.primary },
  status: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', columnGap: 12, paddingHorizontal: 14, paddingTop: 8 },
  statusText: { fontSize: 13, color: Colors.textSecondary, fontVariant: ['tabular-nums'] },
  keys: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 6, paddingVertical: 4 },
  key: { minWidth: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 22 },
  play: { width: 44, backgroundColor: Colors.primary },
  rate: { fontSize: 15, fontWeight: '700', color: Colors.text },
  corner: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: Colors.primary },
  // Takes no room, so the page doesn't move as it comes and goes
  backRow: { height: 0, alignItems: 'center', justifyContent: 'flex-end', zIndex: 15 },
  back: { position: 'absolute', flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 40, paddingHorizontal: 16, borderRadius: 20, backgroundColor: Colors.primary, elevation: 6 },
  backText: { fontSize: 14, fontWeight: '600', color: Colors.white },
  fromHere: ui.outlineButton,
  panel: { gap: 14 },
  panelInSheet: { paddingHorizontal: 20, paddingTop: 4, paddingBottom: 12 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  title: { flex: 1, fontSize: 20, fontWeight: '700', color: Colors.text },
  group: { gap: 8 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  voice: { fontSize: 15, color: Colors.text },
  missing: { fontSize: 15, lineHeight: 21, color: Colors.warning },
});
