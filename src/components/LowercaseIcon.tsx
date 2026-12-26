import React from 'react';
import { MaterialCommunityIcons } from '@expo/vector-icons';

// Shift turned upside down, "capitals off" (LYR-469): the one icon for every lowercase button
export default function LowercaseIcon({ size, color }: { size: number; color: string }) {
  return <MaterialCommunityIcons name="apple-keyboard-shift" size={size} color={color} style={{ transform: [{ rotate: '180deg' }] }} />;
}
