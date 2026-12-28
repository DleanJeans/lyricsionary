import React, { useRef, useState } from 'react';
import { StyleSheet, TextInput, TouchableOpacity, View } from 'react-native';
import { Colors } from '../constants/theme';
import type { ProfileRow } from '../hooks/useProfileRows';
import { addProfile, renameProfile } from '../services/profiles/list';
import { removeAndLeave, switchProfile } from '../services/profiles/switchProfile';
import Dialog, { DialogButtons, dialogStyles } from './Dialog';
import LanguageSelect from './LanguageSelect';
import { Text } from './Text';

export type ProfileAsk = { kind: 'add' } | { kind: 'edit' | 'remove'; row: ProfileRow };

const messageOf = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** Opens a profile; the app restarts into it. What went wrong is given back when it can't */
export async function openProfileRow(id: string): Promise<string | null> {
  try {
    await switchProfile(id);
    return null;
  } catch (e) {
    console.error('Opening the profile failed', e);
    return 'Close and open the app to get to that profile.';
  }
}

/** Adding, renaming and removing a profile (LYR-602), for Settings and the sidebar's list */
export default function ProfileDialogs({ ask, onAsk }: { ask: ProfileAsk | null; onAsk: (ask: ProfileAsk | null) => void }) {
  if (!ask) return null;
  const close = () => onAsk(null);
  if (ask.kind === 'add') return <AddProfile onClose={close} />;
  if (ask.kind === 'edit') return <EditProfile row={ask.row} onClose={close} onRemove={() => onAsk({ kind: 'remove', row: ask.row })} />;
  return <RemoveProfile row={ask.row} onClose={close} />;
}

function useWork() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async (work: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try {
      await work();
    } catch (e) {
      setError(messageOf(e));
    } finally {
      setBusy(false);
    }
  };
  return { busy, error, run };
}

const Problem = ({ text }: { text: string | null }) => (text ? <Text style={styles.error}>{text}</Text> : null);

function AddProfile({ onClose }: { onClose: () => void }) {
  const [native, setNative] = useState('');
  const [name, setName] = useState('');
  const { busy, error, run } = useWork();
  const added = useRef<string | null>(null);
  const suggested = native ? `${native} speaker` : '';
  const add = () =>
    run(async () => {
      // Added once, also when it couldn't be opened and the button is pressed again
      added.current ??= await addProfile({ name: name || suggested, native });
      const problem = await openProfileRow(added.current);
      if (problem) throw new Error(problem);
      onClose();
    });
  return (
    <Dialog
      visible
      title="Add profile"
      onClose={busy ? () => {} : onClose}
      closeOnOutsideTap={false}
      atTop
      scroll
      footer={<DialogButtons onCancel={onClose} confirmText="Add and open" onConfirm={() => void add()} disabled={!native} loading={busy} />}
    >
      <Text style={dialogStyles.message}>It starts empty, with its own words, songs, books and settings.</Text>
      <Text style={dialogStyles.label}>Native language</Text>
      <LanguageSelect value={native} onValueChange={setNative} />
      <Text style={dialogStyles.label}>Name</Text>
      <TextInput style={dialogStyles.input} value={name} onChangeText={setName} placeholder={suggested || 'Name'} placeholderTextColor={Colors.textMuted} maxLength={40} accessibilityLabel="Profile name" />
      <Problem text={error} />
    </Dialog>
  );
}

function EditProfile({ row, onClose, onRemove }: { row: ProfileRow; onClose: () => void; onRemove: () => void }) {
  const [name, setName] = useState(row.name);
  const { busy, error, run } = useWork();
  const save = () =>
    run(async () => {
      if (name.trim() && name.trim() !== row.name) await renameProfile(row.id, name);
      onClose();
    });
  return (
    <Dialog
      visible
      title="Edit profile"
      onClose={onClose}
      atTop
      scroll
      footer={<DialogButtons onCancel={onClose} confirmText="Save" onConfirm={() => void save()} disabled={!name.trim()} loading={busy} />}
    >
      <Text style={dialogStyles.label}>Name</Text>
      <TextInput style={dialogStyles.input} value={name} onChangeText={setName} maxLength={40} accessibilityLabel="Profile name" />
      {row.profile && (
        <TouchableOpacity style={styles.remove} onPress={onRemove} disabled={busy} accessibilityRole="button">
          <Text style={styles.removeText}>Remove profile</Text>
        </TouchableOpacity>
      )}
      <Problem text={error} />
    </Dialog>
  );
}

function RemoveProfile({ row, onClose }: { row: ProfileRow; onClose: () => void }) {
  const { busy, error, run } = useWork();
  const remove = () =>
    run(async () => {
      await removeAndLeave(row.id);
      onClose();
    });
  return (
    <Dialog
      visible
      title={`Remove ${row.name}?`}
      onClose={busy ? () => {} : onClose}
      closeOnOutsideTap={false}
      scroll
      footer={<DialogButtons onCancel={onClose} confirmText="Remove" onConfirm={() => void remove()} destructive loading={busy} />}
    >
      <View style={styles.texts}>
        <Text style={dialogStyles.message}>{`Its words, songs, books and scores are deleted from this device. Your other profiles aren't touched.${row.open ? ' The app restarts in your own profile.' : ''}`}</Text>
        {row.email && <Text style={dialogStyles.message}>{`What it synced stays in ${row.email}.`}</Text>}
      </View>
      <Problem text={error} />
    </Dialog>
  );
}

const styles = StyleSheet.create({
  texts: { gap: 8 },
  error: { fontSize: 13, color: Colors.danger },
  remove: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  removeText: { fontSize: 15, fontWeight: '600', color: Colors.danger },
});
