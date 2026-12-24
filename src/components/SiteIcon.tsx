import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Image } from 'react-native';
import { Colors } from '../constants/theme';
import { getFaviconUrl } from '../utils/getFaviconUrl';

interface SiteIconProps {
  url: string;
  size: number;
  /** Shown when there is no page; nothing is without it */
  fallback?: React.ComponentProps<typeof Ionicons>['name'];
  color?: string;
}

/** The icon of the site lyrics are from */
export default function SiteIcon({ url, size, fallback, color = Colors.textSecondary }: SiteIconProps) {
  const uri = getFaviconUrl(url);
  if (uri) return <Image source={{ uri }} style={{ width: size, height: size, borderRadius: size / 5 }} />;
  return fallback ? <Ionicons name={fallback} size={size} color={color} /> : null;
}
