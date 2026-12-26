import React, { useEffect, useState } from 'react';
import { StyleSheet, TouchableOpacity, View } from 'react-native';
import { Colors } from '../constants/theme';
import { loadBookFileRef, pickBookFile, readBookFile, saveBookFileRef } from '../services/bookText';
import { alreadyImported } from '../services/rebuildBook';
import { allowUpload, queueUpload } from '../services/driveUpload';
import { useBooks } from '../store/useBooks';
import { hashBytes, parseEpub } from '../utils/books/epub';
import type { Book } from '../types';
import CheckRow from './CheckRow';
import Dialog, { DialogButtons } from './Dialog';
import { Text } from './Text';

interface Picked {
  data: Uint8Array;
  name: string;
}

/** Picks the EPUB of a book again; throws when the file picked is some other book */
export async function pickFileOf(book: Book): Promise<Picked | null> {
  const file = await pickBookFile();
  if (!file) return null;
  if (hashBytes(file.data) !== book.fileHash && (await alreadyImported(useBooks.getState().books, parseEpub(file.data), hashBytes(file.data)))?.id !== book.id) {
    throw new Error(`That file isn't ${book.title}.`);
  }
  if (file.ref) await saveBookFileRef(book.id, file.ref).catch(() => {});
  return { data: file.data, name: file.name };
}

/** Uploads books already on this device to the Drive folder (LYR-484). The app keeps only their text, so each needs its file */
export default function UploadBooksDialog({ visible, folder, books, onClose }: { visible: boolean; folder: string; books: Book[]; onClose: () => void }) {
  // Books whose file is remembered, and the files picked here
  const [remembered, setRemembered] = useState<Record<string, boolean>>({});
  const [picked, setPicked] = useState<Record<string, Picked>>({});
  const [off, setOff] = useState<Record<string, boolean>>({});
  const [failed, setFailed] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const ids = books.map((b) => b.id).join();

  useEffect(() => {
    if (!visible) return;
    setPicked({});
    setOff({});
    setFailed(null);
    void Promise.all(books.map(async (b) => [b.id, !!(await loadBookFileRef(b.id).catch(() => null))] as const)).then((all) => setRemembered(Object.fromEntries(all)));
    // The list of books, not each change to one of them
  }, [visible, ids]);

  const ready = (b: Book) => !!picked[b.id] || !!remembered[b.id];
  const chosen = books.filter((b) => ready(b) && !off[b.id]);

  const choose = async (book: Book) => {
    setFailed(null);
    try {
      const file = await pickFileOf(book);
      if (file) setPicked((p) => ({ ...p, [book.id]: file }));
    } catch (e) {
      setFailed(e instanceof Error ? e.message : String(e));
    }
  };

  const upload = async () => {
    setBusy(true);
    setFailed(null);
    const files: [Book, Picked][] = [];
    const unread: string[] = [];
    for (const book of chosen) {
      if (picked[book.id]) {
        files.push([book, picked[book.id]]);
        continue;
      }
      try {
        const ref = await loadBookFileRef(book.id);
        if (!ref) throw new Error('No file');
        const data = await readBookFile(ref);
        files.push([book, { data, name: '' }]);
      } catch (e) {
        console.warn("Reading the book's saved file failed", e);
        unread.push(book.title);
        setRemembered((r) => ({ ...r, [book.id]: false }));
      }
    }
    if (files.length) await allowUpload();
    for (const [book, file] of files) await queueUpload(book, file.data, file.name);
    setBusy(false);
    if (unread.length) setFailed(`These files couldn't be read, so choose them again: ${unread.join(', ')}.`);
    else onClose();
  };

  return (
    <Dialog
      visible={visible}
      title={`Upload to “${folder}”`}
      onClose={onClose}
      closeOnOutsideTap={false}
      scroll
      footer={<DialogButtons onCancel={onClose} confirmText={chosen.length ? `Upload ${chosen.length}` : 'Upload'} disabled={!chosen.length} loading={busy} onConfirm={() => void upload()} />}
    >
      {books.map((b) => (
        <View key={b.id} style={styles.book}>
          <CheckRow
            label={b.title}
            hint={picked[b.id] ? 'Ready: file chosen.' : remembered[b.id] ? 'Ready: the file you picked before is remembered.' : 'The app keeps only the text, not the EPUB. Choose the file again.'}
            checked={ready(b) && !off[b.id]}
            disabled={!ready(b)}
            onChange={(on) => setOff((o) => ({ ...o, [b.id]: !on }))}
          />
          {!ready(b) && (
            <TouchableOpacity style={styles.button} onPress={() => void choose(b)} accessibilityRole="button" accessibilityLabel={`Choose the file of ${b.title}`}>
              <Text style={styles.buttonText}>Choose file</Text>
            </TouchableOpacity>
          )}
        </View>
      ))}
      {failed && <Text style={styles.error}>{failed}</Text>}
    </Dialog>
  );
}

const styles = StyleSheet.create({
  book: { gap: 4, marginBottom: 6 },
  button: { alignSelf: 'flex-start', marginLeft: 32, backgroundColor: Colors.surfaceLight, borderRadius: 10, paddingHorizontal: 12, minHeight: 36, justifyContent: 'center' },
  buttonText: { color: Colors.text, fontWeight: '600', fontSize: 14 },
  error: { fontSize: 13, color: Colors.danger },
});
