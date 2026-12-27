import React, { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import { Colors, Radius, ui } from '../constants/theme';
import { useStore } from '../store/useStore';
import { useSnippets, type SnippetDraft } from '../store/useSnippets';
import { detectTextLanguage } from '../utils/snippets/language';
import { paragraphsOf, parsePasted } from '../utils/snippets/paste';
import { MAX_SNIPPET_CHARS, sortSnippets, SOURCE_KINDS } from '../utils/snippets/snippets';
import Chip from './Chip';
import Dialog, { DialogButtons, dialogStyles } from './Dialog';
import LanguageSelect from './LanguageSelect';
import SongPickDialog from './SongPickDialog';
import { Text, TextInput } from './Text';
import type { Snippet, SnippetSourceKind, Song } from '../types';

/** What the dialog opens on: a snippet to edit, or a new one with what was pasted and its song */
export interface SnippetDialogRequest {
  edit?: Snippet;
  /** Already read from the clipboard (Ctrl+V on web) */
  pasted?: string;
  song?: Song;
}

interface Draft {
  key: number;
  text: string;
  name: string;
  language: string;
  /** Picked by hand, so typing doesn't change it */
  picked: boolean;
  sure: boolean;
  split: boolean;
}

const EMPTY_HINT = 'Copy some text first, then paste it here.';

/** Adds snippets, or edits one (LYR-488) */
export default function SnippetDialog({ request, onClose }: { request: SnippetDialogRequest | null; onClose: () => void }) {
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [kind, setKind] = useState<SnippetSourceKind | undefined>();
  const [song, setSong] = useState<{ id: string; name: string; artist: string } | null>(null);
  const [songPick, setSongPick] = useState(false);
  const [message, setMessage] = useState('');
  const nextKey = useRef(0);
  const edit = request?.edit;

  const fallbacks = () => [
    song ? useStore.getState().songs.find((s) => s.id === song.id)?.originalLanguages?.[0] : request?.song?.originalLanguages?.[0],
    sortSnippets(useSnippets.getState().snippets)[0]?.language,
  ];
  const detect = (text: string) => detectTextLanguage(text, useStore.getState().words, fallbacks());

  const draftOf = (raw: string): { draft: Draft; kind?: SnippetSourceKind } => {
    const parsed = parsePasted(raw);
    const { language, sure } = parsed.text ? detect(parsed.text) : { language: '', sure: false };
    return { draft: { key: nextKey.current++, text: parsed.text, name: parsed.name ?? '', language, picked: false, sure, split: false }, kind: parsed.kind };
  };

  useEffect(() => {
    if (!request) return;
    setSongPick(false);
    setMessage('');
    if (request.edit) {
      const s = request.edit;
      setDrafts([{ key: nextKey.current++, text: s.text, name: s.sourceName ?? '', language: s.language, picked: true, sure: false, split: false }]);
      setKind(s.sourceKind);
      setSong(s.songId ? { id: s.songId, name: s.songName ?? '', artist: s.songArtist ?? '' } : null);
      return;
    }
    const linked = request.song ? { id: request.song.id, name: request.song.songName, artist: request.song.artistName } : null;
    setSong(linked);
    setKind(undefined);
    const start = (raw: string) => {
      const { draft, kind: from } = draftOf(raw);
      setDrafts([draft]);
      setKind(from);
    };
    if (request.pasted !== undefined) return start(request.pasted);
    start('');
    // A browser asks before it lets a page read the clipboard, so there the box starts empty
    if (Platform.OS === 'web') return;
    // Not once the dialog was closed or opened on something else meanwhile
    let cancelled = false;
    Clipboard.getStringAsync().then(
      (text) => !cancelled && (text.trim() ? start(text) : setMessage(EMPTY_HINT)),
      () => !cancelled && setMessage(EMPTY_HINT),
    );
    return () => {
      cancelled = true;
    };
  }, [request]); // eslint-disable-line react-hooks/exhaustive-deps

  const change = (key: number, changes: Partial<Draft>) => setDrafts((all) => all.map((d) => (d.key === key ? { ...d, ...changes } : d)));

  // A paste into an empty box is read like the clipboard; typing only guesses the language again
  const type = (draft: Draft, text: string) => {
    setMessage('');
    if (!draft.text && text.length > 1) {
      const { draft: read, kind: from } = draftOf(text);
      change(draft.key, { text: read.text, name: read.name || draft.name, ...(draft.picked ? {} : { language: read.language, sure: read.sure }) });
      if (from) setKind(from);
    } else change(draft.key, { text });
  };
  const texts = drafts.map((d) => d.text).join('\u0000');
  useEffect(() => {
    if (!request) return;
    const timer = setTimeout(() => {
      setDrafts((all) => all.map((d) => (d.picked || !d.text.trim() ? d : { ...d, ...detect(d.text) })));
    }, 300);
    return () => clearTimeout(timer);
  }, [texts]); // eslint-disable-line react-hooks/exhaustive-deps

  const pasteAnother = async () => {
    setMessage('');
    if (Platform.OS === 'web') return setDrafts((all) => [...all, draftOf('').draft]);
    const raw = await Clipboard.getStringAsync().catch(() => '');
    const { draft } = draftOf(raw);
    if (!draft.text || drafts.some((d) => d.text === draft.text)) return setMessage('Copy the next one first, then tap Paste another.');
    setDrafts((all) => [...all.filter((d) => d.text.trim()), draft]);
  };

  const filled = drafts.filter((d) => d.text.trim());
  const partsOf = (d: Draft) => (d.split ? paragraphsOf(d.text) : [d.text.trim()]);
  const count = filled.reduce((n, d) => n + partsOf(d).length, 0);
  const tooLong = filled.some((d) => partsOf(d).some((t) => t.length > MAX_SNIPPET_CHARS));
  const ready = count > 0 && !tooLong && filled.every((d) => d.language);

  const save = () => {
    const shared = { sourceKind: kind, songId: song?.id, songName: song?.name, songArtist: song?.artist };
    const values: SnippetDraft[] = filled.flatMap((d) => partsOf(d).map((text) => ({ ...shared, text, language: d.language, sourceName: d.name.trim() || undefined })));
    if (edit) useSnippets.getState().updateSnippet(edit.id, values[0]);
    else useSnippets.getState().addSnippets(values);
    onClose();
  };

  const one = drafts.length === 1;
  const title = edit ? 'Edit snippet' : count > 1 ? `Add ${count} snippets` : 'Add a snippet';

  return (
    <>
      <Dialog
        visible={!!request}
        title={title}
        onClose={onClose}
        closeOnOutsideTap={false}
        atTop
        scroll
        footer={<DialogButtons onCancel={onClose} confirmText={count > 1 ? `Save ${count}` : 'Save'} onConfirm={save} disabled={!ready} />}
      >
        {drafts.map((d, i) => {
          const paragraphs = paragraphsOf(d.text).length;
          return (
            <View key={d.key} style={one ? styles.group : styles.draft}>
              {!one && (
                <View style={styles.draftHead}>
                  <Text style={styles.draftName}>{d.name || `Snippet ${i + 1}`}</Text>
                  <Pressable onPress={() => setDrafts((all) => all.filter((x) => x.key !== d.key))} hitSlop={10} accessibilityRole="button" accessibilityLabel={`Remove snippet ${i + 1}`}>
                    <Ionicons name="close" size={18} color={Colors.textSecondary} />
                  </Pressable>
                </View>
              )}
              <TextInput
                style={[dialogStyles.input, styles.textBox]}
                value={d.text}
                onChangeText={(text) => type(d, text)}
                placeholder="Paste or type the text"
                placeholderTextColor={Colors.textMuted}
                multiline
                autoFocus={Platform.OS === 'web' && !d.text}
                accessibilityLabel={one ? 'Text' : `Text ${i + 1}`}
              />
              {!edit && paragraphs > 1 && (
                <View style={styles.chips}>
                  <Chip label="Keep as one" on={!d.split} onPress={() => change(d.key, { split: false })} />
                  <Chip label={`Split into ${paragraphs}`} on={d.split} onPress={() => change(d.key, { split: true })} />
                </View>
              )}
              <Text style={dialogStyles.label}>{d.sure && !d.picked ? 'Language (detected)' : 'Language'}</Text>
              <LanguageSelect value={d.language} onValueChange={(language) => change(d.key, { language, picked: true })} />
              {!d.sure && !d.picked && !!d.text.trim() && <Text style={styles.warning}>Not sure, please check.</Text>}
            </View>
          );
        })}
        {!!message && <Text style={dialogStyles.hint}>{message}</Text>}
        {tooLong && <Text style={styles.warning}>Too long for a snippet. Import it as a book instead.</Text>}
        <Text style={dialogStyles.label}>Where from (optional)</Text>
        <View style={styles.chips}>
          {SOURCE_KINDS.map((k) => (
            <Chip key={k.key} label={k.label} on={kind === k.key} onPress={() => setKind(kind === k.key ? undefined : k.key)} />
          ))}
        </View>
        {one && !!drafts[0] && (
          <TextInput
            style={dialogStyles.input}
            value={drafts[0].name}
            onChangeText={(name) => change(drafts[0].key, { name })}
            placeholder="Who wrote it, e.g. @sonnenfan"
            placeholderTextColor={Colors.textMuted}
            accessibilityLabel="Who wrote it"
            autoCapitalize="none"
          />
        )}
        <Text style={dialogStyles.label}>Song (optional)</Text>
        <Pressable style={({ pressed }) => [styles.songRow, pressed && ui.pressed]} onPress={() => setSongPick(true)} accessibilityRole="button">
          <Ionicons name="musical-notes-outline" size={18} color={Colors.primaryLight} />
          <Text style={styles.songText}>{song ? [song.name, song.artist].filter(Boolean).join(' · ') : 'Link a song'}</Text>
        </Pressable>
        {!edit && (
          <Pressable style={({ pressed }) => [styles.another, pressed && ui.pressed]} onPress={() => void pasteAnother()} accessibilityRole="button">
            <Ionicons name="clipboard-outline" size={18} color={Colors.primaryLight} />
            <Text style={styles.anotherText}>Paste another</Text>
          </Pressable>
        )}
      </Dialog>
      <SongPickDialog
        visible={songPick}
        linked={!!song}
        onClose={() => setSongPick(false)}
        onPick={(picked) => {
          setSong(picked ? { id: picked.id, name: picked.songName, artist: picked.artistName } : null);
          setSongPick(false);
        }}
      />
    </>
  );
}

const styles = StyleSheet.create({
  group: { gap: 10 },
  draft: { gap: 8, padding: 10, borderRadius: Radius.group, borderWidth: 1, borderColor: Colors.border },
  draftHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  draftName: { flex: 1, fontSize: 13, color: Colors.textSecondary },
  textBox: { minHeight: 90, maxHeight: 220, paddingVertical: 10, textAlignVertical: 'top' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  warning: { fontSize: 13, color: Colors.warning },
  songRow: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44, paddingHorizontal: 12, borderRadius: 8, borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.surfaceLight },
  songText: { flex: 1, fontSize: 15, color: Colors.text },
  another: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 40, alignSelf: 'flex-start' },
  anotherText: { fontSize: 14, fontWeight: '600', color: Colors.primaryLight },
});
