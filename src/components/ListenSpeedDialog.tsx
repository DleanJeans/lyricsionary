import React, { useRef, useState } from 'react';
import { StyleSheet, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Radius } from '../constants/theme';
import { useBookSettings } from '../store/useBookSettings';
import { DEFAULT_SPEEDS, SPEED_MAX, SPEED_MIN, SPEED_STEP, snapSpeed } from '../utils/books/listen';
import Dialog, { DialogButtons, dialogStyles } from './Dialog';
import SliderTrack from './SliderTrack';
import { Text } from './Text';

// LYR-487: the voice's speed, with a slider, − and +, and five quick speeds you can change. Mounted only while open,
// so on web it lies over the Listening settings it was opened from

/** `onChanged` tells the voice of a new speed, so it goes on at it */
export default function ListenSpeedDialog({ onChanged, onClose }: { onChanged: () => void; onClose: () => void }) {
  const rate = useBookSettings((s) => s.listenRate);
  const speeds = useBookSettings((s) => s.listenSpeeds);
  const setSettings = useBookSettings((s) => s.set);
  /** The quick speeds being changed, and the one the slider moves; null while picking a speed */
  const [edit, setEdit] = useState<{ speeds: number[]; slot: number } | null>(null);
  /** Where the slider is while dragged: the voice takes it when let go, so it doesn't stutter */
  const [drag, setDrag] = useState<number | null>(null);
  const dragged = useRef<number | null>(null);
  const shown = edit ? edit.speeds[edit.slot] : drag ?? rate;

  const setRate = (value: number) => {
    const next = snapSpeed(value);
    if (next === rate) return;
    setSettings({ listenRate: next });
    onChanged();
  };
  const setFavorite = (value: number) => setEdit((e) => e && { ...e, speeds: e.speeds.map((s, i) => (i === e.slot ? snapSpeed(value) : s)) });
  const step = (by: number) => (edit ? setFavorite(shown + by) : setRate(rate + by));
  const slide = (position: number) => {
    const value = snapSpeed(SPEED_MIN + position * (SPEED_MAX - SPEED_MIN));
    if (edit) return setFavorite(value);
    dragged.current = value;
    setDrag(value);
  };
  const release = () => {
    if (dragged.current !== null) setRate(dragged.current);
    dragged.current = null;
    setDrag(null);
  };
  const save = () => {
    if (edit) setSettings({ listenSpeeds: [...edit.speeds].sort((a, b) => a - b) });
    setEdit(null);
  };
  const close = () => {
    save();
    onClose();
  };

  return (
    <Dialog
      visible
      title={edit ? 'Favorite speeds' : 'Reading speed'}
      onClose={close}
      closeButton
      maxWidth={360}
      scroll
      action={
        !edit && (
          <TouchableOpacity onPress={() => setEdit({ speeds, slot: Math.max(0, speeds.indexOf(rate)) })} hitSlop={10} accessibilityRole="button" accessibilityLabel="Edit favorite speeds">
            <Ionicons name="pencil" size={20} color={Colors.textSecondary} />
          </TouchableOpacity>
        )
      }
    >
      <Text style={styles.value}>{`${shown}×`}</Text>
      <View style={styles.sliderRow}>
        <StepButton icon="remove" label="Slower" onPress={() => step(-SPEED_STEP)} />
        <SliderTrack
          style={styles.slider}
          position={(shown - SPEED_MIN) / (SPEED_MAX - SPEED_MIN)}
          onSlide={slide}
          onRelease={release}
          label="Speed"
          min={SPEED_MIN}
          max={SPEED_MAX}
          value={shown}
        />
        <StepButton icon="add" label="Faster" onPress={() => step(SPEED_STEP)} />
      </View>
      <View style={styles.quick}>
        {(edit?.speeds ?? speeds).map((speed, i) => {
          const on = edit ? i === edit.slot : speed === rate;
          return (
            <View key={i} style={styles.column}>
              <TouchableOpacity
                style={[styles.chip, edit ? [styles.chipEdit, on && styles.chipPicked] : on && styles.chipOn]}
                onPress={() => (edit ? setEdit({ ...edit, slot: i }) : setRate(speed))}
                accessibilityRole="button"
                accessibilityLabel={edit ? `Change favorite ${speed}` : `Speed ${speed}`}
                accessibilityState={{ selected: on }}
              >
                <Text style={styles.chipText}>{`${speed}×`}</Text>
              </TouchableOpacity>
              <Text style={styles.note}>{speed === 1 ? 'Normal' : ' '}</Text>
            </View>
          );
        })}
      </View>
      {edit && (
        <>
          <Text style={dialogStyles.hint}>Tap a favorite, then change its speed above.</Text>
          <DialogButtons cancelText="Reset" onCancel={() => setEdit({ ...edit, speeds: DEFAULT_SPEEDS })} confirmText="Done" onConfirm={save} />
        </>
      )}
    </Dialog>
  );
}

function StepButton({ icon, label, onPress }: { icon: 'add' | 'remove'; label: string; onPress: () => void }) {
  return (
    <TouchableOpacity style={styles.stepTap} onPress={onPress} accessibilityRole="button" accessibilityLabel={label}>
      <View style={styles.step}>
        <Ionicons name={icon} size={18} color={Colors.text} />
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  value: { fontSize: 32, fontWeight: '700', color: Colors.text, textAlign: 'center', fontVariant: ['tabular-nums'] },
  sliderRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  stepTap: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  step: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: Colors.surfaceLight },
  slider: { flex: 1 },
  quick: { flexDirection: 'row', gap: 6 },
  column: { flex: 1, alignItems: 'center', gap: 4 },
  // A border in every state, so picking one doesn't move its text
  chip: { alignSelf: 'stretch', height: 36, borderRadius: Radius.chip, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: 'transparent', backgroundColor: Colors.surfaceLight },
  chipOn: { backgroundColor: Colors.primary },
  chipEdit: { borderWidth: 2, borderStyle: 'dashed', borderColor: Colors.textMuted },
  chipPicked: { borderStyle: 'solid', borderColor: Colors.primaryLight, backgroundColor: 'rgba(108,92,231,0.25)' },
  chipText: { fontSize: 13, fontWeight: '600', color: Colors.text },
  note: { fontSize: 11, color: Colors.textSecondary },
});
