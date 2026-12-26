import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { StyleSheet, TextInput, TouchableOpacity, View, type StyleProp, type ViewStyle } from 'react-native';
import { Colors } from '../constants/theme';
import { typing } from '../utils/inUse';

interface NoteEditorProps {
  icon: keyof typeof Ionicons.glyphMap;
  /** The note as saved, empty for a new one */
  note: string;
  placeholder: string;
  /** What's being written, read out: "Note", "Line note" */
  label: string;
  /** Called with the trimmed text on Enter, the check mark or leaving the box */
  onSave: (note: string) => void;
  style?: StyleProp<ViewStyle>;
}

/** The box a note is typed in, for a word's note and a line's note */
export default function NoteEditor({ icon, note, placeholder, label, onSave, style }: NoteEditorProps) {
  const [draft, setDraft] = useState(note);
  const save = () => onSave(draft.trim());
  return (
    <View style={[styles.box, style]}>
      <Ionicons name={icon} size={14} color={Colors.primaryLight} />
      <TextInput
        style={styles.input}
        value={draft}
        onChangeText={typing(setDraft)}
        placeholder={placeholder}
        placeholderTextColor={Colors.textMuted}
        autoFocus
        multiline
        blurOnSubmit
        onSubmitEditing={save}
        onBlur={save}
        accessibilityLabel={label}
      />
      <TouchableOpacity onPress={save} hitSlop={8} accessibilityRole="button" accessibilityLabel={`Save ${label.toLowerCase()}`}>
        <Ionicons name="checkmark" size={18} color={Colors.primaryLight} />
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    backgroundColor: Colors.surfaceLight,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  input: { flex: 1, fontSize: 13, color: Colors.text, padding: 0 },
});
