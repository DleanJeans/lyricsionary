import { quizBadgeText } from '../utils/quizBadge';
import { shortcut } from '../utils/webShortcuts';
import React from 'react';
import { StyleSheet, TouchableOpacity, useWindowDimensions, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Text } from './Text';
import { Colors, Opacity } from '../constants/theme';
import { GLASS_BAR_HEIGHT, GLASS_ICON, GLASS_SOURCE_HEIGHT, NARROW_PHONE } from '../utils/glassHeader';

export interface TabSwitchOption<K extends string> {
  key: K;
  label: string;
  icon?: keyof typeof Ionicons.glyphMap;
  badge?: number;
  /** With badge: shown as badge/badgeTotal */
  badgeTotal?: number;
  disabled?: boolean;
  /** On a pill: an orange warning icon after the name (LYR-368) */
  warning?: boolean;
  /** With underline: a yellow dot, for a tab with unsaved edits (LYR-332) */
  dot?: boolean;
  /** A red dot on the tab's corner for something new there, said as this to a screen reader (LYR-668) */
  newDot?: string;
  accessibilityLabel?: string;
  /** Web: Alt and this key pick the tab (LYR-474) */
  shortcut?: string;
  /** On a pill: a control right after this tab, e.g. Learn's "Opened lately" chevron (LYR-494) */
  trailing?: React.ReactNode;
}

/** The pill tab switch used by Learn's Song | Quiz | Write, and Words' Saved | Top | Unsaved, so every tab row looks the same */
export function TabSwitch<K extends string>({ options, selected, onSelect, fill = false, fit = false, short = false, underline = false, compact = false, stacked = false, cycleKey, glass = false, tall = false }: {
  options: TabSwitchOption<K>[];
  /** null: none is lit */
  selected: K | null;
  onSelect: (key: K) => void;
  /** Stretch the tabs across the full width */
  fill?: boolean;
  /** With fill: each tab as wide as its name, sharing the room left, for a row too narrow for equal tabs (LYR-368) */
  fit?: boolean;
  /** Only the open tab shows its name, the others are icons (with their badge), for rows shared with buttons */
  short?: boolean;
  /** Full-width tabs over a line, the open one underlined (Write's Write | Translate | Saved, LYR-190) */
  underline?: boolean;
  /** Tighter padding and text, so two switches fit side by side on a phone (Review picker's Prioritize most | Recently saved) */
  compact?: boolean;
  /** With underline: each icon above its name, so Settings' six tabs fit a phone (LYR-306) */
  stacked?: boolean;
  /** Web: Alt and this key pick the tab after the open one, round the row (LYR-474) */
  cycleKey?: string;
  /** On a piece of Liquid Glass, as tall as it: nothing drawn behind the tabs but the open one's plain fill (LYR-566) */
  glass?: boolean;
  /** With glass: as tall as the Word Editor's bar */
  tall?: boolean;
}) {
  // Many Android phones are 360 wide: the named tabs leave less room around their names
  const narrow = useWindowDimensions().width < NARROW_PHONE && (compact || tall);
  const next = options[(options.findIndex((o) => o.key === selected) + 1) % options.length]?.key;
  const keyOf = (o: TabSwitchOption<K>) => o.shortcut ?? (cycleKey && o.key === next ? cycleKey : undefined);
  if (underline) {
    return (
      <View style={styles.lineRow} accessibilityRole="tablist">
        {options.map((o) => {
          const on = o.key === selected && !o.disabled;
          return (
            <TouchableOpacity
              key={o.key}
              {...(keyOf(o) && shortcut(keyOf(o)!))}
              style={[styles.lineTab, stacked && styles.lineTabStacked, on && styles.lineTabOn, o.disabled && styles.optionOff]}
              onPress={() => onSelect(o.key)}
              disabled={o.disabled}
              accessibilityRole="tab"
              accessibilityState={{ selected: on, disabled: !!o.disabled }}
              accessibilityLabel={`${o.accessibilityLabel ?? o.label}${o.dot ? ', unsaved edits' : ''}${o.newDot ? `, ${o.newDot}` : ''}`}
            >
              {o.icon ? <Ionicons name={o.icon} size={stacked ? 20 : 15} color={on ? (stacked ? Colors.primaryLight : Colors.white) : Colors.textSecondary} /> : null}
              {/* Large system text shrinks to fit rather than being cut */}
              <Text style={[styles.lineText, stacked && styles.lineTextStacked, on && styles.textOn]} {...(stacked && { numberOfLines: 1, adjustsFontSizeToFit: true, minimumFontScale: 0.7 })}>{o.label}</Text>
              {o.dot ? <View style={styles.dot} /> : null}
              {o.newDot ? <View style={[styles.newDot, stacked && styles.newDotStacked]} /> : null}
              {o.badge && o.badge > 0 ? (
                <View style={styles.lineBadge}>
                  <Text style={styles.lineBadgeText}>{quizBadgeText(o.badge, o.badgeTotal)}</Text>
                </View>
              ) : null}
            </TouchableOpacity>
          );
        })}
      </View>
    );
  }
  return (
    <View style={[styles.switch, fill && styles.fill, glass && styles.switchGlass, tall && styles.switchTall]} accessibilityRole="tablist">
      {options.map((o) => {
        const on = o.key === selected && !o.disabled;
        const iconOnly = short && o.key !== selected && !!o.icon;
        const tab = (
          <TouchableOpacity
            key={o.key}
            {...(keyOf(o) && shortcut(keyOf(o)!))}
            style={[styles.option, fill && !fit && styles.optionFill, iconOnly && styles.optionShort, compact && styles.optionCompact, fit && styles.optionFit, glass && styles.optionGlass, glass && compact && styles.optionGlassCompact, glass && narrow && styles.optionGlassNarrow, glass && iconOnly && styles.optionGlassShort, on && styles.optionOn, o.disabled && styles.optionOff]}
            onPress={() => onSelect(o.key)}
            disabled={o.disabled}
            hitSlop={4}
            accessibilityRole="tab"
            accessibilityState={{ selected: on, disabled: !!o.disabled }}
            accessibilityLabel={o.newDot ? `${o.accessibilityLabel ?? o.label}, ${o.newDot}` : o.accessibilityLabel ?? o.label}
          >
            {o.icon ? <Ionicons name={o.icon} size={glass ? (iconOnly ? 18 : 16) : 14} color={on ? Colors.white : glass ? GLASS_ICON : Colors.textSecondary} /> : null}
            {iconOnly ? null : <Text style={[styles.text, compact && styles.textCompact, glass && styles.textGlass, on && styles.textOn]} numberOfLines={1}>{o.label}</Text>}
            {o.newDot ? <View style={styles.newDot} /> : null}
            {o.warning ? <Ionicons name="warning" size={12} color={Colors.orange} /> : null}
            {o.badge && o.badge > 0 ? (
              <View style={[styles.badge, on && styles.badgeOn]}>
                <Text style={[styles.badgeText, on && styles.textOn]}>{quizBadgeText(o.badge, o.badgeTotal)}</Text>
              </View>
            ) : null}
          </TouchableOpacity>
        );
        return o.trailing ? (
          <React.Fragment key={o.key}>
            {tab}
            {o.trailing}
          </React.Fragment>
        ) : (
          tab
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  switch: {
    flexDirection: 'row',
    height: 30,
    padding: 2,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
  },
  fill: { alignSelf: 'stretch' },
  switchGlass: { height: GLASS_BAR_HEIGHT, padding: 4, borderWidth: 0, backgroundColor: 'transparent' },
  switchTall: { height: GLASS_SOURCE_HEIGHT },
  optionGlass: { justifyContent: 'center', gap: 5, paddingHorizontal: 11, borderRadius: GLASS_BAR_HEIGHT / 2 },
  // Three names beside two buttons on a small iPhone
  optionGlassCompact: { paddingHorizontal: 9 },
  optionGlassNarrow: { paddingHorizontal: 6, gap: 4 },
  optionGlassShort: { minWidth: 32, paddingHorizontal: 7 },
  textGlass: { fontSize: 14, color: GLASS_ICON },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    borderRadius: 13,
  },
  optionCompact: { paddingHorizontal: 6 },
  textCompact: { fontSize: 12 },
  optionShort: { paddingHorizontal: 8 },
  optionFill: { flex: 1, justifyContent: 'center' },
  // No `flex: 1` here: its zero basis would give every tab the same width
  optionFit: { flexGrow: 1, justifyContent: 'center', gap: 2, paddingHorizontal: 0 },
  optionOn: { backgroundColor: Colors.primary },
  optionOff: { opacity: Opacity.disabled },
  text: { fontSize: 13, fontWeight: '600', color: Colors.textSecondary },
  textOn: { color: Colors.white },
  badge: { minWidth: 18, paddingHorizontal: 4, borderRadius: 8, backgroundColor: 'rgba(162,155,254,0.18)', alignItems: 'center' },
  badgeOn: { backgroundColor: 'rgba(255,255,255,0.22)' },
  badgeText: { fontSize: 11, fontWeight: '700', color: Colors.primaryLight },
  lineRow: { flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: Colors.border },
  lineTab: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, paddingVertical: 9, borderBottomWidth: 2, borderBottomColor: 'transparent', marginBottom: -1 },
  lineTabStacked: { flexDirection: 'column', gap: 3, paddingTop: 4, paddingBottom: 8, minHeight: 48 },
  lineTextStacked: { fontSize: 11 },
  lineTabOn: { borderBottomColor: Colors.primary },
  lineText: { fontSize: 14, fontWeight: '600', color: Colors.textSecondary },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: Colors.warning },
  newDot: { position: 'absolute', top: 3, right: 3, width: 9, height: 9, borderRadius: 5, backgroundColor: Colors.danger },
  // Over the icon's corner, which is in the middle of the tab
  newDotStacked: { right: undefined, left: '50%', marginLeft: 8 },
  lineBadge: { backgroundColor: Colors.primary, borderRadius: 7, paddingHorizontal: 5, minWidth: 18, alignItems: 'center' },
  lineBadgeText: { fontSize: 11, fontWeight: '700', color: Colors.white },
});
