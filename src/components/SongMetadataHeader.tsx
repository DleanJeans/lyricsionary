import React from 'react';
import { View, TouchableOpacity, StyleSheet } from 'react-native';
import { TextInput } from './Text'
import { Text } from './Text';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '../constants/theme';
import { getFlagForLanguage } from '../constants/languages';
import MultiLanguageSelect from './MultiLanguageSelect';

interface SongMetadataHeaderProps {
  songName: string;
  artistName: string;
  originalLanguages: string[];
  isEditing?: boolean;
  onPress?: () => void;
  onSongNameChange?: (text: string) => void;
  onArtistNameChange?: (text: string) => void;
  onLanguagesChange?: (languages: string[]) => void;
  showLanguageSelect?: boolean;
  /** Names wrap to show in full, and the flags are left to the screen to show elsewhere */
  fullNames?: boolean;
  /** Drawn in place of the song's name, e.g. Learn's title as a lyric line */
  title?: React.ReactNode;
  /** Between the name and the artist, e.g. the title's translations */
  subtitle?: React.ReactNode;
  /** Editing: the boxes sit side by side in a row instead of stacked */
  inline?: boolean;
}

// Sized to its text: an invisible copy of the text sets the size, and the real input fills it, so long names are never clipped.
// A name wider than the screen wraps, so the input is multiline but takes no line breaks
function AutoWidthInput({ value, placeholder, onChangeText }: { value: string; placeholder: string; onChangeText?: (text: string) => void }) {
  return (
    <View style={styles.autoWrap}>
      <Text style={styles.autoMeasure}>{value || placeholder}</Text>
      <TextInput
        style={[styles.textInput, styles.autoInput]}
        placeholder={placeholder}
        placeholderTextColor={Colors.textMuted}
        value={value}
        onChangeText={(text) => onChangeText?.(text.replace(/\s*\n\s*/g, ' '))}
        onKeyPress={(e) => { if (e.nativeEvent.key === 'Enter') (e as any).preventDefault?.(); }}
        multiline
        numberOfLines={1}
        blurOnSubmit
        scrollEnabled={false}
      />
    </View>
  );
}

export default function SongMetadataHeader({
  songName,
  artistName,
  originalLanguages,
  isEditing = false,
  onPress,
  onSongNameChange,
  onArtistNameChange,
  onLanguagesChange,
  showLanguageSelect = false,
  fullNames = false,
  inline = false,
  title,
  subtitle,
}: SongMetadataHeaderProps) {
  const rowStyle = inline ? [styles.inputRow, styles.inputRowInline] : styles.inputRow;
  if (isEditing) {
    return (
      <>
        <View style={rowStyle}>
          <Ionicons name="musical-note-outline" size={20} color={Colors.textSecondary} />
          {inline ? (
            <AutoWidthInput value={songName} placeholder="Song Name" onChangeText={onSongNameChange} />
          ) : (
            <TextInput
              style={styles.textInput}
              placeholder="Song Name"
              placeholderTextColor={Colors.textMuted}
              value={songName}
              onChangeText={onSongNameChange}
            />
          )}
        </View>
        <View style={rowStyle}>
          <Ionicons name="person-outline" size={20} color={Colors.textSecondary} />
          {inline ? (
            <AutoWidthInput value={artistName} placeholder="Artist Name" onChangeText={onArtistNameChange} />
          ) : (
            <TextInput
              style={styles.textInput}
              placeholder="Artist Name"
              placeholderTextColor={Colors.textMuted}
              value={artistName}
              onChangeText={onArtistNameChange}
            />
          )}
        </View>
        {showLanguageSelect && (
          <View style={[rowStyle, { gap: 14 }, inline && styles.languageInline]}>
            <Ionicons name="language-outline" size={20} color={Colors.textSecondary} />
            <MultiLanguageSelect
              title="Original languages"
              value={originalLanguages}
              onValueChange={onLanguagesChange}
              placeholder="Original Language(s)"
              fitText={inline}
              textStyle={styles.fieldText}
            />
          </View>
        )}
      </>
    );
  }

  return (
    <TouchableOpacity onPress={onPress} activeOpacity={onPress ? 0.7 : 1}>
      <View style={styles.displayContainer}>
        <View style={styles.songNameRow}>
          {title ?? (
            <Text style={styles.songName} numberOfLines={fullNames || inline ? undefined : 1}>
              {songName}
            </Text>
          )}
          {!fullNames && <View style={styles.headerFlags}>
            {(originalLanguages ?? []).map((lang) => (
              <Text key={`orig-${lang}`} style={styles.flag}>
                {getFlagForLanguage(lang)}
              </Text>
            ))}
          </View>}
        </View>
        {subtitle}
        <Text style={styles.artistName}>{artistName}</Text>
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  displayContainer: {
    // No specific styling needed, just a wrapper
  },
  songNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 4,
  },
  headerFlags: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  flag: {
    fontSize: 14,
  },
  songName: {
    fontSize: 16,
    fontWeight: '700',
    color: Colors.text,
  },
  artistName: {
    fontSize: 15,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surface,
    borderRadius: 12,
    paddingHorizontal: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  inputRowInline: {
    flexGrow: 0,
    flexShrink: 1,
    flexBasis: 'auto',
    minWidth: 120,
    maxWidth: '100%',
    minHeight: 48,
    marginBottom: 0,
  },
  languageInline: {
    minWidth: 120,
  },
  autoWrap: {
    flexShrink: 1,
    minWidth: 0,
    marginVertical: 12,
    marginLeft: 10,
    justifyContent: 'center',
  },
  fieldText: {
    fontSize: 14,
  },
  autoMeasure: {
    fontSize: 14,
    lineHeight: 22,
    opacity: 0,
    paddingHorizontal: 2,
  },
  autoInput: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    marginLeft: 0,
    textAlignVertical: 'center',
    lineHeight: 22,
    paddingVertical: 0,
    paddingHorizontal: 2,
  },
  textInput: {
    flex: 1,
    color: Colors.text,
    fontSize: 14,
    paddingVertical: 14,
    marginLeft: 10,
  },
});
