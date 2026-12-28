import { Ionicons } from '@expo/vector-icons';
import { reloadAppAsync } from 'expo';
import * as Clipboard from 'expo-clipboard';
import Constants from 'expo-constants';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Platform, StyleSheet, TouchableOpacity, View } from 'react-native';
import { Colors, ui } from '../constants/theme';
import { Backup, backupFileName, booksWithoutText, createBackup, markBackedUp, parseBackup, restoreBackup, summarizeBackup } from '../services/backup';
import { pickBackupFile, saveBackupFile, saveSafetyCopy } from '../services/backupFile';
import { prepareDrive, readTextsFromDrive } from '../services/driveBooks';
import ConfirmDialog from './ConfirmDialog';
import StorageUsage from './StorageUsage';
import { Text } from './Text';

const appName = Constants.expoConfig?.name ?? 'Lyricsionary';

/** Export / Import buttons: a file of all data, e.g. to hand to Claude to test on real data (LYR-88) */
const SHOW_TRANSFER = true;

type Status = {
  text: string;
  error?: boolean;
  warning?: string;
} | null;

const errorText = (e: unknown) => (e instanceof Error ? e.message : String(e));

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`;

function describeBackup(backup: Backup) {
  const { songs, words, books, snippets } = summarizeBackup(backup);
  const date = backup.exportedAt ? ` on ${new Date(backup.exportedAt).toLocaleString()}` : '';
  return `${plural(songs, 'song')}, ${plural(words, 'word')}, ${plural(books, 'book')} and ${plural(snippets, 'snippet')} from ${backup.appName}${date}.`;
}

/** What the export says about books that went in without their text */
export function missingTextWarning(titles: string[]): string | undefined {
  if (titles.length === 0) return undefined;
  const one = titles.length === 1;
  return `No text in this backup for ${titles.join(', ')}. ${one ? "It isn't on this device and couldn't" : "They aren't on this device and couldn't"} be read from Google Drive. Download ${one ? 'it' : 'them'} on the Books screen, then export again.`;
}

/** Saves a backup file of everything, resolving its name and any warning, or null when the save was cancelled */
export async function exportBackupToFile(): Promise<{ fileName: string; warning?: string } | null> {
  // Drive first, while the click can still open Google's window
  const fetchedTexts = await readTextsFromDrive();
  const backup = await createBackup(appName, { fetchedTexts });
  const fileName = backupFileName();
  if (!(await saveBackupFile(JSON.stringify(backup), fileName))) return null;
  await markBackedUp();
  return { fileName, warning: missingTextWarning(booksWithoutText(backup)) };
}

// Android's clipboard can't hold books' worth of text, so a copy there leaves them out
const COPY_BOOKS = Platform.OS === 'web';

/** Export and import every song, word, book and setting, e.g. to move them between the prod and dev builds */
export default function DataTransfer() {
  const [busy, setBusy] = useState(false);
  // Export spins in its own button, the other actions beside Paste
  const [exporting, setExporting] = useState(false);
  const [status, setStatus] = useState<Status>(null);
  const [pending, setPending] = useState<Backup | null>(null);
  useEffect(prepareDrive, []);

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
      setExporting(true);
      try {
        const saved = await exportBackupToFile();
        if (saved) {
          setStatus({
            text: `Saved ${saved.fileName}`,
            warning: saved.warning,
          });
        }
      } finally {
        setExporting(false);
      }
    });

  const copyToClipboard = () =>
    run(async () => {
      const fetchedTexts = COPY_BOOKS ? await readTextsFromDrive() : undefined;
      const backup = await createBackup(appName, { books: COPY_BOOKS, fetchedTexts });
      await Clipboard.setStringAsync(JSON.stringify(backup));
      await markBackedUp();
      setStatus({
        text: COPY_BOOKS ? 'Copied. Paste it in the other app.' : 'Copied without books (Export to a file includes them). Paste it in the other app.',
        warning: missingTextWarning(booksWithoutText(backup)),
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
        await saveSafetyCopy(JSON.stringify(await createBackup(appName)));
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
            {exporting ? (
              <ActivityIndicator
                size={16}
                color={Colors.primaryLight}
              />
            ) : (
              <Ionicons
                name="download-outline"
                size={16}
                color={Colors.primaryLight}
              />
            )}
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
          {busy && !exporting && (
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
        {status?.warning && <Text style={[styles.status, styles.statusWarning]}>{status.warning}</Text>}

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
  statusWarning: {
    color: Colors.warning,
  },
  statusError: {
    color: Colors.danger,
  },
});
