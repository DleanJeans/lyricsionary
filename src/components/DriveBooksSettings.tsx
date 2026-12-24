import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Switch, TouchableOpacity, View } from 'react-native';
import { Colors } from '../constants/theme';
import { useBooks } from '../store/useBooks';
import { useSyncStatus } from '../services/sync/cloudSync';
import { canUseDrive } from '../services/driveAuth';
import {
  allowDrive, checkImportFolder, listDriveFolders, loadDriveSettings, prepareDrive, saveBooksToDrive, setImportFolder, setKeepInDrive, useDriveBooks,
} from '../services/driveBooks';
import type { DriveFile } from '../services/drive';
import { needsSaving } from '../utils/books/driveBooks';
import { formatBytes } from '../utils/storageUsage';
import { Text } from './Text';

const KEEP_LABEL = 'Keep books in Google Drive';
const FOLDER_LABEL = 'Import from a Drive folder';

const ago = (at: number | null) => {
  if (!at) return null;
  const minutes = Math.round((Date.now() - at) / 60_000);
  return minutes < 1 ? 'just now' : minutes < 60 ? `${minutes} min ago` : `${Math.round(minutes / 60)} h ago`;
};

/** Settings' Books (LYR-219): books' text and covers kept in Google Drive, and the Drive folder EPUBs are imported from */
export default function DriveBooksSettings() {
  const signedIn = useSyncStatus((s) => !!s.user);
  const settings = useDriveBooks((s) => s.settings);
  const needsAllow = useDriveBooks((s) => s.needsAllow);
  const saving = useDriveBooks((s) => s.saving);
  const checking = useDriveBooks((s) => s.checking);
  const lastSavedAt = useDriveBooks((s) => s.lastSavedAt);
  const lastCheckedAt = useDriveBooks((s) => s.lastCheckedAt);
  const folderCount = useDriveBooks((s) => s.folderCount);
  const error = useDriveBooks((s) => s.error);
  const books = useBooks((s) => s.books);
  const [choosing, setChoosing] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    prepareDrive();
    // Another device may have changed them
    void loadDriveSettings();
  }, []);

  if (!signedIn) return <Text style={styles.hint}>Sign in under General to keep your books in Google Drive, so your other devices can download them.</Text>;
  if (!canUseDrive()) return <Text style={styles.hint}>This app version can't use Google Drive yet. It comes with the next app update.</Text>;

  const saved = books.filter((b) => b.driveAt);
  const savedBytes = saved.reduce((sum, b) => sum + (b.textBytes ?? 0), 0);
  const unsaved = books.filter(needsSaving).length;

  const toggleKeep = async (on: boolean) => {
    setBusy(true);
    await setKeepInDrive(on);
    setBusy(false);
  };

  return (
    <View style={styles.group}>
      <View style={styles.row}>
        <View style={styles.texts}>
          <Text style={styles.label}>{KEEP_LABEL}</Text>
          <Text style={styles.hint}>
            Saves each book's text and cover in a hidden app folder in your Drive, so your other devices can download them. Google asks once to allow it.
          </Text>
        </View>
        <Switch
          value={settings.keep}
          onValueChange={(v) => void toggleKeep(v)}
          disabled={busy}
          trackColor={{ true: Colors.primary, false: Colors.border }}
          thumbColor={Colors.white}
          accessibilityLabel={KEEP_LABEL}
        />
      </View>
      {settings.keep && (
        <>
          {needsAllow ? (
            <View style={styles.allow}>
              <Text style={[styles.hint, styles.texts]}>Google wants you to allow Drive again before books are saved from this device.</Text>
              <TouchableOpacity style={styles.button} onPress={() => void allowDrive()} accessibilityRole="button">
                <Text style={styles.buttonText}>Allow Drive</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <View style={styles.stats}>
              {[
                { value: String(saved.length), label: saved.length === 1 ? 'book saved' : 'books saved' },
                { value: savedBytes ? formatBytes(savedBytes) : '0 KB', label: 'in Drive' },
                { value: saving ? 'Saving…' : ago(lastSavedAt) ?? '–', label: 'last save' },
              ].map((s) => (
                <View key={s.label} style={styles.stat}>
                  <Text style={styles.statValue}>{s.value}</Text>
                  <Text style={styles.hint}>{s.label}</Text>
                </View>
              ))}
            </View>
          )}
          <View style={styles.allow}>
            <TouchableOpacity style={styles.button} onPress={() => void saveBooksToDrive({ interactive: true })} disabled={saving} accessibilityRole="button">
              {saving ? <ActivityIndicator size="small" color={Colors.text} /> : <Text style={styles.buttonText}>Save now</Text>}
            </TouchableOpacity>
            <Text style={[styles.hint, styles.texts]}>{unsaved ? `${unsaved} not saved yet.` : 'Every book on this device is saved.'}</Text>
          </View>
        </>
      )}

      <View style={styles.row}>
        <View style={styles.texts}>
          <Text style={styles.label}>{FOLDER_LABEL}</Text>
          <Text style={styles.hint}>
            New EPUBs you put in this folder are imported when the app opens. Books already imported are skipped. Google asks to let the app see your Drive files.
          </Text>
        </View>
        <Switch
          value={!!settings.folder}
          onValueChange={(v) => (v ? setChoosing(true) : void setImportFolder(null))}
          trackColor={{ true: Colors.primary, false: Colors.border }}
          thumbColor={Colors.white}
          accessibilityLabel={FOLDER_LABEL}
        />
      </View>
      {settings.folder && (
        <>
          <View style={styles.folder}>
            <Ionicons name="folder" size={20} color={Colors.warning} />
            <View style={styles.texts}>
              <Text style={styles.label}>{settings.folder.name}</Text>
              <Text style={styles.hint}>
                {[folderCount !== null ? `${folderCount} ${folderCount === 1 ? 'EPUB' : 'EPUBs'}` : null, lastCheckedAt ? `checked ${ago(lastCheckedAt)}` : null]
                  .filter(Boolean)
                  .join(' · ') || 'My Drive'}
              </Text>
            </View>
            <TouchableOpacity onPress={() => setChoosing(true)} style={styles.link} accessibilityRole="button">
              <Text style={styles.linkText}>Change</Text>
            </TouchableOpacity>
          </View>
          <View style={styles.allow}>
            <TouchableOpacity style={styles.button} onPress={() => void checkImportFolder()} disabled={checking} accessibilityRole="button">
              {checking ? <ActivityIndicator size="small" color={Colors.text} /> : <Text style={styles.buttonText}>Check now</Text>}
            </TouchableOpacity>
          </View>
        </>
      )}
      {error && <Text style={styles.error}>{error}</Text>}
      <FolderChooser
        visible={choosing}
        current={settings.folder?.id}
        onClose={() => setChoosing(false)}
        onPick={(folder) => {
          setChoosing(false);
          void setImportFolder(folder);
        }}
      />
    </View>
  );
}

/** Picks a folder of My Drive: tap a folder to choose it, its arrow to open it */
function FolderChooser({
  visible,
  current,
  onClose,
  onPick,
}: {
  visible: boolean;
  current?: string;
  onClose: () => void;
  onPick: (folder: { id: string; name: string }) => void;
}) {
  const [path, setPath] = useState<{ id: string; name: string }[]>([{ id: 'root', name: 'My Drive' }]);
  const [folders, setFolders] = useState<DriveFile[] | null>(null);
  const [picked, setPicked] = useState<{ id: string; name: string } | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const parent = path[path.length - 1];

  useEffect(() => {
    if (!visible) return;
    let cancelled = false;
    setFolders(null);
    setFailed(null);
    listDriveFolders(parent.id)
      .then((list) => {
        if (cancelled) return;
        if (!list) setFailed("Google Drive wasn't allowed, so its folders can't be listed.");
        setFolders(list ?? []);
      })
      .catch((e) => !cancelled && setFailed(`Drive's folders couldn't be listed: ${e instanceof Error ? e.message : String(e)}`));
    return () => {
      cancelled = true;
    };
  }, [visible, parent.id]);

  useEffect(() => {
    if (visible) setPicked(null);
  }, [visible]);

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={styles.sheet}>
          <Text style={styles.sheetTitle}>Choose a folder</Text>
          <View style={styles.crumbs}>
            {path.map((p, i) => (
              <TouchableOpacity key={p.id} onPress={() => setPath(path.slice(0, i + 1))} disabled={i === path.length - 1} accessibilityRole="button">
                <Text style={[styles.hint, i < path.length - 1 && styles.linkText]}>{i > 0 ? `› ${p.name}` : p.name}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <ScrollView style={styles.list}>
            {!folders && !failed && <ActivityIndicator color={Colors.primaryLight} style={styles.spinner} />}
            {failed && <Text style={styles.error}>{failed}</Text>}
            {folders?.length === 0 && !failed && <Text style={styles.hint}>No folders here.</Text>}
            {folders?.map((f) => {
              const on = (picked?.id ?? current) === f.id;
              return (
                <View key={f.id} style={styles.folderRow}>
                  <Pressable style={styles.folderPick} onPress={() => setPicked({ id: f.id, name: f.name })} accessibilityRole="radio" accessibilityState={{ checked: on }}>
                    <Ionicons name={on ? 'folder' : 'folder-outline'} size={20} color={on ? Colors.primaryLight : Colors.textSecondary} />
                    <Text style={[styles.label, on && { color: Colors.primaryLight, fontWeight: '600' }]}>{f.name}</Text>
                  </Pressable>
                  <TouchableOpacity onPress={() => setPath([...path, { id: f.id, name: f.name }])} style={styles.open} accessibilityRole="button" accessibilityLabel={`Open ${f.name}`}>
                    <Ionicons name="chevron-forward" size={20} color={Colors.textSecondary} />
                  </TouchableOpacity>
                </View>
              );
            })}
          </ScrollView>
          <View style={styles.actions}>
            <TouchableOpacity style={styles.link} onPress={onClose} accessibilityRole="button">
              <Text style={styles.hintButton}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.primary, !picked && styles.disabled]}
              disabled={!picked}
              onPress={() => picked && onPick(picked)}
              accessibilityRole="button"
            >
              <Text style={styles.primaryText}>Use this folder</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  group: { gap: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44 },
  texts: { flex: 1, gap: 2 },
  label: { fontSize: 15, color: Colors.text, flexShrink: 1 },
  hint: { fontSize: 12, color: Colors.textSecondary, lineHeight: 17 },
  error: { fontSize: 13, color: Colors.danger },
  stats: { flexDirection: 'row', gap: 8 },
  stat: { flex: 1, backgroundColor: Colors.surfaceLight, borderRadius: 10, padding: 8 },
  statValue: { fontSize: 17, fontWeight: '700', color: Colors.text },
  allow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 10 },
  button: { backgroundColor: Colors.surfaceLight, borderRadius: 10, paddingHorizontal: 14, minHeight: 40, justifyContent: 'center' },
  buttonText: { color: Colors.text, fontWeight: '600', fontSize: 14 },
  folder: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: Colors.surfaceLight, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8 },
  link: { minHeight: 40, paddingHorizontal: 8, justifyContent: 'center' },
  linkText: { color: Colors.primaryLight, fontWeight: '600', fontSize: 14 },
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', padding: 16 },
  sheet: { maxHeight: '85%', width: '100%', maxWidth: 520, alignSelf: 'center', backgroundColor: Colors.surface, borderRadius: 16, padding: 16, gap: 10 },
  sheetTitle: { fontSize: 19, fontWeight: '700', color: Colors.text },
  crumbs: { flexDirection: 'row', flexWrap: 'wrap', gap: 4 },
  list: { flexGrow: 0 },
  spinner: { marginVertical: 20 },
  folderRow: { flexDirection: 'row', alignItems: 'center', borderBottomWidth: 1, borderBottomColor: Colors.border, minHeight: 48 },
  folderPick: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48, paddingHorizontal: 6 },
  open: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', gap: 10 },
  hintButton: { color: Colors.textSecondary, fontSize: 15 },
  primary: { backgroundColor: Colors.primary, borderRadius: 12, paddingHorizontal: 16, minHeight: 44, justifyContent: 'center' },
  primaryText: { color: Colors.white, fontWeight: '600', fontSize: 15 },
  disabled: { opacity: 0.5 },
});
