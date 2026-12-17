import { Ionicons } from '@expo/vector-icons';
import React, { type ReactNode } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { Colors } from '../constants/theme';
import { withTooltip } from './SpotifyConnect';

interface Props {
  children: ReactNode;
  onCopy?: () => void;
  onEdit?: () => void;
  onToggleIgnored?: () => void;
  /** The line is left out of learning, so the button brings it back */
  ignored?: boolean;
  onChangeLanguage?: () => void;
  /** Only given for a line that has a translation */
  onEditTranslation?: () => void;
  /** Only given when the song has synced lyrics to play the line from */
  onPlay?: () => void;
  /** Height of the lyric row (not the IPA and meaning above it), so the buttons line up with the words */
  rowHeight: number;
  /** The mouse is over the line block (original, translations and the empty space beside them), tracked by the caller */
  hovered: boolean;
}

/** On web, shows an edit (pencil) button, and a play button for synced songs, right after where the original line ends while the mouse is over the line block (see hovered) */
export default function LineHoverActions({ children, onCopy, onEdit, onToggleIgnored, ignored, onChangeLanguage, onEditTranslation, onPlay, rowHeight, hovered }: Props) {
  if (Platform.OS !== 'web' || !(onCopy || onEdit || onToggleIgnored || onChangeLanguage || onEditTranslation || onPlay)) return <>{children}</>;
  return (
    <View style={styles.wrap}>
      {children}
      {hovered && (
        <View style={[styles.buttons, { height: rowHeight }]}>
          {onPlay && <HoverButton icon="play" tip="Play this line" onPress={onPlay} />}
          {onCopy && <HoverButton icon="copy-outline" tip="Copy" onPress={onCopy} />}
          {onEdit && <HoverButton icon="create-outline" tip="Edit line" onPress={onEdit} />}
          {onToggleIgnored && (
            <HoverButton icon={ignored ? 'eye-outline' : 'eye-off-outline'} tip={ignored ? 'Unignore line' : 'Ignore line'} onPress={onToggleIgnored} />
          )}
          {onChangeLanguage && <HoverButton icon="globe-outline" tip="Change language" onPress={onChangeLanguage} />}
          {onEditTranslation && <HoverButton icon="language-outline" tip="Edit translation" onPress={onEditTranslation} />}
        </View>
      )}
    </View>
  );
}

function HoverButton({ icon, tip, onPress }: { icon: React.ComponentProps<typeof Ionicons>['name']; tip: string; onPress: () => void }) {
  return withTooltip(true, tip,
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={tip} style={styles.button}>
      <Ionicons name={icon} size={20} color={Colors.primary} />
    </Pressable>
  );
}

// Up to six 28px buttons with a 2px gap and the 8px of space before them
const BUTTONS_WIDTH = 8 + 6 * 28 + 5 * 2;

const styles = StyleSheet.create({
  // Shrinks to the line's width so the buttons sit right at its end; the room left on the right keeps them on screen
  wrap: { position: 'relative', alignSelf: 'flex-start', maxWidth: '100%', paddingRight: BUTTONS_WIDTH },
  // At the bottom, where the lyric row is, below the IPA and meaning
  buttons: { position: 'absolute', bottom: 0, right: 0, width: BUTTONS_WIDTH, flexDirection: 'row', alignItems: 'center', gap: 2, paddingLeft: 8 },
  button: { width: 28, height: 28, alignItems: 'center', justifyContent: 'center' },
});
