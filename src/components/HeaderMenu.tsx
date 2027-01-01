import { Ionicons } from '@expo/vector-icons';
import { shortcut, shortcutMenu } from '../utils/webShortcuts';
import React from 'react';
import { StyleSheet, TouchableOpacity } from 'react-native';
import { Colors, Radius } from '../constants/theme';
import Popover, { usePopover } from './Popover';
import { Text } from './Text';

export interface HeaderMenuItem {
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  /** The mode it opens is on: its row is highlighted and the ⋮ button lights up */
  on: boolean;
  onPress: () => void;
  /** Web: Alt and this key press it, opening the menu (LYR-474) */
  shortcut?: string;
}

/** Learn's header buttons as one ⋮ button with a dropdown, where the pane is too narrow for them beside the switch (LYR-383) */
export default function HeaderMenu({ items, icon, label = 'Search, pick words and display settings' }: { items: HeaderMenuItem[]; /** In place of the ⋮ */ icon?: React.ReactNode; label?: string }) {
  const { ref, anchor, open, close } = usePopover();
  const lit = !!anchor || items.some((i) => i.on);
  return (
    <>
      <TouchableOpacity
        ref={ref}
        {...shortcutMenu(...items.flatMap((i) => (i.shortcut ? [i.shortcut] : [])))}
        style={[styles.button, lit && styles.on]}
        hitSlop={6}
        onPress={open}
        accessibilityRole="button"
        accessibilityLabel={label}
      >
        {icon ?? <Ionicons name="ellipsis-vertical" size={16} color={lit ? Colors.white : Colors.textSecondary} />}
      </TouchableOpacity>
      <Popover anchor={anchor} onClose={close} width={230}>
        {items.map((item) => (
          <TouchableOpacity
            key={item.label}
            {...(item.shortcut && shortcut(item.shortcut))}
            style={[styles.item, item.on && styles.on]}
            onPress={() => {
              close();
              item.onPress();
            }}
            accessibilityRole="button"
            accessibilityState={{ selected: item.on }}
          >
            <Ionicons name={item.icon} size={18} color={item.on ? Colors.white : Colors.textSecondary} />
            <Text style={styles.label}>{item.label}</Text>
          </TouchableOpacity>
        ))}
      </Popover>
    </>
  );
}

const styles = StyleSheet.create({
  // The size and look of the header's buttons it stands for
  button: {
    alignItems: 'center',
    justifyContent: 'center',
    height: 32,
    minWidth: 44,
    borderRadius: Radius.chip,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
  },
  on: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  item: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, borderRadius: 10 },
  label: { flexShrink: 1, fontSize: 14, fontWeight: '600', color: Colors.text },
});
