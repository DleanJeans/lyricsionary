import { Ionicons } from '@expo/vector-icons';
import { shortcut } from '../utils/webShortcuts';
import React, { useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, useWindowDimensions, View, type StyleProp, type ViewStyle } from 'react-native';
import AppModal from './AppModal';
import { Colors, Opacity, Radius } from '../constants/theme';
import { Text } from './Text';

type IoniconName = keyof typeof Ionicons.glyphMap;

interface DropdownProps {
  /** Before the label: an icon name, or a node such as a flag */
  icon?: IoniconName | React.ReactNode;
  label?: string;
  /** Shows the button filled, e.g. while a filter in it is on */
  selected?: boolean;
  /** No border, fill or ▾, e.g. the language flag in the title row */
  plain?: boolean;
  /** Text with an icon and ▾ but no border or fill, e.g. the sort in a slim toolbar line */
  link?: boolean;
  accessibilityLabel: string;
  /** The button's own look in place of the plain one's, e.g. a ⋮ shaped like the recording pills beside it */
  buttonStyle?: StyleProp<ViewStyle>;
  /** The ⋮ icon's color, with a custom buttonStyle */
  iconColor?: string;
  /** Shows a ✕ in the ▾'s place that clears the filter the button names */
  onClear?: () => void;
  clearLabel?: string;
  /** Web: Alt and this key open it (LYR-474) */
  shortcutKey?: string;
  /** The menu's items; `close` closes the menu */
  children: (close: () => void) => React.ReactNode;
}

/** A small button with a ▾ that opens its menu right under it */
export default function Dropdown({ icon, label, selected = false, plain = false, link = false, accessibilityLabel, buttonStyle, iconColor, onClear, clearLabel, shortcutKey, children }: DropdownProps) {
  const buttonRef = useRef<View>(null);
  // The anchor outlives `shown`: the menu keeps its place while the Modal fades out (LYR-324)
  const [anchor, setAnchor] = useState<{ x: number; y: number; width: number; height: number } | null>(null);
  const [shown, setShown] = useState(false);
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const open = () =>
    buttonRef.current?.measureInWindow((x, y, width, height) => {
      setAnchor({ x, y, width, height });
      setShown(true);
    });
  const close = () => setShown(false);
  const color = iconColor ?? (selected ? Colors.white : link ? Colors.primaryLight : Colors.textSecondary);
  const menuWidth = 240;
  // Lined up with the button's left edge, moved left when that would run off the screen
  const left = anchor ? Math.max(8, Math.min(anchor.x, windowWidth - menuWidth - 8)) : 0;
  const top = anchor ? anchor.y + anchor.height + 4 : 0;
  return (
    <>
      <Pressable
        ref={buttonRef}
        {...(shortcutKey && shortcut(shortcutKey))}
        onPress={open}
        style={({ pressed }) => [
          plain ? styles.plainButton : link ? styles.linkButton : styles.button,
          selected && styles.buttonSelected,
          buttonStyle,
          pressed && styles.pressed,
        ]}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        accessibilityState={{ expanded: shown, selected }}
      >
        {typeof icon === 'string' ? <Ionicons name={icon as IoniconName} size={15} color={color} /> : icon}
        {!!label && (
          <Text style={[styles.label, plain && styles.plainLabel, link && styles.linkLabel, selected && styles.labelSelected]} numberOfLines={1}>
            {label}
          </Text>
        )}
        {onClear ? (
          <Pressable onPress={onClear} hitSlop={10} accessibilityRole="button" accessibilityLabel={clearLabel}>
            <Ionicons name="close" size={15} color={color} />
          </Pressable>
        ) : !plain && <Ionicons name="chevron-down" size={13} color={selected ? Colors.white : link ? Colors.primaryLight : Colors.textMuted} />}
      </Pressable>
      <AppModal visible={shown} transparent animationType="fade" onRequestClose={close}>
        <Pressable style={styles.overlay} onPress={close} accessibilityLabel="Close menu">
          <Pressable style={[styles.menu, { top, left, width: menuWidth, maxHeight: windowHeight - top - 24 }]}>
            <ScrollView bounces={false}>{children(close)}</ScrollView>
          </Pressable>
        </Pressable>
      </AppModal>
    </>
  );
}

interface MenuItemProps {
  icon?: IoniconName | React.ReactNode;
  iconColor?: string;
  label: string;
  /** A small muted icon right after the label, e.g. eye-off on a language left out of Review */
  labelIcon?: IoniconName;
  /** Read out with the label when labelIcon is shown, e.g. "left out of Review and level" */
  labelIconHint?: string;
  /** A small node right after the label, e.g. a language's CEFR level pill */
  badge?: React.ReactNode;
  /** Read out with the label when badge is shown, e.g. "level B1" */
  badgeHint?: string;
  /** Shown at the end, e.g. how many words it'd show */
  count?: number;
  checked: boolean;
  /** A check for a filter that's on or off, a dot for one choice out of a few, or a plain action with no mark */
  kind?: 'check' | 'radio' | 'action';
  onPress: () => void;
}

export function MenuItem({ icon, iconColor = Colors.textSecondary, label, labelIcon, labelIconHint, badge, badgeHint, count, checked, kind = 'check', onPress }: MenuItemProps) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.item, checked && styles.itemChecked, pressed && styles.pressed]}
      accessibilityRole={kind === 'radio' ? 'radio' : kind === 'action' ? 'button' : 'checkbox'}
      accessibilityState={kind === 'action' ? undefined : { checked }}
      accessibilityLabel={[label, badge ? badgeHint : undefined, labelIcon ? labelIconHint : undefined].filter(Boolean).join(', ')}
    >
      {kind === 'action' ? null : <View style={styles.mark}>
        {kind === 'radio' ? (
          <Ionicons name={checked ? 'radio-button-on' : 'radio-button-off'} size={16} color={checked ? Colors.primaryLight : Colors.textMuted} />
        ) : checked ? (
          <Ionicons name="checkmark" size={17} color={Colors.primaryLight} />
        ) : null}
      </View>}
      {typeof icon === 'string' ? <Ionicons name={icon as IoniconName} size={17} color={iconColor} /> : icon}
      {labelIcon || badge ? (
        <View style={styles.labelRow}>
          <Text style={styles.rowLabel} numberOfLines={1}>{label}</Text>
          {badge}
          {labelIcon && <Ionicons name={labelIcon} size={14} color={Colors.textMuted} />}
        </View>
      ) : (
        <Text style={styles.itemLabel} numberOfLines={1}>{label}</Text>
      )}
      {count !== undefined && <Text style={styles.count}>{count}</Text>}
    </Pressable>
  );
}

export function MenuSwitch({ icon, label, value, onValueChange }: { icon: IoniconName; label: string; value: boolean; onValueChange: (value: boolean) => void }) {
  return (
    <Pressable
      onPress={() => onValueChange(!value)}
      style={styles.item}
      accessibilityRole="switch"
      accessibilityState={{ checked: value }}
      accessibilityLabel={label}
    >
      <View style={styles.mark} />
      <Ionicons name={icon} size={17} color={Colors.textSecondary} />
      {/* The whole label wraps onto more lines instead of cutting off with "..." beside the switch */}
      <Text style={[styles.itemLabel, styles.switchLabel]}>{label}</Text>
      <Switch
        value={value}
        onValueChange={onValueChange}
        trackColor={{ false: Colors.border, true: Colors.primary }}
        thumbColor={Colors.white}
      />
    </Pressable>
  );
}

export function MenuHeader({ title }: { title: string }) {
  return <Text style={styles.header}>{title}</Text>;
}

export function MenuDivider() {
  return <View style={styles.divider} />;
}

const styles = StyleSheet.create({
  // The app's filter chip shape (LYR-183)
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    height: 32,
    paddingHorizontal: 10,
    borderRadius: Radius.chip,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    flexShrink: 1,
    minWidth: 0,
  },
  plainButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    height: 40,
    paddingHorizontal: 6,
    borderRadius: 10,
  },
  linkButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    height: 28,
    paddingHorizontal: 4,
    flexShrink: 1,
    minWidth: 0,
  },
  linkLabel: {
    color: Colors.primaryLight,
    fontWeight: '600',
  },
  buttonSelected: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  pressed: {
    opacity: Opacity.pressed,
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.textSecondary,
    flexShrink: 1,
  },
  plainLabel: { color: Colors.text, fontWeight: '400' },
  labelSelected: {
    color: Colors.white,
    fontWeight: '600',
  },
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.35)',
  },
  menu: {
    position: 'absolute',
    backgroundColor: Colors.surfaceLight,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#3A3A58',
    padding: 6,
    shadowColor: '#000',
    shadowOpacity: 0.5,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 12,
  },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 40,
    paddingHorizontal: 8,
    borderRadius: 9,
  },
  itemChecked: {
    backgroundColor: 'rgba(108,92,231,0.2)',
  },
  mark: {
    width: 18,
    alignItems: 'center',
  },
  itemLabel: {
    flex: 1,
    fontSize: 14,
    color: Colors.text,
  },
  labelRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  // Not itemLabel: its flex: 1 is a 0 width basis on web, which hid the name beside the icon
  rowLabel: {
    flexShrink: 1,
    fontSize: 14,
    color: Colors.text,
  },
  switchLabel: {
    paddingVertical: 6,
  },
  count: {
    fontSize: 12.5,
    color: Colors.textMuted,
  },
  header: {
    fontSize: 11,
    color: Colors.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    paddingHorizontal: 10,
    paddingTop: 6,
    paddingBottom: 2,
  },
  divider: {
    height: 1,
    backgroundColor: '#3A3A58',
    marginVertical: 4,
    marginHorizontal: 6,
  },
});
