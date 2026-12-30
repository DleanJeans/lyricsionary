import React, { useState } from 'react';
import { StyleSheet, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { Colors } from '../constants/theme';
import { pickBookFile } from '../services/bookText';
import { useLibrary } from '../store/useLibrary';
import { shortcut } from '../utils/webShortcuts';
import { afterModalsClose } from '../utils/modalClose';
import { HAS_WEB_TAB } from '../utils/webTab';
import { GlassButton } from './GlassHeader';
import Popover, { usePopover } from './Popover';
import PopoverRow from './PopoverRow';
import SnippetDialog, { type SnippetDialogRequest } from './SnippetDialog';
import { Text } from './Text';

/** The Library's Add button (LYR-494): a song, a book or a snippet. `glass`: just a purple +, at the end of the header's glass (LYR-566). `big`: under the message of an empty Library */
export default function AddMenu({ glass = false, big = false }: { glass?: boolean; big?: boolean }) {
  const navigation = useNavigation<any>();
  const { ref, anchor, open, close } = usePopover();
  const [snippet, setSnippet] = useState<SnippetDialogRequest | null>(null);

  const go = (name: string, params?: object) => {
    close();
    afterModalsClose(() => navigation.navigate(name, params));
  };
  const importBook = () => {
    close();
    // Picked from the tap itself, which a browser needs for its file window; Books imports it
    const importing = pickBookFile();
    const hand = () => {
      useLibrary.setState({ importing });
      navigation.navigate('Books');
    };
    importing.then((file) => file && hand(), hand);
  };

  return (
    <>
      {glass ? <GlassButton on icon="add" label="Add" onPress={open} anchor={ref} /> : (
      <TouchableOpacity {...(big ? {} : shortcut('N'))} ref={ref} style={[styles.add, big && styles.big]} onPress={open} accessibilityRole="button" accessibilityLabel="Add">
        <Ionicons name="add" size={18} color={Colors.white} />
        <Text style={styles.addText}>Add</Text>
      </TouchableOpacity>
      )}
      <Popover anchor={anchor} onClose={close}>
        {HAS_WEB_TAB && <PopoverRow icon="globe-outline" title="Find lyrics on the web" detail="Opens the Web screen" onPress={() => go('Web')} />}
        <PopoverRow icon="create-outline" title="Type or paste lyrics" detail="Opens the Editor" onPress={() => go('Editor', { blankKey: Date.now() })} />
        <PopoverRow icon="push-outline" title="Import a book" detail="An EPUB file" onPress={importBook} />
        <PopoverRow
          icon="clipboard-outline"
          title="Paste a snippet"
          detail="A comment or short text"
          onPress={() => {
            close();
            setSnippet({});
          }}
        />
      </Popover>
      <SnippetDialog request={snippet} onClose={() => setSnippet(null)} />
    </>
  );
}

const styles = StyleSheet.create({
  add: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: Colors.primary, borderRadius: 10, paddingHorizontal: 12, minHeight: 40 },
  big: { minHeight: 48, borderRadius: 12, paddingHorizontal: 24 },
  addText: { color: Colors.white, fontWeight: '700', fontSize: 14 },
});
