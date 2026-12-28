import React from 'react';
import { StyleSheet, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { Colors } from '../constants/theme';
import { afterModalsClose } from '../utils/modalClose';
import { useQuizLockedSong } from '../utils/quizSongLock';
import { openBookCard, openSnippetCard, openSongCard } from '../navigation/openText';
import { useBooks } from '../store/useBooks';
import { useStore } from '../store/useStore';
import type { LiveText } from '../utils/lastTexts';
import { TEXT_KIND_ICONS } from '../utils/textKinds';
import Popover, { usePopover } from './Popover';
import PopoverRow from './PopoverRow';
import { Text } from './Text';

/** The chevron beside Learn's first segment, and the list of texts opened lately it opens (LYR-494) */
export default function OpenedLately({ texts, color = Colors.textSecondary }: { texts: LiveText[]; color?: string }) {
  const navigation = useNavigation<any>();
  const { ref, anchor, open, close } = usePopover();
  const quizLockedSong = useQuizLockedSong();

  const pick = (text: LiveText) => {
    close();
    afterModalsClose(() => {
      if (text.kind === 'snippet') openSnippetCard(text.id, navigation);
      else if (text.kind === 'book') {
        const book = useBooks.getState().books.find((b) => b.id === text.id);
        if (book) void openBookCard(book, navigation);
      } else {
        const song = useStore.getState().songs.find((s) => s.id === text.id);
        if (song) openSongCard(song, navigation);
      }
    });
  };

  return (
    <>
      <TouchableOpacity ref={ref} style={styles.chevron} onPress={open} hitSlop={4} accessibilityRole="button" accessibilityLabel="Texts opened lately">
        <Ionicons name="chevron-down" size={15} color={color} />
      </TouchableOpacity>
      <Popover anchor={anchor} onClose={close}>
        <Text style={styles.head}>Opened lately</Text>
        {texts.map((text) => (
          <PopoverRow
            key={`${text.kind}:${text.id}`}
            icon={TEXT_KIND_ICONS[text.kind]}
            title={text.title}
            detail={text.author}
            disabled={text.kind === 'song' && text.id === quizLockedSong}
            onPress={() => pick(text)}
          />
        ))}
      </Popover>
    </>
  );
}

const styles = StyleSheet.create({
  chevron: { justifyContent: 'center', paddingHorizontal: 5 },
  head: { fontSize: 12, fontWeight: '700', color: Colors.textSecondary },
});
