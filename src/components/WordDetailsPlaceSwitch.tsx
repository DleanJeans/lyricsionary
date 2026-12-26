import React, { useEffect, useState } from 'react';
import { shortcut } from '../utils/webShortcuts';
import { StyleSheet, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Text } from './Text';
import Chip from './Chip';
import { chipIconColor } from './SettingsControls';
import { withTooltip } from './SpotifyConnect';
import { Colors } from '../constants/theme';
import { useBookSettings } from '../store/useBookSettings';
import { WORD_DETAILS_PLACES, type WordDetailsPlace } from '../utils/books/readSettings';

/** LYR-247: the icon beside each place Word Editor can open in */
export const PLACE_ICONS: Record<WordDetailsPlace, keyof typeof Ionicons.glyphMap> = {
  right: 'arrow-forward-circle-outline',
  popover: 'chatbox-ellipses-outline',
  left: 'arrow-back-circle-outline',
};

/**
 * LYR-288: the header button in the book reader's Word Editor that shows where it opens now, with the three
 * places in a small menu to move it at once. Web only: the menu closes on a press outside it or on Esc.
 */
export default function WordDetailsPlaceSwitch() {
  const [open, setOpen] = useState(false);
  const current = useBookSettings((s) => s.wordDetailsPlace);
  const set = useBookSettings((s) => s.set);
  const box = React.useRef<View>(null);

  useEffect(() => {
    if (!open || typeof window === 'undefined') return;
    const onDown = (e: Event) => {
      const el = box.current as unknown as { contains?: (n: unknown) => boolean } | null;
      if (!el?.contains?.(e.target)) setOpen(false);
    };
    // Capture and stop: Esc closes this menu first, not the whole popover
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      setOpen(false);
    };
    window.addEventListener('pointerdown', onDown, true);
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('pointerdown', onDown, true);
      window.removeEventListener('keydown', onKey, true);
    };
  }, [open]);

  return (
    <View ref={box}>
      {withTooltip(
        !open,
        'Where Word Editor opens',
        <TouchableOpacity {...shortcut('⇧P')} onPress={() => setOpen((o) => !o)} style={styles.button} accessibilityRole="button" accessibilityLabel="Where Word Editor opens">
          <Ionicons name={PLACE_ICONS[current]} size={20} color={open ? Colors.text : Colors.textSecondary} />
        </TouchableOpacity>,
      )}
      {open && (
        <View style={styles.menu}>
          <Text style={styles.title}>Word Editor opens</Text>
          {WORD_DETAILS_PLACES.map((p) => (
            <Chip
              key={p.value}
              label={p.label}
              icon={<Ionicons name={PLACE_ICONS[p.value]} size={18} color={chipIconColor(current === p.value)} />}
              on={current === p.value}
              onPress={() => {
                setOpen(false);
                set({ wordDetailsPlace: p.value });
              }}
            />
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  button: { padding: 6 },
  menu: {
    position: 'absolute',
    top: '100%',
    right: 0,
    marginTop: 8,
    // Wide enough that no label is cut off, whatever the button's own width
    width: 190,
    gap: 6,
    padding: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
    ...({ boxShadow: '0 8px 24px rgba(0, 0, 0, 0.6)' } as object),
  },
  title: { color: Colors.textMuted, fontSize: 11, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 1 },
});
