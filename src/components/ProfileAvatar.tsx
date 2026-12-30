import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { getFlagForLanguage } from '../constants/languages';
import { Colors } from '../constants/theme';
import type { Profile } from '../services/profiles/types';
import { Text } from './Text';

/** A profile's picture (LYR-602): the Google one for the first profile, the native language's flag in an orange ring for an added one */
export default function ProfileAvatar({ profile, photoURL, size = 34 }: { profile?: Profile; photoURL?: string | null; size?: number }) {
  const circle = { width: size, height: size, borderRadius: size / 2 };
  if (profile) {
    return (
      <View style={[styles.added, circle]}>
        <Text style={{ fontSize: Math.round(size * 0.5), lineHeight: Math.round(size * 0.66) }}>{profile.native ? getFlagForLanguage(profile.native) : '🌐'}</Text>
      </View>
    );
  }
  if (photoURL) return <Image source={{ uri: photoURL }} style={circle} />;
  return <Ionicons name="person-circle-outline" size={size} color={Colors.textSecondary} />;
}

const styles = StyleSheet.create({
  added: { alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: Colors.orange, backgroundColor: Colors.surfaceLight },
});
