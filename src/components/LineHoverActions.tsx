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
  /** Height of the lyric row (not the IPA and meaning above it), so the buttons line up with the words */
  rowHeight: number;
}

/** On web, shows an edit (pencil) button, and a play button for synced songs, right after where the original line ends while the mouse is over it */
export default function LineHoverActions({ children, onEdit, onPlay, rowHeight }: Props) {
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
        <View style={[styles.buttons, { height: rowHeight }]}>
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
      <Ionicons name={icon} size={20} color={Colors.primary} />
    </Pressable>
  );
}

const BUTTONS_WIDTH = 8 + 28 + 6 + 28;

const styles = StyleSheet.create({
  // Shrinks to the line's width so the buttons sit right at its end; the room left on the right keeps them on screen
  wrap: { position: 'relative', alignSelf: 'flex-start', maxWidth: '100%', paddingRight: BUTTONS_WIDTH },
  // At the bottom, where the lyric row is, below the IPA and meaning
  buttons: { position: 'absolute', bottom: 0, right: 0, width: BUTTONS_WIDTH, flexDirection: 'row', alignItems: 'center', gap: 6, paddingLeft: 8 },
  button: { width: 28, height: 28, alignItems: 'center', justifyContent: 'center' },
});
