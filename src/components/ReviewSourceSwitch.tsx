import React from 'react';
import { TabSwitch } from './TabSwitch';
import { useAllScreensSidebar } from '../hooks/useAllScreensSidebar';
import { openReviewSource } from '../navigation/reviewSource';
import type { ReviewSource } from '../navigation/reviewHost';
import type { AppMode } from '../types';

/** Words' Songs | Books (LYR-325) */
export const SOURCE_OPTIONS: { key: AppMode; label: string; icon: 'musical-notes-outline' | 'library-outline' }[] = [
  { key: 'songs', label: 'Songs', icon: 'musical-notes-outline' },
  { key: 'books', label: 'Books', icon: 'library-outline' },
];

/** All | Songs | Books under Review (LYR-295, LYR-327): whose words are reviewed. Only where the sidebar lists every screen */
export default function ReviewSourceSwitch({ current }: { current: ReviewSource }) {
  if (!useAllScreensSidebar()) return null;
  return (
    <TabSwitch
      cycleKey="X"
      options={[{ key: 'all', label: 'All', icon: 'layers-outline' }, ...SOURCE_OPTIONS]}
      selected={current}
      onSelect={(source) => {
        if (source !== current) openReviewSource(source);
      }}
    />
  );
}
