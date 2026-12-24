import React, { useEffect, useState } from 'react';
import { Image, StyleSheet, TouchableOpacity, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import { Text } from './Text';
import { Colors } from '../constants/theme';
import { getFaviconUrl } from '../utils/getFaviconUrl';
import { shownAddress } from '../utils/browserAddress';

// How long the second tap edits the address instead of copying it again
const COPIED_MS = 4000;

interface BrowserTitleProps {
  url: string;
  title: string;
  onEdit: () => void;
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
}

// The page title above an in-app browser: a tap copies the page's address, a second tap edits it
export default function BrowserTitle({ url, title, onEdit, style, textStyle }: BrowserTitleProps) {
  const [copiedUrl, setCopiedUrl] = useState('');
  const copied = !!url && copiedUrl === url;
  const favicon = getFaviconUrl(url);

  useEffect(() => {
    if (!copiedUrl) return;
    const timer = setTimeout(() => setCopiedUrl(''), COPIED_MS);
    return () => clearTimeout(timer);
  }, [copiedUrl]);

  const handlePress = () => {
    if (!url) return;
    if (copied) {
      setCopiedUrl('');
      onEdit();
      return;
    }
    setCopiedUrl(url);
    void Clipboard.setStringAsync(shownAddress(url));
  };

  return (
    <TouchableOpacity
      style={[styles.button, style]}
      onPress={handlePress}
      accessibilityRole="button"
      accessibilityLabel={copied ? 'Edit address' : 'Copy address'}
    >
      {copied ? (
        <Ionicons name="checkmark" size={16} color={Colors.primary} />
      ) : (
        !!favicon && <Image source={{ uri: favicon }} style={styles.favicon} />
      )}
      <Text style={[styles.text, textStyle]} numberOfLines={copied ? undefined : 1}>
        {copied ? 'Link copied. Tap again to edit' : title || shownAddress(url)}
      </Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  button: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  favicon: {
    width: 16,
    height: 16,
    borderRadius: 2,
  },
  text: {
    flex: 1,
  },
});
