import { Ionicons } from '@expo/vector-icons';
import React, { type ReactNode, useLayoutEffect, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { Colors } from '../constants/theme';
import { firstLineEnd, toolbarLeft } from '../utils/firstLineEnd';
import { withTooltip } from './SpotifyConnect';

// Loaded only on web (react-dom has no type declarations here, and the phone app never needs it)
const createPortal = (children: ReactNode, container: Element): ReactNode =>
  (require('react-dom') as { createPortal: (c: ReactNode, el: Element) => ReactNode }).createPortal(children, container);

interface Props {
  children: ReactNode;
  /** Opens Say the line (LYR-211): first, as the toolbar's one learning action */
  onSay?: () => void;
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

/**
 * On web, while the mouse is over the line block (see hovered), shows a floating toolbar (play for synced songs,
 * say the line, copy, edit, ignore, language, translation) right after where the original's FIRST line ends (LYR-196).
 * No room is kept for it, so a line wraps only at the split: the toolbar floats over whatever is there, the
 * right panel included. It is drawn in a portal on document.body so the lyrics' scroll view can't clip it;
 * React still counts it as inside the line block, so moving onto it keeps the line hovered.
 */
export default function LineHoverActions({ children, onSay, onCopy, onEdit, onToggleIgnored, ignored, onChangeLanguage, onEditTranslation, onPlay, rowHeight, hovered }: Props) {
  const wrapRef = useRef<View>(null);
  const [spot, setSpot] = useState<{ left: number; top: number } | null>(null);
  const count = [onPlay, onSay, onCopy, onEdit, onToggleIgnored, onChangeLanguage, onEditTranslation].filter(Boolean).length;
  const web = Platform.OS === 'web' && count > 0;

  useLayoutEffect(() => {
    if (!web || !hovered) return;
    const place = () => {
      const node = wrapRef.current as unknown as HTMLElement | null;
      const words = node && findWordsRow(node);
      if (!node || !words) return;
      const rtl = getComputedStyle(words).flexDirection === 'row-reverse';
      const end = firstLineEnd(Array.from(words.children).map((child) => child.getBoundingClientRect()), rtl);
      if (!end) return;
      const width = toolbarWidth(count);
      setSpot({
        left: toolbarLeft(end.x, width, window.innerWidth, rtl),
        // Centered on the lyric row of the first line, below its IPA and meaning
        top: end.bottom - rowHeight / 2 - TOOLBAR_HEIGHT / 2,
      });
    };
    place();
    // The line moves under a still mouse when the lyrics scroll or the window resizes
    window.addEventListener('scroll', place, true);
    window.addEventListener('resize', place);
    return () => {
      window.removeEventListener('scroll', place, true);
      window.removeEventListener('resize', place);
    };
  }, [web, hovered, rowHeight, count]);

  // The toolbar sits outside the lyrics' scroll view, so a wheel over it scrolls the lyrics by hand
  const scrollLyrics = (e: { deltaX: number; deltaY: number }) => {
    let el = (wrapRef.current as unknown as HTMLElement | null)?.parentElement;
    while (el && !(el.scrollHeight > el.clientHeight && /auto|scroll/.test(getComputedStyle(el).overflowY))) el = el.parentElement;
    el?.scrollBy(e.deltaX, e.deltaY);
  };

  if (!web) return <>{children}</>;
  return (
    <View ref={wrapRef} style={styles.wrap}>
      {children}
      {hovered && spot && typeof document !== 'undefined' && createPortal(
        <View style={[styles.toolbar, { left: spot.left, top: spot.top }]} {...{ onWheel: scrollLyrics }}>
          {onPlay && <HoverButton icon="play" tip="Play this line" onPress={onPlay} />}
          {onSay && <HoverButton icon="mic-outline" tip="Say this line" onPress={onSay} />}
          {onCopy && <HoverButton icon="copy-outline" tip="Copy" onPress={onCopy} />}
          {onEdit && <HoverButton icon="create-outline" tip="Edit line" onPress={onEdit} />}
          {onToggleIgnored && (
            <HoverButton icon={ignored ? 'eye-outline' : 'eye-off-outline'} tip={ignored ? 'Unignore line' : 'Ignore line'} onPress={onToggleIgnored} />
          )}
          {onChangeLanguage && <HoverButton icon="globe-outline" tip="Change language" onPress={onChangeLanguage} />}
          {onEditTranslation && <HoverButton icon="language-outline" tip="Edit translation" onPress={onEditTranslation} />}
        </View>,
        document.body,
      )}
    </View>
  );
}

/** The row that wraps the line's words: the first element inside the line that wraps its children */
function findWordsRow(node: HTMLElement): HTMLElement | null {
  const all = node.querySelectorAll<HTMLElement>('*');
  for (const el of Array.from(all)) {
    if (getComputedStyle(el).flexWrap === 'wrap') return el;
  }
  // An ignored line is plain text: its first child is the whole line
  return (node.firstElementChild as HTMLElement | null) ?? null;
}

function HoverButton({ icon, tip, onPress }: { icon: React.ComponentProps<typeof Ionicons>['name']; tip: string; onPress: () => void }) {
  return withTooltip(true, tip,
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={tip} style={styles.button}>
      <Ionicons name={icon} size={20} color={Colors.primary} />
    </Pressable>
  );
}

const BUTTON = 28;
const TOOLBAR_HEIGHT = 34;
// Buttons with no gap, plus the toolbar's padding and border
const toolbarWidth = (count: number) => count * BUTTON + 2 * 3 + 2;

const styles = StyleSheet.create({
  wrap: { position: 'relative', maxWidth: '100%' },
  toolbar: {
    // Fixed to the window, since it is drawn on document.body
    position: 'fixed' as 'absolute',
    zIndex: 1000,
    height: TOOLBAR_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 0,
    paddingHorizontal: 3,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 10,
    boxShadow: '0px 6px 18px rgba(0, 0, 0, 0.5)',
  },
  button: { width: BUTTON, height: BUTTON, alignItems: 'center', justifyContent: 'center' },
});
