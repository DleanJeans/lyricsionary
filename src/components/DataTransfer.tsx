import { Ionicons } from '@expo/vector-icons';
import { reloadAppAsync } from 'expo';
import * as Clipboard from 'expo-clipboard';
import Constants from 'expo-constants';
import React, { useState } from 'react';
import { ActivityIndicator, Platform, StyleSheet, TouchableOpacity, View } from 'react-native';
import { Colors, ui } from '../constants/theme';
import { Backup, backupFileName, createBackup, markBackedUp, parseBackup, restoreBackup, summarizeBackup } from '../services/backup';
import { pickBackupFile, saveBackupFile, saveSafetyCopy } from '../services/backupFile';
import ConfirmDialog from './ConfirmDialog';
import StorageUsage from './StorageUsage';
import { Text } from './Text';

const appName = Constants.expoConfig?.name ?? 'Lyricsionary';

/** Export / Import buttons: a file of all data, e.g. to hand to Claude to test on real data (LYR-88) */
const SHOW_TRANSFER = true;

type Status = {
  text: string;
  error?: boolean;
} | null;

const errorText = (e: unknown) => (e instanceof Error ? e.message : String(e));

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`;

function describeBackup(backup: Backup) {
  const { songs, words, books } = summarizeBackup(backup);
  const date = backup.exportedAt ? ` on ${new Date(backup.exportedAt).toLocaleString()}` : '';
  return `${plural(songs, 'song')}, ${plural(words, 'word')} and ${plural(books, 'book')} from ${backup.appName}${date}.`;
}

/** Saves a backup file of everything, resolving its name, or null when the save was cancelled */
export async function exportBackupToFile(): Promise<string | null> {
  const backup = await createBackup(appName);
  const fileName = backupFileName();
  if (!(await saveBackupFile(JSON.stringify(backup), fileName))) return null;
  await markBackedUp();
  return fileName;
}

// Android's clipboard can't hold books' worth of text, so a copy there leaves them out
const COPY_BOOKS = Platform.OS === 'web';

/** Export and import every song, word, book and setting, e.g. to move them between the prod and dev builds */
export default function DataTransfer() {
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<Status>(null);
  const [pending, setPending] = useState<Backup | null>(null);

  const run = async (task: () => Promise<void>) => {
    setBusy(true);
    setStatus(null);
    try {
      await task();
    } catch (e) {
      setStatus({
        text: errorText(e),
        error: true,
      });
    } finally {
      setBusy(false);
    }
  };

  const exportToFile = () =>
    run(async () => {
      const fileName = await exportBackupToFile();
      if (fileName) {
        setStatus({
          text: `Saved ${fileName}`,
        });
      }
    });

  const copyToClipboard = () =>
    run(async () => {
      const backup = await createBackup(appName, { books: COPY_BOOKS });
      await Clipboard.setStringAsync(JSON.stringify(backup));
      await markBackedUp();
      setStatus({
        text: COPY_BOOKS ? 'Copied. Paste it in the other app.' : 'Copied without books (Export to a file includes them). Paste it in the other app.',
      });
    });

  const importFromFile = () =>
    run(async () => {
      const json = await pickBackupFile();
      if (json !== null) setPending(parseBackup(json));
    });

  const pasteFromClipboard = () =>
    run(async () => {
      const json = await Clipboard.getStringAsync();
      if (!json.trim()) throw new Error('The clipboard is empty.');
      setPending(parseBackup(json));
    });

  const confirmImport = (backup: Backup) =>
    run(async () => {
      try {
        saveSafetyCopy(JSON.stringify(await createBackup(appName)));
      } catch (e) {
        console.warn('Could not keep a copy of the data before importing', e);
      }
      await restoreBackup(backup);
      setPending(null);
      // The store and saved screen preferences only read storage on start
      await reloadAppAsync('Imported a backup');
    });

  return (
    <View style={styles.container}>
      <Text style={styles.label}>Your data</Text>
      <StorageUsage />
      {SHOW_TRANSFER && (
        <>
        <Text style={styles.description}>Export every song, word, book and setting to a file, or import one. Handy for moving data between builds or testing on your real data.</Text>

        <View style={styles.row}>
          <TouchableOpacity
            style={styles.button}
            onPress={exportToFile}
            disabled={busy}
          >
            <Ionicons
              name="download-outline"
              size={16}
              color={Colors.primaryLight}
            />
            <Text style={styles.buttonText}>Export</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.button}
            onPress={importFromFile}
            disabled={busy}
          >
            <Ionicons
              name="folder-open-outline"
              size={16}
              color={Colors.primaryLight}
            />
            <Text style={styles.buttonText}>Import</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.row}>
          <TouchableOpacity
            style={styles.linkButton}
            onPress={copyToClipboard}
            disabled={busy}
          >
            <Ionicons
              name="copy-outline"
              size={14}
              color={Colors.textSecondary}
            />
            <Text style={styles.linkText}>Copy</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.linkButton}
            onPress={pasteFromClipboard}
            disabled={busy}
          >
            <Ionicons
              name="clipboard-outline"
              size={14}
              color={Colors.textSecondary}
            />
            <Text style={styles.linkText}>Paste</Text>
          </TouchableOpacity>
          {busy && (
            <ActivityIndicator
              size="small"
              color={Colors.textSecondary}
            />
          )}
        </View>

        {status && (
          <Text
            style={[
              styles.status,
              status.error && styles.statusError,
            ]}
          >
            {status.text}
          </Text>
        )}

        </>
      )}
      <ConfirmDialog
        visible={pending !== null}
        title={`Replace data in ${appName}?`}
        message={
          pending
            ? `${describeBackup(pending)}\n\nThis replaces all songs, words and settings in this app, then restarts it. Its books are added; books only in this app stay.`
            : ''
        }
        confirmText="Replace"
        destructive
        loading={busy}
        onConfirm={() => pending && confirmImport(pending)}
        onCancel={() => setPending(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 10,
  },
  label: ui.sectionLabel,
  description: {
    fontSize: 13,
    color: Colors.textSecondary,
    lineHeight: 18,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  button: { ...ui.outlineButton, flex: 1 },
  buttonText: ui.outlineCompactText,
  linkButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 4,
    paddingRight: 8,
  },
  linkText: {
    fontSize: 13,
    color: Colors.textSecondary,
  },
  status: {
    fontSize: 12,
    color: Colors.success,
  },
  statusError: {
    color: Colors.danger,
  },
});
