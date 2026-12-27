import React from 'react';
import SourceSwitch from './SourceSwitch';
import { openReviewSource } from '../navigation/reviewSource';
import type { TextSource } from '../types';

/** Whose words are reviewed (LYR-295, LYR-327) */
export default function ReviewSourceSwitch({ current }: { current: TextSource }) {
  return <SourceSwitch current={current} onSelect={openReviewSource} />;
}
