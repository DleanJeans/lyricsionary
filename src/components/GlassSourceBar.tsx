import React from 'react';
import { ActivityIndicator, StyleSheet, TouchableOpacity, useWindowDimensions, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Animated, { Easing, useAnimatedStyle, useDerivedValue, withTiming } from 'react-native-reanimated';
import { Colors } from '../constants/theme';
import { GLASS_ICON, GLASS_SOURCE_HEIGHT, NARROW_PHONE } from '../utils/glassHeader';
import { GlassPill } from './GlassHeader';
import { TabSwitch, type TabSwitchOption } from './TabSwitch';
import { Text } from './Text';

export type WordSource = 'wiktionary' | 'google';

interface Props {
  options: TabSwitchOption<WordSource>[];
  /** The page that's open; none is lit while the details show */
  open: WordSource | null;
  onPick: (source: WordSource) => void;
  onClose: () => void;
  save: { hidden: boolean; busy: boolean; label: string; onPress: () => void };
}

/** Wide enough for "Save": "Save changes" doesn't fit beside both tabs on a small iPhone, so only a screen reader says it */
const SAVE_WIDTH = 84;
const SAVE_WIDTH_NARROW = 70;
const GAP = 8;

/**
 * The Word Editor's Wiktionary | Google in Liquid Glass at the screen's bottom, with Save beside it (LYR-566). It stays
 * there while a page is open, and the details or the page run behind it. Save comes and goes sideways, so nothing over
 * it moves
 */
export default function GlassSourceBar({ options, open, onPick, onClose, save }: Props) {
  const saveShown = !save.hidden;
  const saveWidth = useWindowDimensions().width < NARROW_PHONE ? SAVE_WIDTH_NARROW : SAVE_WIDTH;
  const room = useDerivedValue(() => withTiming(saveShown ? 1 : 0, { duration: 220, easing: Easing.out(Easing.cubic) }), [saveShown]);
  const saveStyle = useAnimatedStyle(() => ({ width: room.value * saveWidth, marginLeft: room.value * GAP, opacity: room.value }));
  return (
    <View style={styles.row}>
      <GlassPill style={styles.tabs}>
        {open && (
          <TouchableOpacity onPress={onClose} style={styles.down} hitSlop={6} accessibilityRole="button" accessibilityLabel="Back to the Word Editor">
            <Ionicons name="chevron-down" size={20} color={GLASS_ICON} />
          </TouchableOpacity>
        )}
        <View style={styles.fill}>
          <TabSwitch fill glass tall selected={open} onSelect={onPick} options={options} />
        </View>
      </GlassPill>
      <Animated.View style={[styles.saveRoom, saveStyle]} pointerEvents={saveShown ? 'auto' : 'none'} aria-hidden={!saveShown}>
        <TouchableOpacity
          style={[styles.save, { width: saveWidth }]}
          onPress={save.onPress}
          disabled={!saveShown || save.busy}
          accessibilityRole="button"
          accessibilityLabel={save.label}
          accessibilityState={{ busy: save.busy }}
        >
          {save.busy ? <ActivityIndicator size="small" color={Colors.white} /> : <Text style={styles.saveText} numberOfLines={1}>Save</Text>}
        </TouchableOpacity>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', marginHorizontal: 16 },
  tabs: { flex: 1, height: GLASS_SOURCE_HEIGHT, borderRadius: GLASS_SOURCE_HEIGHT / 2, flexDirection: 'row', alignItems: 'center' },
  fill: { flex: 1, minWidth: 0 },
  down: { width: 40, height: GLASS_SOURCE_HEIGHT, paddingLeft: 6, alignItems: 'center', justifyContent: 'center' },
  saveRoom: { height: GLASS_SOURCE_HEIGHT, overflow: 'hidden', borderRadius: GLASS_SOURCE_HEIGHT / 2 },
  // As wide as it gets, so its word doesn't squeeze as it comes
  save: { height: GLASS_SOURCE_HEIGHT, borderRadius: GLASS_SOURCE_HEIGHT / 2, backgroundColor: Colors.primary, alignItems: 'center', justifyContent: 'center' },
  saveText: { color: Colors.white, fontSize: 16, fontWeight: '600' },
});
