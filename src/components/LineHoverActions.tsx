import { Ionicons } from '@expo/vector-icons';
import React, { useState, type ReactNode } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { Colors } from '../constants/theme';
import { withTooltip } from './SpotifyConnect';

interface Props {
  children: ReactNode;
  onEdit?: () => void;
  /** Only given when the song has synced lyrics to play the line from */
  onPlay?: () => void;
}

/** On web, shows an edit (pencil) button, and a play button for synced songs, at the right of a line while the mouse is over it */
export default function LineHoverActions({ children, onEdit, onPlay }: Props) {
  const [hovered, setHovered] = useState(false);
  if (Platform.OS !== 'web' || (!onEdit && !onPlay)) return <>{children}</>;
  return (
    <Pressable
      onHoverIn={() => setHovered(true)}
      onHoverOut={() => setHovered(false)}
      // Not a press target itself: words and translations inside handle their own taps
      focusable={false}
      style={styles.wrap}
    >
      {children}
      {hovered && (
        <View style={styles.buttons}>
          {onPlay && <HoverButton icon="play" tip="Play this line" onPress={onPlay} />}
          {onEdit && <HoverButton icon="create-outline" tip="Edit line" onPress={onEdit} />}
        </View>
      )}
    </Pressable>
  );
}

function HoverButton({ icon, tip, onPress }: { icon: React.ComponentProps<typeof Ionicons>['name']; tip: string; onPress: () => void }) {
  return withTooltip(true, tip,
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={tip} style={styles.button}>
      <Ionicons name={icon} size={16} color={Colors.primary} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'relative' },
  buttons: { position: 'absolute', top: 0, right: 0, flexDirection: 'row', gap: 6 },
  button: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: Colors.surface },
});
