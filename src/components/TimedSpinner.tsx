import React from 'react';
import { ActivityIndicator, type ActivityIndicatorProps } from 'react-native';
import { useLoadTimer } from '../utils/loadTimer';

/** A screen's or section's loading spinner, timed by the loading timer under `label` (Settings > Dev) */
export default function TimedSpinner({ label, ...props }: ActivityIndicatorProps & { label: string }) {
  useLoadTimer(label);
  return <ActivityIndicator {...props} />;
}
